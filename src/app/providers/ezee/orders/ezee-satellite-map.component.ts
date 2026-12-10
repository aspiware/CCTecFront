import { ChangeDetectorRef, Component, NO_ERRORS_SCHEMA, OnDestroy, OnInit } from '@angular/core';
import { ModalDialogParams, NativeScriptCommonModule } from '@nativescript/angular';
import { CoreTypes, Dialogs } from '@nativescript/core';
import { enableLocationRequest, getCurrentLocation } from '@nativescript/geolocation';
import { CameraUpdate, Coordinate, GoogleMap, MapReadyEvent, MapTapEvent, MapType, Marker, Polyline } from '@nativescript/google-maps';
import { GoogleMapsModule } from '@nativescript/google-maps/angular';
import { distanceInFeet } from '../../../shared/utils/map-distance';
import { createDropMarkerIcon } from './ezee-drop-marker-icon';

const DROP_MARKERS = [
  { type: 'terminal', label: 'Terminal', color: '#F6B541' },
  { type: 'flowerPot', label: 'Flower pot', color: '#A26DE8' },
  { type: 'nid', label: 'NID', color: '#E5484D' },
] as const;

type DropMarkerType = (typeof DROP_MARKERS)[number]['type'];
type DropMarker = (typeof DROP_MARKERS)[number] & { position: Coordinate; measurement: string };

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
  public locationError = '';
  public location?: Coordinate;
  public dropMarkers: DropMarker[] = [];
  private destroyed = false;
  private hasLocationPermission = false;
  private isSelectingMarker = false;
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
    this.map = undefined;
    this.routeLine = undefined;
    this.nativeDropMarkers.clear();
  }

  public close(): void {
    this.modalParams.closeCallback();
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

  public async onMapTap({ coordinate }: MapTapEvent): Promise<void> {
    if (this.isSelectingMarker || this.destroyed) {
      return;
    }

    this.isSelectingMarker = true;
    try {
      const selection = await Dialogs.action({
        title: 'Place a marker',
        cancelButtonText: 'Cancel',
        actions: DROP_MARKERS.map(({ label }) => label),
      });
      const marker = DROP_MARKERS.find(({ label }) => label === selection);
      if (marker && !this.destroyed) {
        this.dropPoints[marker.type] = coordinate;
        this.updateDropRoute();
        this.cdr.markForCheck();
      }
    } finally {
      this.isSelectingMarker = false;
    }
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

      let location: Coordinate;
      try {
        location = await this.readDeviceLocation(CoreTypes.Accuracy.high);
      } catch {
        if (this.destroyed) {
          return;
        }
        location = await this.readDeviceLocation(CoreTypes.Accuracy.any);
      }
      if (!this.destroyed) {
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

  private async readDeviceLocation(desiredAccuracy: number): Promise<Coordinate> {
    const { latitude, longitude } = await getCurrentLocation({
      desiredAccuracy,
      maximumAge: 5000,
      timeout: 15000,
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
