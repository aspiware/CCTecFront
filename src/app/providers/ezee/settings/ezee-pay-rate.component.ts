import { ChangeDetectorRef, Component, ElementRef, NO_ERRORS_SCHEMA, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { NativeScriptCommonModule } from '@nativescript/angular';
import { Application, Page, ScrollView, Utils, alert } from '@nativescript/core';
import { finalize } from 'rxjs';
import { MenuEvent } from '../../../shared/components/menu-button/common';
import { Item } from '../../../shared/components/menu-button/item';
import { EzeePayRate, EzeePayRateService } from './ezee-pay-rate.service';

interface EditableEzeePayRate extends EzeePayRate {
  editableAmount: string;
}

@Component({
  standalone: true,
  selector: 'app-ezee-pay-rate',
  imports: [NativeScriptCommonModule],
  schemas: [NO_ERRORS_SCHEMA],
  templateUrl: './ezee-pay-rate.component.html',
  styleUrl: './ezee-pay-rate.component.scss',
})
export class EzeePayRateComponent implements OnInit, OnDestroy {
  @ViewChild('ratesScroll', { static: false }) private ratesScrollRef?: ElementRef<ScrollView>;

  public isDarkTheme = Application.systemAppearance() === 'dark';
  public isLoading = false;
  public isSaveLoading = false;
  public rates: EditableEzeePayRate[] = [];
  public ratesScrollHeight: number | string = 'auto';
  public mainMenuR: Item = {
    name: 'Main Menu Right',
    options: [
      {
        name: 'Save',
        icon: 'checkmark.circle',
        destructive: true,
        confirm: {
          title: 'Are you sure you want to save changes?',
          confirmText: 'Yes',
          cancelText: 'Cancel',
          presentation: 'anchor',
        },
      },
      { name: 'Refresh', icon: 'arrow.clockwise' },
    ],
  };

  private focusedInputs = 0;
  private suppressDismissUntil = 0;
  private dismissKeyboardTimer?: ReturnType<typeof setTimeout>;
  private appearanceChangedHandler?: () => void;

  public constructor(
    private payRateService: EzeePayRateService,
    private cdr: ChangeDetectorRef,
    private page: Page
  ) {}

  public ngOnInit(): void {
    this.syncTheme();
    this.appearanceChangedHandler = () => {
      this.syncTheme();
      this.cdr.detectChanges();
    };
    Application.on(Application.systemAppearanceChangedEvent, this.appearanceChangedHandler);
    this.loadPayRates();
  }

  public ngOnDestroy(): void {
    if (this.appearanceChangedHandler) {
      Application.off(Application.systemAppearanceChangedEvent, this.appearanceChangedHandler);
    }
    if (this.dismissKeyboardTimer) {
      clearTimeout(this.dismissKeyboardTimer);
    }
  }

  public onRootLoaded(): void {
    this.syncTheme();
    this.cdr.detectChanges();
  }

  public onSelectedMainMenuR(event: MenuEvent): void {
    if (event?.index === 0) {
      this.savePayRates();
      return;
    }
    if (event?.index === 1) {
      this.loadPayRates();
    }
  }

  public onContainerTap(event: any): void {
    if (Date.now() < this.suppressDismissUntil || this.isTextInputTap(event)) {
      return;
    }
    if (this.dismissKeyboardTimer) {
      clearTimeout(this.dismissKeyboardTimer);
    }
    this.dismissKeyboardTimer = setTimeout(() => {
      Utils.dismissKeyboard();
      this.dismissKeyboardTimer = undefined;
    }, 120);
  }

  public onInputTap(): void {
    this.suppressDismissUntil = Date.now() + 350;
    if (this.dismissKeyboardTimer) {
      clearTimeout(this.dismissKeyboardTimer);
      this.dismissKeyboardTimer = undefined;
    }
  }

  public onAmountChange(rate: EditableEzeePayRate, event: any): void {
    const sanitized = this.sanitizeAmount(String(event?.value ?? ''));
    if (event?.object && event.object.text !== sanitized) {
      event.object.text = sanitized;
    }
    rate.editableAmount = sanitized;
    const parsed = Number(sanitized);
    rate.amount = Number.isFinite(parsed) ? parsed : 0;
  }

  public onAmountFocus(index: number): void {
    this.onInputTap();
    this.focusedInputs += 1;
    this.ratesScrollHeight = Math.max(200, (this.page.getMeasuredHeight() || 700) - 430);
    this.cdr.detectChanges();
    setTimeout(() => {
      this.ratesScrollRef?.nativeElement?.scrollToVerticalOffset(
        Math.max(0, (Number(index) * 72) - 100),
        true
      );
    }, 90);
  }

  public onAmountBlur(rate: EditableEzeePayRate): void {
    rate.editableAmount = this.formatAmount(rate.amount);
    this.focusedInputs = Math.max(0, this.focusedInputs - 1);
    if (!this.focusedInputs) {
      this.ratesScrollHeight = 'auto';
    }
  }

  public trackByPayItemId(_index: number, rate: EditableEzeePayRate): number {
    return rate.payItemId;
  }

  private loadPayRates(): void {
    if (this.isLoading || this.isSaveLoading) {
      return;
    }
    Utils.dismissKeyboard();
    this.isLoading = true;
    this.cdr.detectChanges();
    this.payRateService.getPayRates().pipe(
      finalize(() => {
        this.isLoading = false;
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: (response) => {
        if (response?.error) {
          this.showError(response?.message || 'Unable to load pay rates.');
          return;
        }
        this.applyResponse(response);
      },
      error: (error) => this.showError(
        String(error?.error?.message || error?.message || 'Unable to load pay rates.')
      ),
    });
  }

  private savePayRates(): void {
    if (this.isLoading || this.isSaveLoading || !this.rates.length) {
      return;
    }
    Utils.dismissKeyboard();
    this.isSaveLoading = true;
    this.cdr.detectChanges();
    this.payRateService.updatePayRates({
      rates: this.rates.map((rate) => ({
        payItemId: Number(rate.payItemId),
        amount: Math.max(0, Number(rate.amount || 0)),
      })),
    }).pipe(
      finalize(() => {
        this.isSaveLoading = false;
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: (response) => {
        if (response?.error) {
          this.showError(response?.message || 'Unable to save pay rates.');
          return;
        }
        if (Array.isArray(response?.data?.rates)) {
          this.applyResponse(response);
        }
        void alert({
          title: 'Saved',
          message: response?.message || 'Pay rates saved successfully.',
          okButtonText: 'OK',
        });
      },
      error: (error) => this.showError(
        String(error?.error?.message || error?.message || 'Unable to save pay rates.')
      ),
    });
  }

  private applyResponse(response: any): void {
    this.rates = (Array.isArray(response?.data?.rates) ? response.data.rates : []).map(
      (rate: EzeePayRate) => ({
        ...rate,
        payItemId: Number(rate?.payItemId || 0),
        amount: Math.max(0, Number(rate?.amount || 0)),
        editableAmount: this.formatAmount(rate?.amount),
      })
    );
  }

  private sanitizeAmount(value: string): string {
    const cleaned = value.replace(/[^\d.]/g, '');
    const dotIndex = cleaned.indexOf('.');
    if (dotIndex < 0) {
      return cleaned;
    }
    const integerPart = cleaned.slice(0, dotIndex);
    const decimalPart = cleaned.slice(dotIndex + 1).replace(/\./g, '').slice(0, 2);
    return `${integerPart || '0'}.${decimalPart}`;
  }

  private formatAmount(value: unknown): string {
    const amount = Number(value || 0);
    return Number.isFinite(amount) ? amount.toFixed(2) : '0.00';
  }

  private isTextInputTap(event: any): boolean {
    let view = event?.object?.getViewById ? event.object : event?.object;
    while (view) {
      const typeName = String(view?.typeName || view?.constructor?.name || '').toLowerCase();
      if (typeName.includes('textfield') || typeName.includes('textview')) {
        return true;
      }
      view = view.parent;
    }
    return false;
  }

  private syncTheme(): void {
    const appearance = Application.systemAppearance();
    if (appearance === 'dark' || appearance === 'light') {
      this.isDarkTheme = appearance === 'dark';
      return;
    }
    this.isDarkTheme = String(this.page.className || '').includes('ns-dark');
  }

  private showError(message: string): void {
    void alert({ title: 'Pay Rate', message, okButtonText: 'OK' });
  }
}
