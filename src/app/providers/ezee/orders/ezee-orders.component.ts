import { ChangeDetectorRef, Component, Input, NO_ERRORS_SCHEMA, OnDestroy, OnInit, ViewContainerRef } from '@angular/core';
import { ModalDialogService, NativeScriptCommonModule, RouterExtensions } from '@nativescript/angular';
import { ReportBugComponent } from '../../../report-bug/report-bug.component';
import { Application, Color, EventData, ObservableArray, Page, Screen, SegmentedBar, SegmentedBarItem, Utils, alert } from '@nativescript/core';
import { NativeScriptUIListViewModule } from 'nativescript-ui-listview/angular';
import { catchError, EMPTY, finalize, firstValueFrom, map, Subscription, switchMap } from 'rxjs';
import { EzeeOrdersService } from './ezee-orders.service';
import { EzeeOrderListItem } from './ezee-order.model';
import { MenuEvent } from '../../../shared/components/menu-button/common';
import { Item } from '../../../shared/components/menu-button/item';
import { ConfigService } from '../../../shared/services/config.service';
import { UsersService } from '../../../shared/services/users.service';
import { CustomerInfoComponent } from '../../../customer-info/customer-info.component';
import { EzeeEditOrderComponent } from './ezee-edit-order.component';
import { EzeeOrderHistoryComponent } from './ezee-order-history.component';
import { AddNoteComponent } from '../../../add-note/add-note.component';
import { EzeeFinalizeOrderComponent, EzeeFinalizeOrderSelection } from './ezee-finalize-order.component';
import { EzeeFinalizeReason } from './ezee-order.model';
import { EzeeSummaryService } from '../home/ezee-summary.service';
import { EzeeOrderEquipmentComponent } from './ezee-order-equipment.component';
import { EzeeOrderPackagesComponent } from './ezee-order-packages.component';
import { EzeeWorkOrderInfoComponent } from './ezee-work-order-info.component';
import { EzeeOspTicketComponent } from './ezee-osp-ticket.component';
import { EzeeInstallNoteComponent } from './ezee-install-note.component';
import { openEzeeFile, shareEzeeImage, shareEzeeOrderScreenshot } from '../ezee-file';
import { EzeeTimestampCameraService } from './ezee-timestamp-camera.service';
import { EzeeOrderPhotosComponent } from './ezee-order-photos.component';
import { EzeeTruckEquipmentComponent } from './ezee-truck-equipment.component';
import { EzeeSmsSettings, EzeeSmsSettingsService, GOOGLE_REVIEW_URL, renderEzeeSms } from '../settings/ezee-sms-templates';
import { EzeeSearchBarComponent } from './ezee-search-bar.component';

declare const CIFilter: any;

@Component({
  standalone: true,
  selector: 'app-ezee-orders',
  imports: [NativeScriptCommonModule, NativeScriptUIListViewModule, EzeeSearchBarComponent],
  schemas: [NO_ERRORS_SCHEMA],
  templateUrl: './ezee-orders.component.html',
  styleUrl: '../../../today/today.component.scss',
})
export class EzeeOrdersComponent implements OnInit, OnDestroy {
  @Input() public historyMode = false;
  public orders = new ObservableArray<EzeeOrderListItem>([]);
  public isLoading = false;
  public isExportingWeeklyReport = false;
  public errorMessage = '';
  public reportDate = '';
  public reportDateValue = new Date();
  public todayDate = new Date();
  public startDate = this.startOfCurrentWeek(new Date());
  public endDate = this.endOfCurrentWeek(new Date());
  public todayTotal = 0;
  public weekTotal = 0;
  public totalUnits = 0;
  public pendingCount = 0;
  public completedCount = 0;
  public ordersSearch = '';
  public isDarkTheme = Application.systemAppearance() === 'dark';
  public mainMenuIconName = 'ellipsis.circle';
  public isTechStatusLoading = false;
  public isOnShift = true;
  public statusFilterItems: SegmentedBarItem[] = [];
  public selectedStatusFilterIndex = 0;
  public selectedOrderNumber = '';
  public item: any;
  public mainMenu: Item = {
    name: 'Main Menu',
    options: [{ name: 'Load Statuses', icon: 'arrow.clockwise' }],
  };
  private technicianStatuses: Array<{ id: string; name: string }> = [];
  public mainMenuR: Item = {
    name: 'Main Menu Right',
    options: [
      { name: 'Equipment in Truck', icon: 'truck.box' },
      { name: 'Google Review QR', icon: 'qrcode' },
      { name: 'Report Bug', icon: 'bubble.left.and.exclamationmark.bubble.right' },
      {
        name: 'Log Out',
        icon: 'person.crop.circle.badge.xmark',
        destructive: true,
        confirm: {
          title: 'Are you sure you want to log out?',
          confirmText: 'Yes',
          cancelText: 'Cancel',
          presentation: 'anchor',
        },
      },
    ],
  };
  public orderMenu: Item = {
    name: 'Order Menu',
    options: [
      { name: 'Go Enroute', icon: 'car.fill' },
      { name: 'Go In Progress', icon: 'wrench.fill' },
      { name: 'Pre-Provision', icon: 'shippingbox.fill' },
      {
        name: 'Notes',
        icon: 'note.text',
        children: [
          { name: 'Add Note', icon: 'note.text.badge.plus' },
          { name: 'Add Install Note', icon: 'text.badge.plus' },
        ],
      },
      {
        name: 'Referral Templates',
        icon: 'doc.on.doc',
        children: [
          { name: 'OSP Template', icon: 'ticket.fill' },
          { name: 'TDF Template', icon: 'ticket' },
        ],
      },
      { name: 'Finalize', icon: 'checkmark.circle.fill' },
    ],
  };
  public photoMenu: Item = {
    name: 'Photo Menu',
    options: [
      { name: 'Take Photos', icon: 'camera.viewfinder' },
      { name: 'Order Photos', icon: 'photo.on.rectangle.angled' },
      { name: 'Order Screenshot', icon: 'camera' },
    ],
  };
  public allOrders: EzeeOrderListItem[] = [];
  private allWeekTotal = 0;
  private readonly actionTapStates: Record<string, boolean> = {};
  private readonly actionTapTimers: Record<string, any> = {};
  private readonly addingNoteOrders = new Set<string>();
  private readonly loadingCustomerOrders = new Set<string>();
  private readonly finalizingOrders = new Set<string>();
  private readonly updatingStatusOrders = new Set<string>();
  private readonly openOrderMenus = new WeakMap<EventData['object'], {
    orderNumber: string;
    orders: ObservableArray<EzeeOrderListItem>;
  }>();
  private isFinalizeModalOpen = false;
  private timestampPhotoOrderNumber?: string;
  private continuousPhotoOrderNumber?: string;
  private screenshotOrderNumber?: string;
  private readonly selectedFinalizeReasons = new Map<string, EzeeFinalizeReason>();
  private isCopyMenuOpen = false;
  private lastCopyMenuTs = 0;
  private isErrorAlertOpen = false;
  private appearanceChangedHandler?: () => void;
  private readonly subscriptions = new Subscription();
  private datePickersReady = false;

  constructor(
    private ordersService: EzeeOrdersService,
    private smsSettingsService: EzeeSmsSettingsService,
    private usersService: UsersService,
    private cdr: ChangeDetectorRef,
    private page: Page,
    private configService: ConfigService,
    private routerExtensions: RouterExtensions,
    private modalService: ModalDialogService,
    private vcRef: ViewContainerRef,
    private summaryService: EzeeSummaryService,
    private timestampCameraService: EzeeTimestampCameraService
  ) {}

  public formatCardAddress(address?: string | null): string {
    return address?.trimEnd().replace(/\b(\d{5})-\d{4}$/, '$1') || 'Address unavailable';
  }

  public ngOnInit(): void {
    this.syncTheme();
    const statusLabels = this.historyMode
      ? []
      : ['All', 'Pending', 'Completed'];
    this.statusFilterItems = statusLabels.map((label) => {
      const item = new SegmentedBarItem();
      item.title = label;
      return item;
    });
    this.appearanceChangedHandler = () => {
      this.syncTheme();
      this.cdr.detectChanges();
    };
    Application.on(Application.systemAppearanceChangedEvent, this.appearanceChangedHandler);

    const ordersSource = this.historyMode
      ? this.ordersService.historyOrders$
      : this.ordersService.orders$;
    const loadingSource = this.historyMode
      ? this.ordersService.historyLoading$
      : this.ordersService.loading$;
    const errorSource = this.historyMode
      ? this.ordersService.historyError$
      : this.ordersService.error$;

    this.subscriptions.add(ordersSource.subscribe((orders) => {
      this.allOrders = orders;
      if (this.historyMode) {
        this.pendingCount = orders.filter((order) => order.workflowStatus === 'Pending').length;
        this.completedCount = orders.filter((order) => order.workflowStatus === 'Completed').length;
      }
      this.applyOrdersFilter();
      this.cdr.detectChanges();
    }));
    this.subscriptions.add(loadingSource.subscribe((isLoading) => {
      this.isLoading = isLoading;
      this.cdr.detectChanges();
    }));
    if (!this.historyMode) {
      this.subscriptions.add(this.ordersService.summary$.subscribe((summary) => {
        this.reportDate = summary.date;
        if (summary.date) {
          this.reportDateValue = new Date(`${summary.date}T12:00:00`);
        }
        this.pendingCount = summary.pending.count;
        this.completedCount = summary.completed.count;
        this.cdr.detectChanges();
      }));
    }
    this.subscriptions.add(errorSource.subscribe((message) => {
      this.errorMessage = message;
      this.cdr.detectChanges();
      if (message) {
        this.showOrdersError(message);
      }
    }));
    if (this.historyMode) {
      this.subscriptions.add(this.ordersService.chargesChanged$.subscribe(() => this.reloadOrders()));
    }
    this.reloadOrders();
    if (!this.historyMode) {
      this.loadTechnicianStatuses();
      this.loadWeeklyTotal();
    }
  }

  public ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    if (this.appearanceChangedHandler) {
      Application.off(Application.systemAppearanceChangedEvent, this.appearanceChangedHandler);
    }
    Object.values(this.actionTapTimers).forEach((timer) => clearTimeout(timer));
  }

  public refresh(): void {
    this.reloadOrders();
    if (!this.historyMode) {
      this.loadWeeklyTotal(true);
    }
  }

  public async onOrdersReportExport(): Promise<void> {
    if (this.isExportingWeeklyReport) {
      return;
    }

    this.isExportingWeeklyReport = true;
    this.cdr.markForCheck();
    try {
      const report = await this.summaryService.downloadOrdersReport({
        startDate: this.formatDateParam(this.startDate),
        endDate: this.formatDateParam(this.endDate),
      });
      if (!this.subscriptions.closed && !openEzeeFile(report.path, 'Open Orders Report')) {
        throw new Error('Unable to open the downloaded orders report.');
      }
    } catch (error) {
      if (!this.subscriptions.closed) {
        await alert({
          title: 'Export Orders Report',
          message: error instanceof Error ? error.message : 'Unable to download the orders report.',
          okButtonText: 'OK',
        });
      }
    } finally {
      this.isExportingWeeklyReport = false;
      if (!this.subscriptions.closed) {
        this.cdr.markForCheck();
      }
    }
  }

  private async showOrdersError(message: string): Promise<void> {
    if (this.isErrorAlertOpen) {
      return;
    }

    this.isErrorAlertOpen = true;
    try {
      await alert({
        title: 'Unable to Load Orders',
        message,
        okButtonText: 'OK',
      });
      if (this.isSessionExpiredError(message) && this.errorMessage === message) {
        this.configService.logout();
        this.routerExtensions.navigate(['/login'], { clearHistory: true });
      }
    } finally {
      this.isErrorAlertOpen = false;
    }
  }

  private isSessionExpiredError(message: string): boolean {
    return /session expired|sign in again|unauthorized/i.test(String(message || ''));
  }

  public onSelectedMainMenu(event: MenuEvent): void {
    if (this.isTechStatusLoading) {
      return;
    }
    if (!this.technicianStatuses.length) {
      this.loadTechnicianStatuses();
      return;
    }
    const status = this.technicianStatuses[event.index];
    if (!status) {
      return;
    }
    this.isTechStatusLoading = true;
    this.subscriptions.add(this.ordersService.setTechnicianStatus(status.id).pipe(
      finalize(() => {
        this.isTechStatusLoading = false;
        if (!this.subscriptions.closed) {
          this.cdr.markForCheck();
        }
      })
    ).subscribe({
      next: () => {
        this.mainMenuIconName = this.technicianStatusIcon(status.name);
        this.showTechnicianStatuses(status.id);
      },
      error: (error) => this.showOrdersError(error?.error?.message || 'Unable to change technician status.'),
    }));
  }

  private loadTechnicianStatuses(): void {
    this.isTechStatusLoading = true;
    this.subscriptions.add(this.ordersService.getTechnicianStatuses().pipe(
      finalize(() => {
        this.isTechStatusLoading = false;
        if (!this.subscriptions.closed) {
          this.cdr.markForCheck();
        }
      })
    ).subscribe({
      next: ({ data }) => {
        this.technicianStatuses = data;
        const current = data.find((status) => status.selected);
        this.mainMenuIconName = current ? this.technicianStatusIcon(current.name) : 'ellipsis.circle';
        this.showTechnicianStatuses(current?.id);
      },
      error: () => {
        this.mainMenu.options = [{ name: 'Retry Loading Statuses', icon: 'arrow.clockwise' }];
      },
    }));
  }

  private showTechnicianStatuses(selectedId?: string): void {
    this.mainMenu.options = this.technicianStatuses.map(({ id, name }) => ({
      name,
      icon: this.technicianStatusIcon(name),
      toggle: true,
      checked: id === selectedId,
    }));
  }

  private technicianStatusIcon(name: string): string {
    const icons: Record<string, string> = {
      'Available': 'checkmark.circle.fill',
      'Lunch': 'fork.knife.circle.fill',
      'Tech Log': 'network',
      'Meeting': 'inset.filled.rectangle.and.person.filled',
      'Meeting/Training': 'inset.filled.rectangle.and.person.filled',
      'Logged On': 'iphone.and.arrow.right.outward',
      'Logged In': 'iphone.and.arrow.right.outward',
      'End of Day': 'circle.slash.fill',
      'Break': 'cup.and.saucer.fill',
      'Truck Out of Service': 'exclamationmark.triangle.fill',
      'Project': 'folder.fill',
      'On Job': 'wrench.fill',
      'Enroute': 'car.fill',
    };
    return icons[name] ?? 'circle';
  }

  public onSelectedMainMenuR(event: MenuEvent): void {
    const selected = this.mainMenuR.options[event?.index ?? 0];

    switch (selected?.name) {
      case 'Equipment in Truck':
        void this.openTruckEquipment();
        return;
      case 'Google Review QR':
        this.showGoogleReviewQr();
        return;
      case 'Report Bug':
        void this.modalService.showModal(ReportBugComponent, {
          viewContainerRef: this.vcRef, fullscreen: true, cancelable: false,
        });
        return;
      case 'Log Out':
        this.configService.logout();
        this.routerExtensions.navigate(['/login'], { clearHistory: true });
        return;
    }

    this.showUnavailable(`${selected?.name || 'This option'} is not connected for Ezee Fiber yet.`);
  }

  private async openTruckEquipment(): Promise<void> {
    await new Promise<void>((resolve) => setTimeout(resolve, 350));
    if (this.subscriptions.closed) {
      return;
    }
    try {
      await this.modalService.showModal(EzeeTruckEquipmentComponent, {
        viewContainerRef: this.vcRef,
        fullscreen: true,
        animated: true,
        stretched: true,
        cancelable: true,
        ios: {
          presentationStyle: UIModalPresentationStyle.FullScreen,
        },
      });
    } catch {
      this.showUnavailable('Unable to open truck equipment.');
    }
  }

  private showGoogleReviewQr(): void {
    if (!__IOS__) {
      Utils.openUrl(GOOGLE_REVIEW_URL);
      return;
    }

    const messageData = NSString.stringWithString(GOOGLE_REVIEW_URL)
      .dataUsingEncoding(NSUTF8StringEncoding);
    const filter = CIFilter.filterWithName('CIQRCodeGenerator');
    filter.setValueForKey(messageData, 'inputMessage');
    filter.setValueForKey('M', 'inputCorrectionLevel');
    const outputImage = filter.outputImage;
    if (!outputImage) {
      this.showUnavailable('Unable to generate the Google Review QR.');
      return;
    }

    const qrImage = UIImage.imageWithCIImageScaleOrientation(
      outputImage.imageByApplyingTransform(CGAffineTransformMakeScale(12, 12)),
      UIScreen.mainScreen.scale,
      UIImageOrientation.Up
    );
    const controller = UIViewController.new();
    controller.modalPresentationStyle = UIModalPresentationStyle.FullScreen;
    controller.view.backgroundColor = UIColor.systemBackgroundColor;

    const bounds = UIScreen.mainScreen.bounds;
    const titleLabel = UILabel.alloc().initWithFrame(
      CGRectMake(24, 72, bounds.size.width - 48, 36)
    );
    titleLabel.text = 'Google Review';
    titleLabel.textAlignment = NSTextAlignment.Center;
    titleLabel.font = UIFont.boldSystemFontOfSize(24);
    titleLabel.textColor = UIColor.labelColor;
    controller.view.addSubview(titleLabel);

    const qrSize = Math.min(300, bounds.size.width - 64);
    const qrCard = UIView.alloc().initWithFrame(
      CGRectMake((bounds.size.width - qrSize) / 2, (bounds.size.height - qrSize) / 2, qrSize, qrSize)
    );
    qrCard.backgroundColor = UIColor.whiteColor;
    qrCard.layer.cornerRadius = 16;
    controller.view.addSubview(qrCard);

    const padding = 18;
    const qrView = UIImageView.alloc().initWithFrame(
      CGRectMake(padding, padding, qrSize - padding * 2, qrSize - padding * 2)
    );
    qrView.image = qrImage;
    qrView.contentMode = UIViewContentMode.ScaleAspectFit;
    qrCard.addSubview(qrView);

    const logoImage = UIImage.imageNamed('EzeeLogo');
    if (logoImage) {
      const logoWidth = Math.min(180, qrSize);
      const logoCard = UIView.new();
      logoCard.translatesAutoresizingMaskIntoConstraints = false;
      logoCard.backgroundColor = UIColor.whiteColor;
      logoCard.layer.cornerRadius = 12;
      const logoView = UIImageView.alloc().initWithFrame(CGRectMake(10, 6, logoWidth - 20, 48));
      logoView.image = logoImage;
      logoView.contentMode = UIViewContentMode.ScaleAspectFit;
      logoView.isAccessibilityElement = true;
      logoView.accessibilityLabel = 'Ezee Fiber';
      logoCard.addSubview(logoView);
      controller.view.addSubview(logoCard);
      logoCard.centerXAnchor.constraintEqualToAnchor(controller.view.centerXAnchor).active = true;
      logoCard.bottomAnchor.constraintEqualToAnchorConstant(
        controller.view.safeAreaLayoutGuide.bottomAnchor, -16
      ).active = true;
      logoCard.widthAnchor.constraintEqualToConstant(logoWidth).active = true;
      logoCard.heightAnchor.constraintEqualToConstant(60).active = true;
    }

    const closeButton = UIButton.buttonWithType(UIButtonType.System);
    closeButton.frame = CGRectMake(20, 48, 72, 44);
    closeButton.setTitleForState('Close', UIControlState.Normal);
    closeButton.titleLabel.font = UIFont.boldSystemFontOfSize(17);
    closeButton.addActionForControlEvents(
      UIAction.actionWithHandler(() => {
        controller.dismissViewControllerAnimatedCompletion(true, null);
      }),
      UIControlEvents.TouchUpInside
    );
    controller.view.addSubview(closeButton);

    let presenter = Application.ios?.rootController as UIViewController;
    while (presenter?.presentedViewController) {
      presenter = presenter.presentedViewController;
    }
    presenter?.presentViewControllerAnimatedCompletion(controller, true, null);
  }

  public selected(_event: MenuEvent, _item?: any): void {
    this.showUnavailable('Lunch actions are not connected for Ezee Fiber yet.');
  }

  public onOrderMenuOpened(event: EventData, order: EzeeOrderListItem): void {
    if (this.isLoading || !order?.number) {
      this.openOrderMenus.delete(event.object);
      return;
    }
    this.openOrderMenus.set(event.object, { orderNumber: order.number, orders: this.orders });
    this.selectOrder(order);
  }

  public onSelectedOrderMenu(event: MenuEvent & EventData, order: EzeeOrderListItem): void {
    const openedMenu = this.openOrderMenus.get(event.object);
    this.openOrderMenus.delete(event.object);
    const option = this.orderMenu.options[event?.index];
    const childIndex = event?.path?.[1];
    const selected = childIndex === undefined ? option : option?.children?.[childIndex];
    if (selected?.children?.length) {
      return;
    }
    if (selected?.name === 'Finalize') {
      if (this.isLoading || !openedMenu || openedMenu.orders !== this.orders || openedMenu.orderNumber !== order?.number) {
        this.showFinalizeReviewMessage();
        return;
      }
      this.openFinalizeModal(order);
      return;
    }
    this.selectOrder(order);
    switch (selected?.name) {
      case 'Go Enroute':
        this.setOrderEnroute(order);
        return;
      case 'Go In Progress':
        this.setOrderInProgress(order);
        return;
      case 'Pre-Provision':
        this.preProvisionOrder(order);
        return;
      case 'Add Note':
        this.openAddNoteModal(order);
        return;
      case 'Add Install Note':
        this.addInstallNote(order);
        return;
      case 'OSP Template':
        this.openOspTicketTemplate(order);
        return;
      case 'TDF Template':
        this.openOspTicketTemplate(order, 'TDF');
        return;
    }
    this.showUnavailable(
      `${selected?.name || 'This order action'} is not connected for Ezee Fiber yet.`
    );
  }

  public onSelectedPhotoMenu(event: MenuEvent, order: EzeeOrderListItem): void {
    this.selectOrder(order);
    const selected = this.photoMenu.options[event?.index ?? -1];
    switch (selected?.name) {
      case 'Take Photos':
        void this.captureContinuousPhotos(order);
        return;
      case 'Order Photos':
        void this.openOrderPhotos(order);
        return;
      case 'Order Screenshot':
        void this.captureOrderScreenshot(order);
        return;
    }
  }

  public addInstallNote(order: EzeeOrderListItem): void {
    if (!order || this.isOrderMenuLoading(order)) {
      return;
    }
    this.selectOrder(order);

    const options: any = {
      context: { order },
      viewContainerRef: this.vcRef,
      animated: true,
      fullscreen: false,
      stretched: false,
      cancelable: true,
      dismissEnabled: true,
      ios: {
        presentationStyle: UIModalPresentationStyle.Custom,
      },
    };

    this.modalService.showModal(EzeeInstallNoteComponent, options).then((result) => {
      if (typeof result !== 'string') {
        return;
      }
      const comment = result.trim();
      if (comment) {
        this.saveOrderNote(order, comment);
      }
    }).catch((error) => {
      console.log('[EzeeOrders] Failed to open install note modal', error);
      alert({
        title: 'Install Note',
        message: 'Unable to open the install note editor.',
        okButtonText: 'OK',
      });
    });
  }

  public openOspTicketTemplate(order: EzeeOrderListItem, kind: 'OSP' | 'TDF' = 'OSP'): void {
    if (!order || this.isOrderMenuLoading(order)) {
      return;
    }
    this.selectOrder(order);

    const options: any = {
      context: { order, kind },
      viewContainerRef: this.vcRef,
      animated: true,
      fullscreen: false,
      stretched: false,
      cancelable: true,
      dismissEnabled: true,
      ios: {
        presentationStyle: UIModalPresentationStyle.Custom,
      },
    };

    this.modalService.showModal(EzeeOspTicketComponent, options).catch((error) => {
      console.log('[EzeeOrders] Failed to open OSP ticket modal', error);
      alert({
        title: `${kind} Template`,
        message: `Unable to open the ${kind} template.`,
        okButtonText: 'OK',
      });
    });
  }

  private openFinalizeModal(order: EzeeOrderListItem): void {
    if (!order.number || this.isLoading || this.isFinalizeModalOpen || this.isOrderMenuLoading(order)) {
      return;
    }
    this.selectOrder(order);

    const orderToFinalize = { ...order };
    const ordersAtOpen = this.orders;
    const selectedReason = this.selectedFinalizeReasons.get(orderToFinalize.number);
    const options: any = {
      context: {
        order: orderToFinalize,
        selectedReasonId: selectedReason?.reasonId,
      },
      viewContainerRef: this.vcRef,
      animated: true,
      fullscreen: false,
      stretched: false,
      cancelable: true,
      dismissEnabled: true,
      ios: {
        presentationStyle: UIModalPresentationStyle.Custom,
      },
    };

    this.isFinalizeModalOpen = true;
    this.modalService.showModal(EzeeFinalizeOrderComponent, options).then((result?: EzeeFinalizeOrderSelection) => {
      if (!result || this.subscriptions.closed) {
        return;
      }
      if (this.isLoading || ordersAtOpen !== this.orders || result.orderNumber !== orderToFinalize.number) {
        this.showFinalizeReviewMessage();
        return;
      }
      const reason = result.reason;
      if (reason?.reason && Number.isFinite(Number(reason.reasonId))) {
        this.selectedFinalizeReasons.set(orderToFinalize.number, reason);
        this.finalizeOrder(orderToFinalize, reason);
      }
    }).catch((error) => {
      console.log('[EzeeOrders] Failed to open finalize modal', error);
      alert({
        title: 'Finalize Order',
        message: 'Unable to open the finalize options.',
        okButtonText: 'OK',
      });
    }).finally(() => {
      this.isFinalizeModalOpen = false;
    });
  }

  private showFinalizeReviewMessage(): void {
    void alert({
      title: 'Finalize Order',
      message: 'Open the order menu again and verify the order number and address before finalizing.',
      okButtonText: 'OK',
    });
  }

  public isOrderMenuLoading(order: EzeeOrderListItem): boolean {
    return this.isWorkflowMenuLoading(order) || this.isPhotoMenuLoading(order);
  }

  public isWorkflowMenuLoading(order: EzeeOrderListItem): boolean {
    return this.addingNoteOrders.has(order.number) ||
      this.finalizingOrders.has(order.number) ||
      this.updatingStatusOrders.has(order.number);
  }

  public isPhotoMenuLoading(order: EzeeOrderListItem): boolean {
    return this.timestampPhotoOrderNumber === order.number ||
      this.continuousPhotoOrderNumber === order.number ||
      this.screenshotOrderNumber === order.number;
  }

  public isOrderScreenshotLoading(order: EzeeOrderListItem): boolean {
    return this.screenshotOrderNumber === order.number;
  }

  private async captureContinuousPhotos(order: EzeeOrderListItem): Promise<void> {
    if (!order || this.continuousPhotoOrderNumber || this.isOrderMenuLoading(order)) {
      return;
    }

    await new Promise<void>((resolve) => setTimeout(resolve, 350));
    if (this.continuousPhotoOrderNumber || this.isOrderMenuLoading(order)) {
      return;
    }

    this.continuousPhotoOrderNumber = order.number;
    this.cdr.detectChanges();
    try {
      await this.timestampCameraService.captureContinuous(order);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to open continuous camera.';
      if (!this.subscriptions.closed && !/cancel/i.test(message)) {
        await alert({
          title: 'Continuous Photos',
          message,
          okButtonText: 'OK',
        });
      }
    } finally {
      this.continuousPhotoOrderNumber = undefined;
      if (!this.subscriptions.closed) {
        this.cdr.detectChanges();
      }
    }
  }

  private async openOrderPhotos(order: EzeeOrderListItem): Promise<void> {
    await new Promise<void>((resolve) => setTimeout(resolve, 350));
    if (this.subscriptions.closed) {
      return;
    }
    const options: any = {
      context: { order },
      viewContainerRef: this.vcRef,
      animated: true,
      fullscreen: true,
      stretched: true,
      cancelable: true,
      dismissEnabled: true,
      ios: {
        presentationStyle: UIModalPresentationStyle.FullScreen,
      },
    };
    try {
      await this.modalService.showModal(EzeeOrderPhotosComponent, options);
    } catch {
      await alert({
        title: 'Order Photos',
        message: 'Unable to open order photos.',
        okButtonText: 'OK',
      });
    }
  }

  private async captureTimestampPhoto(order: EzeeOrderListItem): Promise<void> {
    if (!order || this.timestampPhotoOrderNumber || this.isOrderMenuLoading(order)) {
      return;
    }

    // Let the native order menu finish dismissing before presenting the camera.
    await new Promise<void>((resolve) => setTimeout(resolve, 350));
    if (this.timestampPhotoOrderNumber || this.isOrderMenuLoading(order)) {
      return;
    }

    this.timestampPhotoOrderNumber = order.number;
    this.cdr.detectChanges();
    try {
      const filePath = await this.timestampCameraService.capture(order);
      if (this.subscriptions.closed) {
        return;
      }
      if (!shareEzeeImage(filePath, 'Share Timestamp Photo', 'image/jpeg')) {
        throw new Error('Unable to open the timestamped photo.');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to capture the photo.';
      if (!this.subscriptions.closed && !/cancel/i.test(message)) {
        await alert({
          title: 'Timestamp Photo',
          message,
          okButtonText: 'OK',
        });
      }
    } finally {
      this.timestampPhotoOrderNumber = undefined;
      if (!this.subscriptions.closed) {
        this.cdr.detectChanges();
      }
    }
  }

  private async captureOrderScreenshot(order: EzeeOrderListItem): Promise<void> {
    if (!order || this.screenshotOrderNumber || this.isOrderMenuLoading(order)) {
      return;
    }

    this.screenshotOrderNumber = order.number;
    this.cdr.detectChanges();
    try {
      const file = await this.ordersService.downloadOrderScreenshot(order.number);
      if (this.subscriptions.closed) {
        return;
      }
      if (!shareEzeeOrderScreenshot(file.path)) {
        throw new Error('Unable to open the order screenshot.');
      }
    } catch (error) {
      if (!this.subscriptions.closed) {
        await alert({
          title: 'Order Screenshot',
          message: error instanceof Error ? error.message : 'Unable to capture the work order.',
          okButtonText: 'OK',
        });
      }
    } finally {
      this.screenshotOrderNumber = undefined;
      if (!this.subscriptions.closed) {
        this.cdr.detectChanges();
      }
    }
  }

  public openAddNoteModal(order: EzeeOrderListItem): void {
    if (!order || this.isOrderMenuLoading(order)) {
      return;
    }
    this.selectOrder(order);

    const options: any = {
      context: { note: '' },
      viewContainerRef: this.vcRef,
      animated: true,
      fullscreen: false,
      stretched: false,
      cancelable: true,
      dismissEnabled: true,
      ios: {
        presentationStyle: UIModalPresentationStyle.Custom,
      },
    };

    this.modalService.showModal(AddNoteComponent, options).then((result) => {
      if (typeof result !== 'string') {
        return;
      }
      const comment = result.trim();
      if (!comment) {
        alert({
          title: 'Add Note',
          message: 'Please enter a note before saving.',
          okButtonText: 'OK',
        });
        return;
      }
      this.saveOrderNote(order, comment);
    }).catch((error) => {
      console.log('[EzeeOrders] Failed to open add note modal', error);
      alert({
        title: 'Add Note',
        message: 'Unable to open the note editor.',
        okButtonText: 'OK',
      });
    });
  }

  public onRootLoaded(): void {
    this.syncTheme();
    setTimeout(() => {
      this.datePickersReady = true;
    }, 0);
    this.cdr.detectChanges();
  }

  public onStatusFilterLoaded(event: EventData): void {
    if (!__IOS__) {
      return;
    }
    const filter = event.object as SegmentedBar;
    setTimeout(() => {
      const control = filter.ios as UISegmentedControl | undefined;
      if (!filter.isLoaded || !control) {
        return;
      }
      const state = UIControlState.Selected;
      const attributes = control.titleTextAttributesForState(state)?.mutableCopy() ?? NSMutableDictionary.new();
      const dark = Application.systemAppearance() === 'dark';
      attributes.setValueForKey(new Color(dark ? '#ffffff' : '#1c1c1e').ios, NSForegroundColorAttributeName);
      control.setTitleTextAttributesForState(attributes, state);
    }, 0);
  }

  public onStartDateChange(event: any): void {
    if (!this.historyMode || !this.datePickersReady) {
      return;
    }
    this.startDate = event?.value instanceof Date ? event.value : this.startDate;
    if (this.startDate > this.endDate) {
      this.endDate = new Date(this.startDate);
    }
    this.reloadOrders();
  }

  public onEndDateChange(event: any): void {
    if (!this.historyMode || !this.datePickersReady) {
      return;
    }
    this.endDate = event?.value instanceof Date ? event.value : this.endDate;
    if (this.endDate < this.startDate) {
      this.startDate = new Date(this.endDate);
    }
    this.reloadOrders();
  }

  public onPullToRefresh(event: any): void {
    const listView = event?.object;
    if (!this.historyMode) {
      this.loadWeeklyTotal(true);
    }
    this.reloadOrders(() => {
      listView?.notifyPullToRefreshFinished?.();
      listView?.scrollToIndex?.(0, false);
    });
  }

  public onOrdersSearchChange(value: string): void {
    this.ordersSearch = String(value || '');
    this.applyOrdersFilter();
  }

  public onStatusFilterChanged(event: any): void {
    const index = Number(event?.value);
    if (Number.isNaN(index) || index < 0 || index >= this.statusFilterItems.length) {
      return;
    }
    this.selectedStatusFilterIndex = index;
    this.applyOrdersFilter();
  }

  public orderTitle(order: EzeeOrderListItem): string {
    return `Order #${order.number}`;
  }

  public orderTime(order: EzeeOrderListItem): string {
    if (!order.timeFrom && !order.timeTo) {
      return 'Time not specified';
    }
    return `${order.timeFrom || '-'} - ${order.timeTo || '-'}`;
  }

  public statusClass(order: EzeeOrderListItem): string {
    if (this.historyMode) {
      return 'status-closed';
    }
    const status = this.normalizedOrderStatus(order);
    if (status === 'enroute' || status === 'inprogress') {
      return 'status-current';
    }
    return order.workflowStatus === 'Completed' ? 'status-closed' : 'status-open';
  }

  public statusIcon(order: EzeeOrderListItem): string {
    if (this.historyMode) {
      return '\uf058';
    }
    const status = this.normalizedOrderStatus(order);
    if (status === 'enroute') {
      return '\uf1b9';
    }
    if (status === 'inprogress') {
      return '\uf0ad';
    }
    return order.workflowStatus === 'Completed' ? '\uf058' : '\uf017';
  }

  public markActionTap(order: EzeeOrderListItem, action: string): void {
    this.selectOrder(order);
    const key = `${order.number}:${action}`;
    this.actionTapStates[key] = true;
    this.cdr.detectChanges();
    if (this.actionTapTimers[key]) {
      clearTimeout(this.actionTapTimers[key]);
    }
    this.actionTapTimers[key] = setTimeout(() => {
      this.actionTapStates[key] = false;
      this.cdr.detectChanges();
    }, 160);
  }

  public isActionTapped(order: EzeeOrderListItem, action: string): boolean {
    return !!this.actionTapStates[`${order.number}:${action}`];
  }

  public selectOrder(order: EzeeOrderListItem): void {
    const orderNumber = String(order?.number || '');
    if (orderNumber && this.selectedOrderNumber !== orderNumber) {
      this.selectedOrderNumber = orderNumber;
      this.cdr.detectChanges();
    }
  }

  public isOrderSelected(order: EzeeOrderListItem): boolean {
    return !!this.selectedOrderNumber && this.selectedOrderNumber === String(order?.number || '');
  }

  public showCustomer(order: EzeeOrderListItem): void {
    if (!order) {
      return;
    }
    this.selectOrder(order);
    if (this.historyMode) {
      void this.openCustomerInfo(order);
      return;
    }
    this.withOrderCustomer(order, (orderWithCustomer) => this.openCustomerInfo(orderWithCustomer));
  }

  public isCustomerLoading(order: EzeeOrderListItem): boolean {
    return this.loadingCustomerOrders.has(order.number);
  }

  private withOrderCustomer(
    order: EzeeOrderListItem,
    action: (orderWithCustomer: EzeeOrderListItem) => void
  ): void {
    if (order.workflowStatus === 'Completed') {
      action(order);
      return;
    }
    if (this.isCustomerLoading(order)) {
      return;
    }
    this.loadingCustomerOrders.add(order.number);
    this.cdr.markForCheck();
    this.subscriptions.add(this.ordersService.getOrderCustomer(order.number).pipe(
      finalize(() => {
        this.loadingCustomerOrders.delete(order.number);
        if (!this.subscriptions.closed) {
          this.cdr.markForCheck();
        }
      })
    ).subscribe({
      next: ({ data }) => action({ ...order, customer: data.customer ?? order.customer }),
      error: () => this.showUnavailable('Unable to load customer contact information.'),
    }));
  }

  private buildCustomerContext(order: EzeeOrderListItem, smsSettings: EzeeSmsSettings) {
    const phones = order.customer?.phones || [];
    const emails = order.customer?.emails || [];
    const customerName = order.customer?.firstName || order.customer?.fullName || 'customer';
    const appointmentTime = this.formatAppointmentTime(order.timeFrom);
    const technician = this.usersService.getUser();
    const techName = [technician?.name, technician?.lastname]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(' ');
    const techNumber = String(technician?.techCode || technician?.techNumber || '').trim();
    return {
      ...order,
      accountNumber: order.customer?.subscriberNumber,
      hideSurveyNumber: true,
      hideXfinityAppUsername: true,
      hideSurveyActions: true,
      availabilitySmsText: renderEzeeSms('availability', customerName, appointmentTime, smsSettings),
      googleReviewSmsText: renderEzeeSms('google-review', customerName, appointmentTime, smsSettings, { techName, techNumber }),
      customer: {
        ...order.customer,
        homePhoneNumber: phones[0]?.value || null,
        callFirstPhoneNumber: phones[0]?.value || null,
        workPhoneNumber: phones[1]?.value || null,
        surveyPhoneNumber: phones[0]?.value || null,
        xfinityAppUsername: order.customer?.subscriberNumber || null,
        email: emails[0]?.value || null,
      },
    };
  }

  private async openCustomerInfo(order: EzeeOrderListItem): Promise<void> {
    const smsSettings = await firstValueFrom(this.smsSettingsService.load())
      .then(({ data }) => data ?? {})
      .catch(() => ({}));
    if (this.subscriptions.closed) {
      return;
    }
    const modalWidth = Math.min(380, Math.max(300, Screen.mainScreen.widthDIPs - 32));
    const modalHeight = Math.min(620, Math.max(420, Screen.mainScreen.heightDIPs - 120));
    const options: any = {
      context: {
        ...this.buildCustomerContext(order, smsSettings),
        refreshCustomerInfo: !this.historyMode && order.workflowStatus === 'Pending'
          ? () => this.ordersService.getOrderCustomer(order.number, true).pipe(
              map(({ data }) => data.customer
                ? this.buildCustomerContext({ ...order, customer: data.customer }, smsSettings)
                : null)
            )
          : undefined,
      },
      viewContainerRef: this.vcRef,
      animated: true,
      fullscreen: false,
      stretched: false,
      cancelable: true,
      dismissEnabled: true,
      ios: {
        presentationStyle: UIModalPresentationStyle.Custom,
        width: modalWidth,
        height: modalHeight,
      },
    };

    this.modalService.showModal(CustomerInfoComponent, options).catch((error) => {
      console.log('[EzeeOrders] Failed to open customer info modal', error);
      alert({
        title: 'Customer Info',
        message: 'Unable to open customer information.',
        okButtonText: 'OK',
      });
    });
  }

  public callCustomer(order: EzeeOrderListItem): void {
    this.withOrderCustomer(order, ({ customer }) => {
      const phone = customer?.phones?.[0]?.value;
      if (!phone) {
        this.showUnavailable('No phone number is available for this customer.');
        return;
      }
      Utils.openUrl(`tel:${String(phone).replace(/[^\d+]/g, '')}`);
    });
  }

  public emailCustomer(order: EzeeOrderListItem): void {
    this.withOrderCustomer(order, ({ customer }) => {
      const email = customer?.emails?.[0]?.value;
      if (!email) {
        this.showUnavailable('No email address is available for this customer.');
        return;
      }
      Utils.openUrl(`mailto:${encodeURIComponent(email)}`);
    });
  }

  public openMap(order: EzeeOrderListItem): void {
    if (!order.address?.trim()) {
      this.showUnavailable('No address is available for this order.');
      return;
    }
    const address = encodeURIComponent(this.formatCardAddress(order.address));
    Utils.openUrl(`https://www.google.com/maps/search/?api=1&query=${address}`);
  }

  public showOrderHistory(order: EzeeOrderListItem): void {
    if (!order) {
      return;
    }
    this.selectOrder(order);

    const options: any = {
      context: order,
      viewContainerRef: this.vcRef,
      animated: true,
      fullscreen: false,
      stretched: false,
      cancelable: true,
      dismissEnabled: true,
      ios: {
        presentationStyle: UIModalPresentationStyle.Custom,
      },
    };

    this.modalService.showModal(EzeeOrderHistoryComponent, options).catch((error) => {
      console.log('[EzeeOrders] Failed to open order history modal', error);
      alert({
        title: 'Order History',
        message: 'Unable to open order history.',
        okButtonText: 'OK',
      });
    });
  }

  public showEditOrder(order: EzeeOrderListItem): void {
    if (!order) {
      return;
    }
    this.selectOrder(order);

    const options: any = {
      context: order,
      viewContainerRef: this.vcRef,
      animated: true,
      fullscreen: false,
      stretched: false,
      cancelable: true,
      dismissEnabled: true,
      ios: {
        presentationStyle: UIModalPresentationStyle.Custom,
      },
    };

    this.modalService.showModal(EzeeEditOrderComponent, options).then((result) => {
      if (result && this.historyMode) {
        this.reloadOrders();
        return;
      }
      if (result) {
        this.reloadOrders((success) => {
          const refreshedOrder = this.allOrders.find((item) => item.number === order.number);
          const updatedTotal = result.updatedTotal ?? (success ? refreshedOrder?.pricing?.total : undefined);
          const priceDelta = Number(updatedTotal) - Number(result.previousTotal);
          if (
            Number.isFinite(priceDelta) &&
            priceDelta !== 0
          ) {
            this.allWeekTotal = this.roundCurrency(this.allWeekTotal + priceDelta);
            this.updateDisplayedTotals();
            this.summaryService.applyCurrentWeekTotalDelta(priceDelta, order.date);
            this.cdr.detectChanges();
          }
        });
      }
    }).catch((error) => {
      console.log('[EzeeOrders] Failed to open edit order modal', error);
      alert({
        title: 'Edit Order',
        message: 'Unable to open order editing.',
        okButtonText: 'OK',
      });
    });
  }

  public showDevices(order: EzeeOrderListItem): void {
    if (!order) {
      return;
    }
    this.selectOrder(order);

    const options: any = {
      context: { order },
      viewContainerRef: this.vcRef,
      animated: true,
      fullscreen: false,
      stretched: false,
      cancelable: true,
      dismissEnabled: true,
      ios: {
        presentationStyle: UIModalPresentationStyle.Custom,
      },
    };

    this.modalService.showModal(EzeeOrderEquipmentComponent, options).catch((error) => {
      console.log('[EzeeOrders] Failed to open order equipment modal', error);
      alert({
        title: 'Order Equipment',
        message: 'Unable to open the order equipment.',
        okButtonText: 'OK',
      });
    });
  }

  public showPackages(order: EzeeOrderListItem): void {
    if (!order) {
      return;
    }
    this.selectOrder(order);

    const options: any = {
      context: { order },
      viewContainerRef: this.vcRef,
      animated: true,
      fullscreen: false,
      stretched: false,
      cancelable: true,
      dismissEnabled: true,
      ios: {
        presentationStyle: UIModalPresentationStyle.Custom,
      },
    };

    this.modalService.showModal(EzeeOrderPackagesComponent, options).catch((error) => {
      console.log('[EzeeOrders] Failed to open order packages modal', error);
      alert({
        title: 'Current Package',
        message: 'Unable to open the customer package.',
        okButtonText: 'OK',
      });
    });
  }

  public showWorkOrderInfo(order: EzeeOrderListItem): void {
    if (!order) {
      return;
    }
    this.selectOrder(order);

    const options: any = {
      context: { order },
      viewContainerRef: this.vcRef,
      animated: true,
      fullscreen: false,
      stretched: false,
      cancelable: true,
      dismissEnabled: true,
      ios: {
        presentationStyle: UIModalPresentationStyle.Custom,
      },
    };

    this.modalService.showModal(EzeeWorkOrderInfoComponent, options).catch((error) => {
      console.log('[EzeeOrders] Failed to open work order info modal', error);
      alert({
        title: 'Work Order Info',
        message: 'Unable to open the work order information.',
        okButtonText: 'OK',
      });
    });
  }

  public activateService(order: EzeeOrderListItem): void {
    this.selectOrder(order);
    this.showUnavailable('Service activation is not connected for Ezee Fiber yet.');
  }

  public showMenu(args: any, value: unknown, type?: string): void {
    if (args && typeof args.cancel === 'boolean') {
      args.cancel = true;
    }

    const now = Date.now();
    if (this.isCopyMenuOpen || now - this.lastCopyMenuTs < 500) {
      return;
    }

    const text = String(value ?? '').trim();
    if (!text) {
      return;
    }
    const textToCopy = type === 'address' ? this.formatCardAddress(text) : text;

    if (!__IOS__) {
      Utils.copyToClipboard(textToCopy);
      return;
    }

    this.isCopyMenuOpen = true;
    this.lastCopyMenuTs = now;

    let viewController = Application.ios?.rootController;
    while (
      viewController &&
      viewController.presentedViewController &&
      !viewController.presentedViewController.beingDismissed
    ) {
      viewController = viewController.presentedViewController;
    }
    if (!viewController?.view) {
      this.isCopyMenuOpen = false;
      return;
    }

    const sourceView = args?.object?.ios as UIView | undefined;
    const menu = UIAlertController.alertControllerWithTitleMessagePreferredStyle(
      this.getCopyMenuTitle(type),
      textToCopy,
      UIAlertControllerStyle.ActionSheet
    );

    const copyAction = UIAlertAction.actionWithTitleStyleHandler(
      'Copy',
      UIAlertActionStyle.Default,
      () => {
        UIPasteboard.generalPasteboard.string = textToCopy;
        this.isCopyMenuOpen = false;
      }
    );
    copyAction.setValueForKey(UIImage.systemImageNamed('doc.on.doc'), 'image');
    menu.addAction(copyAction);

    if (type === 'address') {
      const goAction = UIAlertAction.actionWithTitleStyleHandler(
        'Go',
        UIAlertActionStyle.Default,
        () => {
          this.isCopyMenuOpen = false;
          this.showMapOptions(sourceView, textToCopy);
        }
      );
      goAction.setValueForKey(UIImage.systemImageNamed('location'), 'image');
      menu.addAction(goAction);
    }

    menu.addAction(
      UIAlertAction.actionWithTitleStyleHandler('Cancel', UIAlertActionStyle.Cancel, () => {
        this.isCopyMenuOpen = false;
      })
    );

    const popover = menu.popoverPresentationController;
    if (popover) {
      popover.sourceView = sourceView || viewController.view;
      popover.sourceRect = sourceView
        ? sourceView.bounds
        : CGRectMake(
            viewController.view.bounds.size.width / 2,
            viewController.view.bounds.size.height / 2,
            1,
            1
          );
      popover.permittedArrowDirections = UIPopoverArrowDirection.Any;
    }

    viewController.presentViewControllerAnimatedCompletion(menu, true, null);
  }

  private applyOrdersFilter(): void {
    const query = this.ordersSearch.trim().toLowerCase();
    const selectedStatus = this.getSelectedWorkflowStatus();
    const source = selectedStatus
      ? this.allOrders.filter((order) => this.matchesWorkflowStatus(order, selectedStatus))
      : this.allOrders;
    const filtered = !query
      ? [...source]
      : source.filter((order) => [
          order.number,
          order.workType,
          order.address,
          order.workflowStatus,
          order.customer?.fullName,
          order.customer?.subscriberNumber,
        ].some((value) => String(value || '').toLowerCase().includes(query)));
    this.orders = new ObservableArray(filtered);
    this.updateDisplayedTotals();
  }

  private updateDisplayedTotals(): void {
    const selectedStatus = this.getSelectedWorkflowStatus();
    const statusOrders = selectedStatus
      ? this.allOrders.filter((order) => this.matchesWorkflowStatus(order, selectedStatus))
      : this.allOrders;
    const hasStatusMatches = !selectedStatus || statusOrders.length > 0;
    const ordersForTotals = hasStatusMatches ? statusOrders : this.allOrders;
    const pendingTodayTotal = this.sumOrderPrices(
      this.allOrders.filter((order) => this.matchesWorkflowStatus(order, 'Pending'))
    );

    this.todayTotal = this.sumOrderPrices(ordersForTotals);
    this.totalUnits = ordersForTotals.reduce((total, order) => {
      const orderUnits = Number(order.workUnits);
      return total + (Number.isFinite(orderUnits) ? orderUnits : 0);
    }, 0);
    this.weekTotal = !hasStatusMatches || !selectedStatus
      ? this.allWeekTotal
      : selectedStatus === 'Pending'
        ? pendingTodayTotal
        : this.roundCurrency(Math.max(0, this.allWeekTotal - pendingTodayTotal));
  }

  private getSelectedWorkflowStatus(): 'Pending' | 'Completed' | null {
    if (this.historyMode) {
      return null;
    }
    return this.selectedStatusFilterIndex === 1
      ? 'Pending'
      : this.selectedStatusFilterIndex === 2
        ? 'Completed'
        : null;
  }

  private sumOrderPrices(orders: EzeeOrderListItem[]): number {
    return this.roundCurrency(orders.reduce((total, order) => {
      return total + this.getOrderPrice(order);
    }, 0));
  }

  private getOrderPrice(order: EzeeOrderListItem): number {
    const pricing = order?.pricing;
    if (!pricing) {
      return 0;
    }

    const baseTotal = this.getPricingItemTotal(pricing.base);
    const extrasTotal = (Array.isArray(pricing.extras) ? pricing.extras : []).reduce(
      (total, item) => total + this.getPricingItemTotal(item),
      0
    );
    const calculatedTotal = baseTotal + extrasTotal;
    const reportedTotal = Number(pricing.total);
    return Number.isFinite(reportedTotal) && (reportedTotal !== 0 || calculatedTotal === 0)
      ? reportedTotal
      : calculatedTotal;
  }

  private getPricingItemTotal(item: any): number {
    if (!item) {
      return 0;
    }
    const calculatedTotal = Number(item.quantity || 0) * Number(item.unitPrice || 0);
    const reportedTotal = Number(item.total);
    return Number.isFinite(reportedTotal) && (reportedTotal !== 0 || calculatedTotal === 0)
      ? reportedTotal
      : calculatedTotal;
  }

  private matchesWorkflowStatus(
    order: EzeeOrderListItem,
    status: 'Pending' | 'Completed'
  ): boolean {
    return String(order?.workflowStatus || order?.status || '').trim().toLowerCase() ===
      status.toLowerCase();
  }

  private roundCurrency(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  private reloadOrders(onFinished?: (success: boolean) => void): void {
    if (this.historyMode) {
      this.ordersService.loadByDate(
        this.formatDateParam(this.startDate),
        this.formatDateParam(this.endDate),
        onFinished
      );
      return;
    }
    this.ordersService.loadToday(onFinished);
  }

  private formatDateParam(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private startOfCurrentWeek(date: Date): Date {
    const start = new Date(date);
    start.setDate(start.getDate() - start.getDay());
    start.setHours(0, 0, 0, 0);
    return start;
  }

  private endOfCurrentWeek(date: Date): Date {
    const end = this.startOfCurrentWeek(date);
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return end;
  }

  private loadWeeklyTotal(forceRefresh = false): void {
    this.subscriptions.add(
      this.summaryService.getCurrentWeek(forceRefresh).subscribe({
        next: (response) => {
          if (!response?.error) {
            this.allWeekTotal = Number(response?.data?.weeklyTotal || 0);
            this.updateDisplayedTotals();
            this.cdr.detectChanges();
          }
        },
        error: (error) => {
          console.log('[EzeeOrders] Unable to load weekly total', error);
        },
      })
    );
  }

  private saveOrderNote(order: EzeeOrderListItem, comment: string): void {
    const orderNumber = order.number;
    this.addingNoteOrders.add(orderNumber);
    this.cdr.detectChanges();

    this.subscriptions.add(this.ordersService.addNote(orderNumber, comment).pipe(
      switchMap((response) => {
        if (response?.error) {
          alert({
            title: 'Add Note',
            message: response?.message || 'Unable to add the note.',
            okButtonText: 'OK',
          });
          return EMPTY;
        }
        alert({
          title: 'Note Added',
          message: response?.message || 'Work order note added successfully.',
          okButtonText: 'OK',
        });
        return this.ordersService.getOrderNotes(orderNumber).pipe(catchError(() => EMPTY));
      }),
      finalize(() => {
        this.addingNoteOrders.delete(orderNumber);
        if (!this.subscriptions.closed) {
          this.cdr.detectChanges();
        }
      })
    ).subscribe({
      next: ({ error, data }) => {
        const currentOrder = this.allOrders.find(({ number }) => number === orderNumber);
        if (!error && currentOrder && String(data?.number) === orderNumber && Array.isArray(data.notes)) {
          currentOrder.notes = data.notes;
        }
      },
      error: (error) => {
        const message = String(
          error?.error?.message || error?.message || 'Unable to add the note.'
        );
        alert({ title: 'Add Note', message, okButtonText: 'OK' });
      },
    }));
  }

  private finalizeOrder(order: EzeeOrderListItem, selectedReason: EzeeFinalizeReason): void {
    if (this.finalizingOrders.has(order.number)) {
      return;
    }

    this.finalizingOrders.add(order.number);
    this.cdr.detectChanges();

    this.ordersService.finalizeOrder(order.number, selectedReason).pipe(
      finalize(() => {
        this.finalizingOrders.delete(order.number);
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: (response) => {
        if (response?.error) {
          alert({
            title: 'Finalize Order',
            message: response?.message || 'Unable to finalize the order.',
            okButtonText: 'OK',
          });
          return;
        }

        this.selectedFinalizeReasons.delete(order.number);
        this.reloadOrders();
        if (this.ordersService.openPhotosAfterFinalize) {
          void this.openOrderPhotos({ ...order, workflowStatus: 'Completed' });
        }
      },
      error: (error) => {
        const message = String(
          error?.error?.message || error?.message || 'Unable to finalize the order.'
        );
        alert({ title: 'Finalize Order', message, okButtonText: 'OK' });
      },
    });
  }

  private setOrderEnroute(order: EzeeOrderListItem): void {
    if (!order || this.isOrderMenuLoading(order)) {
      return;
    }

    this.updatingStatusOrders.add(order.number);
    this.cdr.detectChanges();

    this.ordersService.setEnroute(order.number).pipe(
      finalize(() => {
        this.updatingStatusOrders.delete(order.number);
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: (response) => {
        if (response?.error) {
          alert({
            title: 'Go Enroute',
            message: response?.message || 'Unable to change the order status.',
            okButtonText: 'OK',
          });
          return;
        }

        alert({
          title: 'Order Enroute',
          message: response?.message || 'Work order status changed to Enroute successfully.',
          okButtonText: 'OK',
        });
        this.updateOrderStatus(order, response?.data?.status || 'Enroute');
      },
      error: (error) => {
        const message = String(
          error?.error?.message || error?.message || 'Unable to change the order status.'
        );
        alert({ title: 'Go Enroute', message, okButtonText: 'OK' });
      },
    });
  }

  private setOrderInProgress(order: EzeeOrderListItem): void {
    if (!order || this.isOrderMenuLoading(order)) {
      return;
    }

    this.updatingStatusOrders.add(order.number);
    this.cdr.detectChanges();

    this.ordersService.setInProgress(order.number).pipe(
      finalize(() => {
        this.updatingStatusOrders.delete(order.number);
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: (response) => {
        if (response?.error) {
          alert({
            title: 'Go In Progress',
            message: response?.message || 'Unable to change the order status.',
            okButtonText: 'OK',
          });
          return;
        }

        alert({
          title: 'Order In Progress',
          message: response?.message || 'Work order status changed to In Progress successfully.',
          okButtonText: 'OK',
        });
        this.updateOrderStatus(order, response?.data?.status || 'In Progress');
      },
      error: (error) => {
        const message = String(
          error?.error?.message || error?.message || 'Unable to change the order status.'
        );
        alert({ title: 'Go In Progress', message, okButtonText: 'OK' });
      },
    });
  }

  private preProvisionOrder(order: EzeeOrderListItem): void {
    if (!order || this.isOrderMenuLoading(order)) {
      return;
    }

    this.updatingStatusOrders.add(order.number);
    this.cdr.detectChanges();

    this.ordersService.preProvisionOrder(order.number).pipe(
      finalize(() => {
        this.updatingStatusOrders.delete(order.number);
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: (response) => {
        if (response?.error) {
          alert({
            title: 'Pre-Provision',
            message: response?.message || 'Unable to pre-provision the order.',
            okButtonText: 'OK',
          });
          return;
        }

        alert({
          title: 'Order Pre-Provisioned',
          message: response?.message || 'Work order pre-provisioned successfully.',
          okButtonText: 'OK',
        });
      },
      error: (error) => {
        const message = String(
          error?.error?.message || error?.message || 'Unable to pre-provision the order.'
        );
        alert({ title: 'Pre-Provision', message, okButtonText: 'OK' });
      },
    });
  }

  private updateOrderStatus(order: EzeeOrderListItem, status: string): void {
    const updatedOrder: EzeeOrderListItem = { ...order, status };
    const allOrdersIndex = this.allOrders.findIndex((item) => item.number === order.number);
    if (allOrdersIndex >= 0) {
      this.allOrders[allOrdersIndex] = updatedOrder;
    }

    const visibleOrderIndex = this.orders.findIndex((item) => item.number === order.number);
    if (visibleOrderIndex >= 0) {
      this.orders.setItem(visibleOrderIndex, updatedOrder);
    }
    this.cdr.detectChanges();
  }

  private normalizedOrderStatus(order: EzeeOrderListItem): string {
    return String(order.status || '').toLowerCase().replace(/[\s_-]+/g, '');
  }

  private showUnavailable(message: string): void {
    alert({ title: 'Orders', message, okButtonText: 'OK' });
  }

  private formatAppointmentTime(value: string | null): string {
    const rawValue = String(value || '').trim();
    if (!rawValue) {
      return '10 AM';
    }

    const timeMatch = rawValue.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
    if (!timeMatch) {
      return rawValue;
    }

    let hour = Number(timeMatch[1]);
    const minutes = timeMatch[2];
    let period = timeMatch[3]?.toUpperCase();

    if (!period) {
      period = hour >= 12 ? 'PM' : 'AM';
      hour = hour % 12 || 12;
    }

    return `${hour}${minutes === '00' ? '' : `:${minutes}`} ${period}`;
  }

  private getCopyMenuTitle(type?: string): string {
    if (!type) {
      return 'Copy';
    }
    const normalized = String(type).trim().toLowerCase();
    return normalized ? normalized.charAt(0).toUpperCase() + normalized.slice(1) : 'Copy';
  }

  private showMapOptions(sourceView: UIView | undefined, address: string): void {
    if (!__IOS__) {
      return;
    }

    let viewController = Application.ios?.rootController;
    while (
      viewController &&
      viewController.presentedViewController &&
      !viewController.presentedViewController.beingDismissed
    ) {
      viewController = viewController.presentedViewController;
    }
    if (!viewController?.view) {
      return;
    }

    const menu = UIAlertController.alertControllerWithTitleMessagePreferredStyle(
      'Open With',
      address,
      UIAlertControllerStyle.ActionSheet
    );

    const appleAction = UIAlertAction.actionWithTitleStyleHandler(
      'iOS Map',
      UIAlertActionStyle.Default,
      () => Utils.openUrl(`http://maps.apple.com/?q=${encodeURIComponent(address)}`)
    );
    appleAction.setValueForKey(UIImage.systemImageNamed('map'), 'image');
    menu.addAction(appleAction);

    const googleAction = UIAlertAction.actionWithTitleStyleHandler(
      'Google Map',
      UIAlertActionStyle.Default,
      () => {
        const query = encodeURIComponent(address);
        const opened = Utils.openUrl(`comgooglemaps://?q=${query}`);
        if (!opened) {
          Utils.openUrl(`https://www.google.com/maps/search/?api=1&query=${query}`);
        }
      }
    );
    googleAction.setValueForKey(UIImage.systemImageNamed('globe'), 'image');
    menu.addAction(googleAction);

    menu.addAction(
      UIAlertAction.actionWithTitleStyleHandler('Cancel', UIAlertActionStyle.Cancel, null)
    );

    const popover = menu.popoverPresentationController;
    if (popover) {
      popover.sourceView = sourceView || viewController.view;
      popover.sourceRect = sourceView
        ? sourceView.bounds
        : CGRectMake(
            viewController.view.bounds.size.width / 2,
            viewController.view.bounds.size.height / 2,
            1,
            1
          );
      popover.permittedArrowDirections = UIPopoverArrowDirection.Any;
    }

    viewController.presentViewControllerAnimatedCompletion(menu, true, null);
  }

  private syncTheme(): void {
    const appearance = Application.systemAppearance();
    if (appearance === 'dark' || appearance === 'light') {
      this.isDarkTheme = appearance === 'dark';
      return;
    }
    this.isDarkTheme = String(this.page.className || '').includes('ns-dark');
  }
}
