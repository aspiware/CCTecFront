import { ChangeDetectorRef, Component, NO_ERRORS_SCHEMA, OnDestroy, OnInit } from '@angular/core';
import { ModalDialogParams, NativeScriptCommonModule } from '@nativescript/angular';
import { alert, CoreTypes, Utils, View } from '@nativescript/core';
import { enableLocationRequest, getCurrentLocation, type Location } from '@nativescript/geolocation';
import { CameraUpdate, Coordinate, GoogleMap, MapReadyEvent, MapTapEvent, MapType, Marker, Polyline } from '@nativescript/google-maps';
import { GoogleMapsModule } from '@nativescript/google-maps/angular';
import { MenuButton, MenuEvent } from '../../../shared/components/menu-button';
import { distanceInFeet } from '../../../shared/utils/map-distance';
import { createDropMarkerIcon } from './ezee-drop-marker-icon';
import { captureAerialPic } from './ezee-aerial-pic';
import { shareEzeeImage } from '../ezee-file';

const DROP_MARKERS = [
  { type: 'terminal', label: 'Terminal', color: '#F6B541' },
  { type: 'flowerPot', label: 'Flower pot', color: '#A26DE8' },
  { type: 'nid', label: 'NID', color: '#E5484D' },
] as const;

const RECENT_LOCATION_MAX_AGE_MS = 30_000;
const RECENT_LOCATION_MAX_ACCURACY_METERS = 50;

type DropMarkerType = (typeof DROP_MARKERS)[number]['type'];
type DropMarker = (typeof DROP_MARKERS)[number] & { position: Coordinate; measurement: string };
type MarkerMenuAnchor = { coordinate: Coordinate; left: number; top: number; opening: boolean };

@Component({
  standalone: true,
  selector: 'app-ezee-satellite-map',
  imports: [NativeScriptCommonModule, GoogleMapsModule],
  schemas: [NO_ERRORS_SCHEMA],
  templateUrl: './ezee-satellite-map.component.html',
  styleUrl: './ezee-satellite-map.component.scss',
})
export class EzeeSatelliteMapComponent implements OnInit, OnDestroy {
  public isLocating = false;
  public isMapRendered = false;
  public isCapturing = false;
  public locationError = '';
  public location?: Coordinate;
  public dropMarkers: DropMarker[] = [];
  public markerMenuAnchors: MarkerMenuAnchor[] = [];
  private readonly markerMenuOptions = DROP_MARKERS.map(({ label }) => ({ name: label }));
  private destroyed = false;
  private hasLocationPermission = false;
  private markerMenuFrame?: number;
  private map?: GoogleMap;
  private routeLine?: Polyline;
  private readonly dropPoints: Partial<Record<DropMarkerType, Coordinate>> = {};
  private readonly nativeDropMarkers = new Map<DropMarkerType, Marker>();

  public constructor(
    private modalParams: ModalDialogParams,
    private cdr: ChangeDetectorRef
  ) {}

  public ngOnInit(): void {
    void this.locateDevice();
  }

  public ngOnDestroy(): void {
    this.destroyed = true;
    this.cancelMarkerMenuOpening();
    this.markerMenuAnchors = [];
    this.map = undefined;
    this.routeLine = undefined;
    this.nativeDropMarkers.clear();
  }

  public close(): void {
    this.modalParams.closeCallback();
  }

  public onMapRendered(): void {
    this.isMapRendered = true;
    this.cdr.markForCheck();
  }

  public async captureAndShare(mapView: View): Promise<void> {
    const orderNumber = this.modalParams.context?.orderNumber;
    if (!this.isMapRendered || this.isCapturing || this.destroyed || !orderNumber) {
      return;
    }

    this.isCapturing = true;
    try {
      const filePath = await captureAerialPic(orderNumber, mapView);
      if (!this.destroyed && !shareEzeeImage(filePath, 'Share Aerial Pic', 'image/png')) {
        throw new Error('Unable to share the map screenshot.');
      }
    } catch {
      if (!this.destroyed) {
        await alert({ title: 'Aerial Pic', message: 'Unable to capture or share the map screenshot.', okButtonText: 'OK' });
      }
    } finally {
      this.isCapturing = false;
      if (!this.destroyed) {
        this.cdr.markForCheck();
      }
    }
  }

  public onMapReady({ map }: MapReadyEvent): void {
    if (this.destroyed) {
      return;
    }

    this.map = map;
    this.routeLine = undefined;
    this.nativeDropMarkers.clear();
    map.mapType = MapType.Hybrid;
    this.enableDeviceLocation();
    this.centerOnDevice();
    this.updateDropRoute();
  }

  public onMapTap({ coordinate, object }: MapTapEvent, container: View): void {
    if (!this.map || this.destroyed) {
      return;
    }

    this.cancelMarkerMenuOpening();
    const point = this.map.projection.pointForCoordinate(coordinate);
    // Android projects to physical pixels and iOS projects to UIKit points.
    const x = __ANDROID__ ? Utils.layout.toDeviceIndependentPixels(point.x) : point.x;
    const y = __ANDROID__ ? Utils.layout.toDeviceIndependentPixels(point.y) : point.y;
    const origin = (object as View).getLocationRelativeTo(container);
    this.markerMenuAnchors = [{
      coordinate,
      left: x + (origin?.x ?? 0) - 0.5,
      top: y + (origin?.y ?? 0) - 0.5,
      opening: false,
    }];
    this.cdr.markForCheck();
  }

  public onMarkerAnchorLayout(menu: MarkerMenuAnchor, anchor: MenuButton): void {
    if (this.markerMenuAnchors[0] !== menu || menu.opening || this.destroyed) {
      return;
    }

    menu.opening = true;
    // Configure the new native menu after its anchor has been laid out at this tap.
    this.markerMenuFrame = requestAnimationFrame(() => {
      anchor.options = this.markerMenuOptions;
      this.markerMenuFrame = requestAnimationFrame(() => {
        this.markerMenuFrame = undefined;
        if (!anchor.showPopup()) {
          this.markerMenuAnchors = [];
          this.cdr.markForCheck();
        }
      });
    });
  }

  private cancelMarkerMenuOpening(): void {
    if (this.markerMenuFrame !== undefined) {
      cancelAnimationFrame(this.markerMenuFrame);
      this.markerMenuFrame = undefined;
    }
  }

  public onMarkerSelected({ index }: MenuEvent, menu: MarkerMenuAnchor): void {
    if (this.markerMenuAnchors[0] !== menu || this.destroyed) {
      return;
    }

    const marker = DROP_MARKERS[index];
    if (marker) {
      this.dropPoints[marker.type] = menu.coordinate;
      this.updateDropRoute();
    }
    this.markerMenuAnchors = [];
    this.cdr.markForCheck();
  }

  public async locateDevice(): Promise<void> {
    if (this.isLocating || this.destroyed) {
      return;
    }

    this.isLocating = true;
    this.locationError = '';
    try {
      await enableLocationRequest(false, false);
      if (this.destroyed) {
        return;
      }
      this.hasLocationPermission = true;
      this.enableDeviceLocation();

      let location = await this.readRecentDeviceLocation();
      if (!location && !this.destroyed) {
        try {
          location = await this.readDeviceLocation(CoreTypes.Accuracy.high, 8_000);
        } catch {
          if (!this.destroyed) {
            location = await this.readDeviceLocation(CoreTypes.Accuracy.any, 7_000);
          }
        }
      }
      if (location && !this.destroyed) {
        this.location = location;
        this.centerOnDevice();
      }
    } catch {
      if (!this.destroyed) {
        this.locationError = 'Could not find your location. Check location access and try again.';
      }
    } finally {
      if (!this.destroyed) {
        this.isLocating = false;
        this.cdr.markForCheck();
      }
    }
  }

  private async readRecentDeviceLocation(): Promise<Coordinate | undefined> {
    try {
      const cached = __IOS__
        ? CLLocationManager.new().location
        : await getCurrentLocation({ maximumAge: RECENT_LOCATION_MAX_AGE_MS, timeout: 0 });
      if (!cached) {
        return;
      }

      const age = Date.now() - cached.timestamp.getTime();
      if (!Number.isFinite(age) || age < 0 || age > RECENT_LOCATION_MAX_AGE_MS
        || !Number.isFinite(cached.horizontalAccuracy) || cached.horizontalAccuracy < 0
        || cached.horizontalAccuracy > RECENT_LOCATION_MAX_ACCURACY_METERS) {
        return;
      }

      const { latitude, longitude } = __IOS__ ? (cached as CLLocation).coordinate : (cached as Location);
      if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
        return { lat: latitude, lng: longitude };
      }
    } catch {
      // The system may have no recent fix yet.
    }
  }

  private async readDeviceLocation(desiredAccuracy: number, timeout: number): Promise<Coordinate> {
    const { latitude, longitude } = await getCurrentLocation({
      desiredAccuracy,
      maximumAge: 5000,
      timeout,
    });
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      throw new Error('Invalid device coordinates.');
    }
    return { lat: latitude, lng: longitude };
  }

  private enableDeviceLocation(): void {
    if (this.map && this.hasLocationPermission) {
      this.map.myLocationEnabled = true;
    }
  }

  private centerOnDevice(): void {
    const { map, location } = this;
    if (!map || !location) {
      return;
    }
    map.moveCamera(CameraUpdate.fromCoordinate(location, 19));
  }

  private updateDropRoute(): void {
    const map = this.map;
    const { terminal, flowerPot, nid } = this.dropPoints;
    const flowerPotDistance = terminal && flowerPot ? distanceInFeet(terminal, flowerPot) : undefined;
    const totalDistance = terminal && nid
      ? (flowerPotDistance ?? 0) + distanceInFeet(flowerPot ?? terminal, nid)
      : undefined;
    const measurements = {
      terminal: '',
      flowerPot: flowerPotDistance === undefined ? '' : `${Math.round(flowerPotDistance)} ft from Terminal`,
      nid: totalDistance === undefined ? '' : `${Math.round(totalDistance)} ft total`,
    };

    this.dropMarkers = DROP_MARKERS.flatMap((marker) => {
      const position = this.dropPoints[marker.type];
      return position ? [{ ...marker, position, measurement: measurements[marker.type] }] : [];
    });
    if (!map) {
      return;
    }

    for (const { type, label, color, position, measurement } of this.dropMarkers) {
      const marker = this.nativeDropMarkers.get(type);
      if (marker) {
        marker.position = position;
        if ((marker.snippet ?? '') !== measurement) {
          marker.icon = createDropMarkerIcon(label, measurement, color);
          marker.snippet = measurement;
        }
      } else {
        this.nativeDropMarkers.set(type, map.addMarker({
          title: label,
          snippet: measurement,
          icon: createDropMarkerIcon(label, measurement, color),
          position,
          anchorU: 0.5,
          anchorV: 1,
        }));
      }
    }

    const points = this.dropMarkers.map(({ position }) => position);
    if (terminal && points.length > 1) {
      if (this.routeLine) {
        this.routeLine.points = points;
      } else {
        this.routeLine = map.addPolyline({ points, width: 4, color: '#47D7FF', geodesic: true });
      }
    }
  }
}
