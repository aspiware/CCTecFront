import { ChangeDetectorRef, Component, ElementRef, NO_ERRORS_SCHEMA, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ModalDialogParams, NativeScriptCommonModule } from '@nativescript/angular';
import { Dialogs, ScrollView, StackLayout, TextView, Utils, isIOS } from '@nativescript/core';
import { clearTimeout, setTimeout } from '@nativescript/core/timer';
import { firstValueFrom, Subscription } from 'rxjs';
import { QuantityStepperComponent } from '../../../shared/components/quantity-stepper/quantity-stepper.component';
import { Item } from '../../../shared/components/menu-button/item';
import { MenuButtonAction, MenuEvent } from '../../../shared/components/menu-button';
import { EzeePayRateService } from '../settings/ezee-pay-rate.service';
import { EzeeOrderChargeUpdate, EzeeOrderListItem, EzeePricingItem } from './ezee-order.model';
import { EzeeOrdersService } from './ezee-orders.service';

interface EditableCharge {
  code: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

interface WorkTypeOption extends MenuButtonAction {
  code: string;
}

@Component({
  standalone: true,
  selector: 'app-ezee-edit-order',
  imports: [NativeScriptCommonModule, QuantityStepperComponent],
  schemas: [NO_ERRORS_SCHEMA],
  templateUrl: './ezee-edit-order.component.html',
  styleUrls: ['../../../edit-job/edit-job.component.scss', './ezee-edit-order.component.scss'],
})
export class EzeeEditOrderComponent implements OnInit, OnDestroy {
  public readonly order: EzeeOrderListItem;
  public readonly charges: EditableCharge[];
  public chargeRows: EditableCharge[][] = [];
  public isLoading = false;
  public isLoadingOptions = false;
  public optionsError = '';
  public noteText = '';
  public canEditNotes = false;
  public workTypeOptions: WorkTypeOption[] = [];
  public workTypeLabel = '';
  public workTypeStatus = '';
  public isLoadingWorkTypes = false;
  public notesBottomPadding = 12;
  @ViewChild('bodyScroll') private bodyScroll?: ElementRef<ScrollView>;
  @ViewChild('bodyContent') private bodyContent?: ElementRef<StackLayout>;
  @ViewChild('notesInput') private notesInput?: ElementRef<TextView>;
  private notesScrollTimer?: ReturnType<typeof setTimeout>;
  private workTypesRequest?: Subscription;
  private originalWorkTypeCode?: string;
  private selectedWorkTypeCode?: string;
  private savedNote = '';
  private readonly originalCharges: string;
  public mainMenu: Item = {
    name: 'Main Menu',
    options: [
      {
        name: 'Save',
        icon: 'checkmark.circle',
        destructive: true,
        confirm: {
          title: 'Save order changes?',
          confirmText: 'Save',
          cancelText: 'Cancel',
          presentation: 'anchor',
        },
      },
    ],
  };

  public constructor(
    private modalParams: ModalDialogParams,
    private ordersService: EzeeOrdersService,
    private cdr: ChangeDetectorRef,
    private payRateService: EzeePayRateService
  ) {
    this.order = this.modalParams.context;
    this.workTypeLabel = this.order?.pricing?.base?.description
      || this.order?.workTypeDescription || this.order?.workType || '';
    this.charges = this.buildCharges(this.order?.pricing?.extras || []);
    this.originalCharges = JSON.stringify(this.getChargeUpdates());
    this.syncChargeRows();
  }

  public ngOnInit(): void {
    this.loadChargeOptions();
    this.loadWorkTypes();
  }

  public ngOnDestroy(): void {
    this.cancelNotesScroll();
    this.workTypesRequest?.unsubscribe();
  }

  public get totalPrice(): number {
    const baseTotal = Number(this.order?.pricing?.base?.total || 0);
    return this.charges.reduce((total, charge) => {
      return total + (Number(charge.quantity || 0) * Number(charge.unitPrice || 0));
    }, baseTotal);
  }

  public onSelectedMainMenu(event: MenuEvent): void {
    if (event?.index === 0) {
      this.saveChanges();
    }
  }

  public updateQuantity(charge: EditableCharge, quantity: number): void {
    charge.quantity = Math.max(0, Math.floor(Number(quantity || 0)));
  }

  public selectWorkType(event: MenuEvent): void {
    const selected = this.workTypeOptions[event.index];
    if (selected && !this.isLoading) {
      Utils.dismissKeyboard();
      this.workTypeLabel = selected.name;
      this.selectedWorkTypeCode = selected.code;
      this.workTypeOptions = this.workTypeOptions.map((option, index) => ({
        ...option,
        checked: index === event.index,
      }));
      this.cdr.detectChanges();
    }
  }

  public closeModal(): void {
    if (!this.isLoading) {
      this.modalParams.closeCallback();
    }
  }

  public onNotesFocus(): void {
    this.notesBottomPadding = isIOS ? 280 : 12;
    this.cdr.detectChanges();
    this.cancelNotesScroll();
    this.notesScrollTimer = setTimeout(() => {
      this.notesScrollTimer = undefined;
      this.scrollToNotes();
    }, 260);
  }

  public onNotesBlur(): void {
    this.cancelNotesScroll();
    this.notesBottomPadding = 12;
    this.cdr.detectChanges();
  }

  private cancelNotesScroll(): void {
    if (this.notesScrollTimer !== undefined) {
      clearTimeout(this.notesScrollTimer);
      this.notesScrollTimer = undefined;
    }
  }

  private scrollToNotes(): void {
    const scroll = this.bodyScroll?.nativeElement;
    if (!scroll) {
      return;
    }

    const content = this.bodyContent?.nativeElement;
    const position = content && this.notesInput?.nativeElement.getLocationRelativeTo(content);
    const lastVisibleOffset = position ? Math.max(0, position.y - 12) : scroll.scrollableHeight;
    const offset = Math.min(scroll.scrollableHeight, lastVisibleOffset);
    if (Math.abs(scroll.verticalOffset - offset) > 1) {
      scroll.scrollToVerticalOffset(offset, true);
    }
  }

  private async saveChanges(): Promise<void> {
    if (this.isLoading || this.isLoadingOptions || !this.order?.number) {
      return;
    }

    const previousTotal = Number(this.order?.pricing?.total || 0);
    const charges = this.getChargeUpdates();
    const notes = this.noteText.trim();
    const chargesChanged = JSON.stringify(charges) !== this.originalCharges;
    const notesChanged = this.canEditNotes && notes !== this.savedNote;
    const baseWorkType = this.selectedWorkTypeCode === this.originalWorkTypeCode
      ? undefined : this.selectedWorkTypeCode;

    if (!chargesChanged && !notesChanged && !baseWorkType) {
      this.modalParams.closeCallback();
      return;
    }

    this.isLoading = true;
    Utils.dismissKeyboard();
    this.cdr.detectChanges();
    const fallbackMessage = 'Unable to save order changes.';
    let updatedTotal: number | undefined;
    try {
      const response = await firstValueFrom(this.ordersService.updateOrder(this.order.number, {
        ...(chargesChanged && { charges }),
        ...(notesChanged && { notes: notes || null }),
        ...(baseWorkType && { baseWorkType }),
      }));
      if (response?.error) {
        throw new Error(response.message || fallbackMessage);
      }
      if (baseWorkType && response?.data?.pricing?.base?.workType !== baseWorkType) {
        throw new Error('The server did not confirm the base work type change.');
      }
      if (baseWorkType) {
        updatedTotal = response.data.pricing.total;
      }
    } catch (error) {
      this.isLoading = false;
      this.cdr.detectChanges();
      await Dialogs.alert({
        title: 'Edit Order',
        message: String(error?.error?.message || error?.message || fallbackMessage),
        okButtonText: 'OK',
      });
      return;
    }

    this.isLoading = false;
    this.modalParams.closeCallback({
      previousTotal: chargesChanged || baseWorkType ? previousTotal : undefined,
      updatedTotal,
    });
  }

  private getChargeUpdates(): EzeeOrderChargeUpdate[] {
    return this.charges
      .filter((charge) => charge.quantity > 0)
      .map((charge) => ({ code: charge.code, quantity: charge.quantity }))
      .sort((left, right) => left.code.localeCompare(right.code));
  }

  private loadWorkTypes(): void {
    this.isLoadingWorkTypes = true;
    this.workTypesRequest = this.payRateService.getPayRates().subscribe({
      next: (response) => {
        const rates = response?.error ? [] : response?.data?.rates ?? [];
        const baseWorkTypes = rates.filter(
          (rate) => rate.category === 'base' && rate.selectionMode === 'automatic'
        );
        const base = this.order?.pricing?.base;
        const current = baseWorkTypes.find((rate) =>
          base?.workType ? rate.code === base.workType
            : base ? rate.payCode === base.code : rate.code === this.order?.workType
        );
        if (current) {
          this.originalWorkTypeCode = base ? current.code : undefined;
          this.workTypeLabel = current.name;
        }
        this.workTypeOptions = baseWorkTypes.map((rate) => ({
          code: rate.code,
          name: rate.name,
          toggle: true,
          checked: rate === current,
        }));
        this.workTypeStatus = response?.error
          ? response.message || 'Unable to load work types.'
          : this.workTypeOptions.length ? '' : 'No base work types available.';
        this.isLoadingWorkTypes = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.workTypeStatus = 'Unable to load work types.';
        this.isLoadingWorkTypes = false;
        this.cdr.detectChanges();
      },
    });
  }

  private loadChargeOptions(): void {
    if (!this.order?.number) {
      return;
    }

    this.isLoadingOptions = true;
    this.optionsError = '';
    this.ordersService.getChargeOptions(this.order.number).subscribe({
      next: (response) => {
        this.mergeChargeOptions(this.extractChargeOptions(response));
        const notes = response?.data?.notes;
        if (!response?.error && (typeof notes === 'string' || notes === null)) {
          this.noteText = notes ?? '';
          this.savedNote = this.noteText.trim();
          this.canEditNotes = true;
        }
        this.isLoadingOptions = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.isLoadingOptions = false;
        this.optionsError = String(
          error?.error?.message || error?.message || 'Unable to load available charges.'
        );
        this.cdr.detectChanges();
      },
    });
  }

  private buildCharges(extras: EzeePricingItem[]): EditableCharge[] {
    return extras.reduce<EditableCharge[]>((charges, extra) => {
      const code = String(extra?.code || '').trim().toUpperCase();
      if (!code) {
        return charges;
      }
      charges.push({
        code,
        description: String(extra?.description || code),
        quantity: Math.max(0, Number(extra?.quantity || 0)),
        unitPrice: Number(extra?.unitPrice || 0),
      });
      return charges;
    }, []);
  }

  private extractChargeOptions(response: any): any[] {
    const candidates = [
      response,
      response?.data,
      response?.options,
      response?.chargeOptions,
      response?.data?.options,
      response?.data?.chargeOptions,
      response?.data?.charges,
    ];
    return candidates.find((candidate) => Array.isArray(candidate)) || [];
  }

  private mergeChargeOptions(options: any[]): void {
    const existingByCode = new Map(this.charges.map((charge) => [charge.code, charge]));

    options.forEach((option) => {
      const code = String(option?.code || '').trim().toUpperCase();
      if (!code) {
        return;
      }
      const existing = existingByCode.get(code);
      if (existing) {
        existing.description = String(option?.description || option?.name || existing.description || code);
        existing.unitPrice = Number(option?.unitPrice ?? option?.price ?? existing.unitPrice ?? 0);
        return;
      }

      const charge: EditableCharge = {
        code,
        description: String(option?.description || option?.name || code),
        quantity: Math.max(0, Number(option?.quantity || 0)),
        unitPrice: Number(option?.unitPrice ?? option?.price ?? 0),
      };
      this.charges.push(charge);
      existingByCode.set(code, charge);
    });

    this.charges.sort((left, right) => left.description.localeCompare(right.description));
    this.syncChargeRows();
  }

  private syncChargeRows(): void {
    const rows: EditableCharge[][] = [];
    for (let index = 0; index < this.charges.length; index += 2) {
      rows.push(this.charges.slice(index, index + 2));
    }
    this.chargeRows = rows;
  }
}
