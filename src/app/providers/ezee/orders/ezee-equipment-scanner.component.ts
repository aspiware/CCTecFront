import { ChangeDetectorRef, Component, NO_ERRORS_SCHEMA, OnDestroy } from '@angular/core';
import { ModalDialogParams, NativeScriptCommonModule } from '@nativescript/angular';
import { EventData } from '@nativescript/core';
import { getBoolean, setBoolean } from '@nativescript/core/application-settings';
import {
  BarcodeFormats,
  CameraPosition,
  DetectionEvent,
  DetectionType,
  MLKitView,
} from '@nativescript/mlkit-core';
import { MLKitModule } from '@nativescript/mlkit-core/angular';
import { BarcodeResult } from '@nativescript/mlkit-barcode-scanning';

@Component({
  standalone: true,
  selector: 'app-ezee-equipment-scanner',
  imports: [NativeScriptCommonModule, MLKitModule],
  schemas: [NO_ERRORS_SCHEMA],
  templateUrl: './ezee-equipment-scanner.component.html',
  styleUrl: './ezee-equipment-scanner.component.scss',
})
export class EzeeEquipmentScannerComponent implements OnDestroy {
  private static readonly AUTO_SCAN_KEY = 'ezee.scanner.autoScanSerial';
  public readonly detectionType = DetectionType.Barcode;
  public readonly cameraPosition = CameraPosition.BACK;
  public readonly barcodeFormats = [BarcodeFormats.ALL];
  public readonly fieldLabel: string;
  public permissionError = '';
  public isTorchOn = false;
  public isScannerReady = false;
  public autoFindEquipmentId = getBoolean(EzeeEquipmentScannerComponent.AUTO_SCAN_KEY, false);
  public detectedCode = '';
  private scanner?: MLKitView;
  private hasResult = false;

  public constructor(
    private modalParams: ModalDialogParams,
    private cdr: ChangeDetectorRef
  ) {
    this.fieldLabel = String(this.modalParams.context?.fieldLabel || 'equipment code');
  }

  public ngOnDestroy(): void {
    if (this.scanner) {
      this.scanner.torchOn = false;
    }
    this.scanner?.stopPreview();
  }

  public async onScannerLoaded(event: EventData): Promise<void> {
    this.scanner = event.object as MLKitView;
    if (!MLKitView.isAvailable()) {
      this.permissionError = 'Barcode scanning is not available on this device.';
      return;
    }

    try {
      if (!this.scanner.hasCameraPermission()) {
        await this.scanner.requestCameraPermission();
      }
      this.scanner.startPreview();
      this.isScannerReady = true;
      this.cdr.detectChanges();
    } catch {
      this.isScannerReady = false;
      this.permissionError = 'Camera access is required to scan equipment codes.';
      this.cdr.detectChanges();
    }
  }

  public onDetection(event: DetectionEvent): void {
    if (this.hasResult || event.type !== DetectionType.Barcode) {
      return;
    }

    const results = Array.isArray(event.data) ? event.data : [event.data];
    const value = this.autoFindEquipmentId
      ? this.findDsnOrFsan(results as BarcodeResult[])
      : this.firstDetectedValue(results as BarcodeResult[]);
    if (!value) {
      return;
    }

    this.hasResult = true;
    if (this.scanner) {
      this.scanner.torchOn = false;
      this.scanner.pause = true;
      this.scanner.stopPreview();
    }
    this.modalParams.closeCallback(value);
  }

  public onAutoFindEquipmentIdChanged(event: any): void {
    const checked = event?.value ?? event?.object?.checked;
    if (typeof checked !== 'boolean' || checked === this.autoFindEquipmentId) {
      return;
    }
    this.autoFindEquipmentId = checked;
    setBoolean(EzeeEquipmentScannerComponent.AUTO_SCAN_KEY, checked);
    if (!this.autoFindEquipmentId) {
      this.detectedCode = '';
    }
    this.cdr.detectChanges();
  }

  private firstDetectedValue(results: BarcodeResult[]): string {
    for (const barcode of results) {
      const value = String(barcode?.rawValue || barcode?.displayValue || '').trim();
      if (value) {
        return value;
      }
    }
    return '';
  }

  private findDsnOrFsan(results: BarcodeResult[]): string {
    const values = results
      .map(barcode => String(barcode?.rawValue || barcode?.displayValue || '').trim().toUpperCase())
      .filter(Boolean);
    if (values.length && this.detectedCode !== values[0]) {
      this.detectedCode = values[0];
      this.cdr.detectChanges();
    }

    const candidates = values.map(value => value.replace(/^\][A-Z][0-9]/, ''));
    for (const value of candidates) {
      const labeled = value.match(/(?:^|[^A-Z0-9])FSAN\s*[:=]?\s*((?!OMSN)[A-Z]{4})[-\s]*([0-9A-F]{8})(?![A-Z0-9])/);
      if (labeled) return labeled[1] + labeled[2];

      // OMSN is a separate identifier on the equipment label.
      const standalone = value.match(/^((?!OMSN)[A-Z]{4})[-\s]*([0-9A-F]{8})$/);
      if (standalone) return standalone[1] + standalone[2];
    }

    for (const value of candidates) {
      const dsn = value.replace(/^DSN\s*:?\s*/, '');
      if (/^(?:OMSN|FSAN)/.test(dsn)) continue;
      const separated = dsn.match(/^([A-Z0-9]{4})(?:[-\s]+[A-Z0-9]{4}){3}$/);
      const compact = dsn.replace(/[-\s]/g, '');
      if ((separated || /^[A-Z0-9]{16}$/.test(dsn)) && /[A-Z]/.test(compact)) {
        return compact;
      }
    }
    return '';
  }

  public toggleTorch(): void {
    if (!this.scanner || !this.isScannerReady || this.permissionError) {
      return;
    }
    this.isTorchOn = !this.isTorchOn;
    this.scanner.torchOn = this.isTorchOn;
  }

  public cancel(): void {
    if (this.scanner) {
      this.scanner.torchOn = false;
    }
    this.modalParams.closeCallback();
  }
}
