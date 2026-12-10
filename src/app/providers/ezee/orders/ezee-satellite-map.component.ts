import { ChangeDetectorRef, Component, NO_ERRORS_SCHEMA, OnDestroy, OnInit } from '@angular/core';
import { ModalDialogParams, NativeScriptCommonModule } from '@nativescript/angular';
import { CoreTypes } from '@nativescript/core';
import { enableLocationRequest, getCurrentLocation } from '@nativescript/geolocation';
import { CameraUpdate, Coordinate, GoogleMap, MapReadyEvent, MapType, Marker } from '@nativescript/google-maps';
import { GoogleMapsModule } from '@nativescript/google-maps/angular';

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
  private destroyed = false;
  private map?: GoogleMap;
  private marker?: Marker;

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
    this.marker = undefined;
  }

  public close(): void {
    this.modalParams.closeCallback();
  }

  public onMapReady({ map }: MapReadyEvent): void {
    this.map = map;
    this.marker = undefined;
    map.mapType = MapType.Hybrid;
    this.centerOnDevice();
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

  private centerOnDevice(): void {
    const { map, location } = this;
    if (!map || !location) {
      return;
    }
    if (this.marker) {
      this.marker.position = location;
    } else {
      this.marker = map.addMarker({ position: location, title: 'Current location' });
    }
    map.moveCamera(CameraUpdate.fromCoordinate(location, 19));
  }
}
