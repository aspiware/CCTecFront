import { ChangeDetectorRef, Component, NO_ERRORS_SCHEMA, OnDestroy, OnInit, ViewContainerRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ModalDialogParams,
  ModalDialogService,
  NativeScriptCommonModule,
  NativeScriptFormsModule,
} from '@nativescript/angular';
import { alert, Application, File, isAndroid, isIOS, Utils } from '@nativescript/core';
import { MenuButtonAction, MenuEvent } from '../../../shared/components/menu-button/common';
import { finalize, Subscription } from 'rxjs';
import {
  EzeeOspTicketFields,
  EzeeOrderListItem,
} from './ezee-order.model';
import { EzeeOrdersService } from './ezee-orders.service';
import { UsersService } from '../../../shared/services/users.service';
import { QuantityStepperComponent } from '../../../shared/components/quantity-stepper/quantity-stepper.component';
import { EzeeSatelliteMapComponent } from './ezee-satellite-map.component';
import { aerialPicPath } from './ezee-aerial-pic';
import { shareEzeeImage } from '../ezee-file';

@Component({
  standalone: true,
  selector: 'app-ezee-osp-ticket',
  imports: [CommonModule, NativeScriptCommonModule, NativeScriptFormsModule, QuantityStepperComponent],
  schemas: [NO_ERRORS_SCHEMA],
  templateUrl: './ezee-osp-ticket.component.html',
  styleUrl: './ezee-osp-ticket.component.scss',
})
export class EzeeOspTicketComponent implements OnInit, OnDestroy {
  public readonly order: EzeeOrderListItem;
  public readonly isTdf: boolean;
  public readonly obstacleOptions: MenuButtonAction[] =
    ['None', 'Driveway', 'Street', 'Sidewalk', 'Other'].map(name => ({ name }));
  public aerialPicOptions: MenuButtonAction[] = [];
  public readonly title: string;
  public readonly tdfFields: Array<{ label: string; value: string; hint?: string; control?: 'easement' | 'footage' | 'toggle' | 'obstacles' }>;
  public fields: EzeeOspTicketFields = this.emptyFields();
  public preview = '';
  public isLoading = false;
  public errorMessage = '';
  public isSatelliteMapOpen = false;
  private templateSubscription?: Subscription;
  private dismissKeyboardTimer?: ReturnType<typeof setTimeout>;
  private suppressDismissUntil = 0;

  public constructor(
    private modalParams: ModalDialogParams,
    private ordersService: EzeeOrdersService,
    private cdr: ChangeDetectorRef,
    private modalService: ModalDialogService,
    private viewContainerRef: ViewContainerRef,
    usersService: UsersService,
  ) {
    this.order = this.modalParams.context?.order || ({} as EzeeOrderListItem);
    this.isTdf = this.modalParams.context?.kind === 'TDF';
    this.title = this.isTdf ? 'TDF Template' : 'OSP Template';
    const tech = this.isTdf ? usersService.getUser() : null;
    this.tdfFields = this.isTdf ? [
      { label: 'Job #', value: String(this.order.number ?? '') },
      { label: 'Easement', value: '', control: 'easement' },
      { label: 'Address', value: this.formatTdfAddress(String(this.order.address ?? '')) },
      { label: 'Terminal address', value: '' },
      { label: 'Drop footage', value: '0', control: 'footage' },
      { label: 'Bores required', value: 'No', control: 'toggle' },
      { label: 'Pets at terminal location', value: 'No', control: 'toggle' },
      { label: 'Drop path obstacles', value: 'None', control: 'obstacles' },
      { label: 'Issue', value: '' },
      { label: 'Service Date', value: this.formatTdfServiceDate(String(this.order.date ?? '')), hint: 'MM/DD/YYYY' },
      { label: 'Tech', value: String(tech?.techCode || tech?.techNumber || '').trim() },
      { label: 'Supervisor', value: '' },
      { label: 'Tech Notes', value: '' },
    ] : [];
  }

  public ngOnInit(): void {
    if (this.isTdf) {
      this.refreshAerialPicOptions();
      this.updatePreview();
    } else {
      this.loadTemplate();
    }
  }

  public ngOnDestroy(): void {
    this.templateSubscription?.unsubscribe();
    if (this.dismissKeyboardTimer) {
      clearTimeout(this.dismissKeyboardTimer);
    }
  }

  public close(): void {
    this.modalParams.closeCallback();
  }

  public async onAerialPicSelected({ index }: MenuEvent): Promise<void> {
    if (index === 0) {
      await this.openSatelliteMap();
    } else if (index === 1) {
      this.dismissKeyboard();
      try {
        const filePath = aerialPicPath(this.order.number);
        if (!File.exists(filePath) || !shareEzeeImage(filePath, 'Share Aerial Pic', 'image/png')) {
          throw new Error('No aerial picture is available to share.');
        }
      } catch {
        this.refreshAerialPicOptions();
        this.cdr.markForCheck();
        await alert({ title: 'Aerial Pic', message: 'Unable to share the aerial picture.', okButtonText: 'OK' });
      }
    }
  }

  private refreshAerialPicOptions(): void {
    this.aerialPicOptions = [
      { name: 'Create' },
      { name: 'Share', disabled: !this.order.number || !File.exists(aerialPicPath(this.order.number)) },
    ];
  }

  private async openSatelliteMap(): Promise<void> {
    if (!this.isTdf || this.isSatelliteMapOpen) {
      return;
    }

    this.dismissKeyboard();
    this.isSatelliteMapOpen = true;
    try {
      await this.modalService.showModal(EzeeSatelliteMapComponent, {
        context: { orderNumber: this.order.number },
        viewContainerRef: this.viewContainerRef,
        animated: true,
        fullscreen: true,
        stretched: true,
        cancelable: true,
        ios: isIOS ? { presentationStyle: UIModalPresentationStyle.FullScreen } : undefined,
      });
    } catch {
      await alert({
        title: 'Satellite Map',
        message: 'Unable to open the satellite map.',
        okButtonText: 'OK',
      });
    } finally {
      this.isSatelliteMapOpen = false;
      this.refreshAerialPicOptions();
      this.cdr.markForCheck();
    }
  }

  public retry(): void {
    this.loadTemplate();
  }

  public updatePreview(): void {
    this.preview = this.buildTicket();
  }

  public setTdfEasement(field: { value: string }, index: number): void {
    if (index === 0 || index === 1) {
      field.value = index === 0 ? 'Front' : 'Rear';
      this.updatePreview();
    }
  }

  public get tdfObstacleField() {
    return this.tdfFields.find(field => field.control === 'obstacles');
  }

  public selectTdfObstacle(field: { value: string }, event: MenuEvent): void {
    this.dismissKeyboard();
    const selected = this.obstacleOptions[event.index]?.name;
    if (selected) {
      field.value = selected;
      this.updatePreview();
      this.cdr.detectChanges();
    }
  }

  public onInputTap(): void {
    this.suppressDismissUntil = Date.now() + 350;
    if (this.dismissKeyboardTimer) {
      clearTimeout(this.dismissKeyboardTimer);
      this.dismissKeyboardTimer = undefined;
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
      this.dismissKeyboard();
      this.dismissKeyboardTimer = undefined;
    }, 120);
  }

  public onScrollViewLoaded(event: any): void {
    if (!isIOS) {
      return;
    }
    const scrollView = event?.object?.nativeViewProtected;
    if (scrollView) {
      scrollView.keyboardDismissMode = UIScrollViewKeyboardDismissMode.OnDrag;
      scrollView.alwaysBounceVertical = true;
    }
  }

  public dismissKeyboard(): void {
    Utils.dismissKeyboard();
  }

  public copyTicket(): void {
    this.dismissKeyboard();
    this.preview = this.buildTicket();
    Utils.copyToClipboard(this.preview);
    alert({
      title: this.title,
      message: 'Ticket copied to the clipboard.',
      okButtonText: 'OK',
    });
  }

  public shareTicket(): void {
    this.dismissKeyboard();
    this.preview = this.buildTicket();

    try {
      if (isIOS) {
        const rootController = Application.ios?.rootController;
        const visibleController = rootController
          ? Utils.ios.getVisibleViewController(rootController)
          : null;
        if (!visibleController) {
          throw new Error('Unable to open the share menu.');
        }

        const activityController = UIActivityViewController.alloc()
          .initWithActivityItemsApplicationActivities([this.preview], []);
        const popover = activityController.popoverPresentationController;
        if (popover) {
          popover.sourceView = visibleController.view;
          popover.sourceRect = CGRectMake(
            visibleController.view.bounds.size.width / 2,
            visibleController.view.bounds.size.height / 2,
            1,
            1
          );
          popover.permittedArrowDirections = UIPopoverArrowDirection.Any;
        }
        visibleController.presentViewControllerAnimatedCompletion(
          activityController,
          true,
          null
        );
        return;
      }

      if (isAndroid) {
        const intent = new android.content.Intent(android.content.Intent.ACTION_SEND);
        intent.setType('text/plain');
        intent.putExtra(android.content.Intent.EXTRA_TEXT, this.preview);
        const chooser = android.content.Intent.createChooser(intent, 'Share OSP Ticket');
        const activity = Application.android.foregroundActivity || Application.android.startActivity;
        activity?.startActivity(chooser);
        return;
      }

      throw new Error('Sharing is not available on this device.');
    } catch (error) {
      alert({
        title: this.title,
        message: String((error as any)?.message || 'Unable to share the ticket.'),
        okButtonText: 'OK',
      });
    }
  }

  private loadTemplate(): void {
    if (!this.order?.number || this.isLoading) {
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    this.cdr.detectChanges();
    this.templateSubscription?.unsubscribe();
    this.templateSubscription = this.ordersService.getOspTicketTemplate(this.order.number).pipe(
      finalize(() => {
        this.isLoading = false;
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: (response) => {
        if (response?.error) {
          this.errorMessage = response?.message || 'Unable to generate the OSP ticket template.';
          return;
        }
        this.fields = this.normalizeFields(response?.data?.fields);
        this.preview = String(response?.data?.template || this.buildTicket());
      },
      error: (error) => {
        this.errorMessage = String(
          error?.error?.message || error?.message || 'Unable to generate the OSP ticket template.'
        );
      },
    });
  }

  private buildTicket(): string {
    if (this.isTdf) {
      return [
        'TDF Referral Template',
        '',
        'Job Type: TDF',
        ...this.tdfFields.flatMap(({ label, value, control }) => {
          const displayValue = label === 'Service Date' ? this.formatTdfServiceDate(value)
            : label === 'Address' ? this.formatTdfAddress(value) : value;
          const line = `${label}: ${displayValue}${control === 'footage' ? ' ft' : ''}`;
          return label === 'Issue' ? ['', line] : [line];
        }),
      ].join('\n');
    }
    return [
      'OSP Referral Template',
      '',
      `Customer Type: ${this.fields.customerType}`,
      `Node: ${this.fields.node}`,
      `WO #: ${this.fields.workOrderNumber}`,
      `Address: ${this.fields.address}`,
      `Terminal Location: ${this.fields.terminalLocation}`,
      `Issue: ${this.fields.issue}`,
      `Service Date: ${this.fields.serviceDate}`,
      `Date of Test: ${this.fields.dateOfTest}`,
      `Tech: ${this.fields.tech}`,
      `Supervisor: ${this.fields.supervisor}`,
      `Tech notes: ${this.fields.techNotes}`,
    ].join('\n');
  }

  private isTextInputTap(event: any): boolean {
    if (isIOS) {
      const className = String(event?.ios?.view?.className || '');
      return className.includes('UITextField') || className.includes('UITextView');
    }
    if (isAndroid) {
      const className = String(event?.android?.view?.getClass?.()?.getName?.() || '');
      return className.includes('EditText');
    }
    return false;
  }

  private formatTdfAddress(value: string): string {
    return value.trimEnd().replace(/\b(\d{5})-(?:\d{4})?$/, '$1');
  }

  private formatTdfServiceDate(value: string): string {
    return value.trim()
      .replace(/^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/, '$2/$3/$1')
      .replace(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/, (_, month: string, day: string, year: string) =>
        `${month.padStart(2, '0')}/${day.padStart(2, '0')}/${year}`);
  }

  private normalizeFields(value: Partial<EzeeOspTicketFields> | null | undefined): EzeeOspTicketFields {
    const defaults = this.emptyFields();
    return Object.keys(defaults).reduce((fields, key) => {
      const field = key as keyof EzeeOspTicketFields;
      fields[field] = String(value?.[field] ?? '');
      return fields;
    }, defaults);
  }

  private emptyFields(): EzeeOspTicketFields {
    return {
      customerType: '',
      node: '',
      workOrderNumber: '',
      address: '',
      terminalLocation: '',
      issue: '',
      serviceDate: '',
      dateOfTest: '',
      tech: '',
      supervisor: '',
      techNotes: '',
    };
  }
}
