import { ChangeDetectorRef, Component, ElementRef, NO_ERRORS_SCHEMA, OnDestroy, ViewChild, ViewRef } from '@angular/core';
import { TitleCasePipe } from '@angular/common';
import { ModalDialogParams, NativeScriptCommonModule } from '@nativescript/angular';
import { Application, Device, EventData, File, GestureEventData, ImageSource, ScrollView, TextView, View, knownFolders, path } from '@nativescript/core';
import { getFileAccess } from '@nativescript/core/file-system';
import { VersionService } from '../shared/services/version.service';
import { BugReport, BugReportsService } from './bug-reports.service';

let photoDelegateClass: any;

interface ReportPhoto {
  id: string;
  preview: ImageSource;
  bytes: ArrayBuffer;
}

@Component({
  standalone: true,
  imports: [NativeScriptCommonModule, TitleCasePipe],
  schemas: [NO_ERRORS_SCHEMA],
  template: `
    <ModalStack dismissEnabled="false">
      <GridLayout rows="auto,auto,*" [class]="dark ? 'report dark' : 'report'" (tap)="onFormTap($event)">
        <GridLayout columns="auto,*,auto" class="header">
          <Button *ngIf="view === 'new'" text="&#xf00d;" class="fas close-button" accessibilityLabel="Close Report Bug"
            verticalAlignment="center" [isEnabled]="!busy" (tap)="back()"></Button>
          <Button *ngIf="view !== 'new'" text="&#xf053;" class="fas close-button"
            accessibilityLabel="Back" [isEnabled]="!busy" (tap)="back()"></Button>
          <Label col="1" [text]="view === 'new' ? 'Report Bug' : view === 'history' ? 'My Reports' : report?.reference"
            class="title" verticalAlignment="center" textAlignment="center"></Label>
          <Button col="2" *ngIf="view === 'new'" text="My Reports" class="secondary-button history-button"
            verticalAlignment="center" [isEnabled]="!busy" (tap)="history()"></Button>
        </GridLayout>
        <GridLayout row="1" *ngIf="confirmation && view === 'new'" columns="auto,*,auto"
          class="success-banner" (loaded)="animateConfirmation($event)">
          <Label text="&#xf058;" class="fas success-icon" verticalAlignment="center"></Label>
          <Label col="1" [text]="confirmation" textWrap="true" verticalAlignment="center"></Label>
          <Button col="2" text="&#xf00d;" class="fas banner-close" accessibilityLabel="Dismiss confirmation"
            (tap)="dismissConfirmation()"></Button>
        </GridLayout>
        <ScrollView row="2" (loaded)="onScrollLoaded($event)">
          <StackLayout padding="16">
            <ActivityIndicator *ngIf="busy && !pickingPhoto" [busy]="true" width="24" height="24"></ActivityIndicator>
            <Label [text]="error" *ngIf="error" class="notice" textWrap="true"></Label>
            <StackLayout *ngIf="view === 'new'">
              <Label text="What happened in CCTec?" class="title"></Label>
              <TextView #descriptionInput class="field" hint="Describe the issue" [text]="description"
                (textChange)="description = $event.value" [isEnabled]="!busy" height="140"></TextView>
              <Label [text]="'Screenshots · ' + photos.length + '/5 attached · 10 MB each'" class="notice" textWrap="true"></Label>
              <StackLayout>
              <GridLayout *ngFor="let photo of photos; let i = index; trackBy: trackPhoto" rows="60" columns="64,*,auto" class="field">
                <Image col="0" [imageSource]="photo.preview" width="60" height="60" stretch="aspectFill" (tap)="preview = photo.preview"></Image>
                <Label col="1" [text]="'Photo ' + (i + 1)" marginLeft="10" verticalAlignment="middle"></Label>
                <Button col="2" text="&#xf2ed;" class="fas attachment-remove-icon"
                  [accessibilityLabel]="'Remove photo ' + (i + 1)" [isEnabled]="!busy"
                  (tap)="photos.splice(i, 1)"></Button>
              </GridLayout>
              </StackLayout>
              <GridLayout columns="*,*" class="report-actions">
                <GridLayout col="0" class="attach-button">
                  <Button [text]="pickingPhoto ? '' : 'Attach Photo'" class="secondary-button"
                    accessibilityLabel="Attach Photo" [isEnabled]="!busy && photos.length < 5" (tap)="pick()"></Button>
                  <ActivityIndicator *ngIf="pickingPhoto" [busy]="true" width="20" height="20"
                    horizontalAlignment="center" verticalAlignment="center" [isUserInteractionEnabled]="false"></ActivityIndicator>
                </GridLayout>
                <Button col="1" text="Send" class="primary" [isEnabled]="!busy && !!description.trim()" (tap)="submit()"></Button>
              </GridLayout>
            </StackLayout>
            <StackLayout *ngIf="view === 'history'">
              <StackLayout *ngIf="!busy && !error && !reports.length" class="report-card empty-reports">
                <Label text="&#xf46d;" class="fas report-icon" textAlignment="center"></Label>
                <Label text="No reports yet." class="title" textAlignment="center" marginTop="10"></Label>
              </StackLayout>
              <GridLayout *ngFor="let item of reports" columns="auto,*,auto" class="report-card"
                accessibilityRole="button" [accessibilityLabel]="item.reference + ', ' + item.status"
                [isEnabled]="!busy" (tap)="detail(item)">
                <Label text="&#xf46d;" class="fas report-icon" verticalAlignment="top"></Label>
                <StackLayout col="1" marginLeft="12" marginRight="8">
                  <Label [text]="item.reference" class="report-reference"></Label>
                  <Label *ngIf="item.description" [text]="item.description" class="report-excerpt"
                    textWrap="false" textOverflow="ellipsis"></Label>
                  <Label [text]="item.status | titlecase" class="report-status" horizontalAlignment="left"></Label>
                </StackLayout>
                <Label col="2" text="&#xf054;" class="fas report-chevron" verticalAlignment="center"></Label>
              </GridLayout>
              <Button *ngIf="more && (reports.length || error)" [text]="error ? 'Retry' : 'Load more'"
                class="secondary-button" [isEnabled]="!busy" (tap)="loadPage()"></Button>
            </StackLayout>
            <StackLayout *ngIf="view === 'detail' && report">
              <StackLayout class="report-card">
                <Label [text]="report.status | titlecase" class="report-status detail-status" horizontalAlignment="left"></Label>
                <Label text="Description" class="report-reference"></Label>
                <Label [text]="report.description" class="report-excerpt" textWrap="true"></Label>
              </StackLayout>
              <Label *ngIf="report.attachments?.length" text="Attachments" class="report-reference attachment-heading"></Label>
              <GridLayout *ngFor="let file of report.attachments; let i = index" columns="72,*,auto" class="report-card"
                accessibilityRole="button" [accessibilityLabel]="'Open photo ' + (i + 1)" [isEnabled]="!busy" (tap)="openAttachment(file.id)">
                <GridLayout class="attachment-thumbnail">
                  <Image *ngIf="attachmentPreviews[file.id] as image" [imageSource]="image" stretch="aspectFill"></Image>
                  <ActivityIndicator *ngIf="attachmentPreviews[file.id] === undefined" [busy]="true" width="20" height="20"></ActivityIndicator>
                  <Label *ngIf="attachmentPreviews[file.id] === null" text="&#xf03e;" class="fas"
                    horizontalAlignment="center" verticalAlignment="center"></Label>
                </GridLayout>
                <Label col="1" [text]="file.name || file.filename || 'Photo ' + (i + 1)" class="report-excerpt"
                  marginLeft="12" marginRight="8" verticalAlignment="center" textOverflow="ellipsis"></Label>
                <Label col="2" text="&#xf054;" class="fas report-chevron" verticalAlignment="center"></Label>
              </GridLayout>
            </StackLayout>
          </StackLayout>
        </ScrollView>
        <GridLayout *ngIf="preview" rowSpan="3" rows="auto,*" backgroundColor="#111111">
          <Button text="Close preview" color="#ffffff" (tap)="preview = undefined"></Button>
          <Image row="1" [src]="preview" stretch="aspectFit"></Image>
        </GridLayout>
      </GridLayout>
    </ModalStack>
  `,
  styles: [`
    .report { background-color: #f2f2f7; color: #1c1c1e; }
    .header { padding: 12; }
    .close-button {
      width: 32; height: 32; margin: 0; padding: 0; border-width: 1;
      border-color: #d1d1d6; border-radius: 16; background-color: #e5e5ea;
      color: #1c1c1e; font-size: 13;
    }
    .dark .close-button { border-color: #48484a; background-color: #2c2c2e; color: #ffffff; }
    .secondary-button {
      min-height: 44; margin: 0; padding: 0 12; border-width: 1; border-radius: 12;
      border-color: #a9c6ef; background-color: #e5efff; color: #17477f;
      font-size: 13; font-weight: bold;
    }
    .dark .secondary-button { border-color: #41638f; background-color: #223854; color: #dceaff; }
    .secondary-button.history-button { min-height: 38; height: 38; }
    .report-actions { margin: 8 0; }
    .attach-button { margin-right: 8; }
    .attachment-remove-icon {
      width: 44; height: 44; margin: 0; padding: 0; font-size: 18;
      background-color: transparent; border-width: 0; color: #b42318;
    }
    .dark .attachment-remove-icon { color: #ff6961; }
    .title { font-size: 18; font-weight: bold; }
    .field { background-color: #ffffff; color: #1c1c1e; border-radius: 12; padding: 10; margin: 8 0; }
    .notice { margin: 8 0; }
    .report-card { background-color: #ffffff; border-color: #dedee8; border-width: 1; border-radius: 16; padding: 14; margin-bottom: 10; }
    .empty-reports { padding: 24; }
    .report-icon { color: #285a96; background-color: #e5efff; border-radius: 10; padding: 9; font-size: 16; }
    .report-reference { font-size: 17; font-weight: bold; }
    .report-excerpt { color: #555563; font-size: 14; margin-top: 4; }
    .report-status { color: #17477f; background-color: #e5efff; border-radius: 8; padding: 3 8; margin-top: 8; font-size: 12; }
    .report-chevron { color: #636366; font-size: 12; }
    .detail-status { margin: 0 0 12; }
    .attachment-heading { margin: 8 0 10; }
    .attachment-thumbnail { width: 72; height: 64; border-radius: 9; background-color: #e5efff; color: #285a96; }
    .dark .attachment-thumbnail { background-color: #223854; color: #dceaff; }
    .dark .report-card { background-color: #1c1c1e; border-color: #38383a; }
    .dark .report-excerpt, .dark .report-chevron { color: #aeaeb2; }
    .dark .report-icon, .dark .report-status { color: #dceaff; background-color: #223854; }
    .success-banner {
      margin: 0 16 8; padding: 4 8 4 12; border-radius: 12;
      background-color: #dbf4e5; color: #14532d; font-weight: bold;
    }
    .success-icon { margin-right: 10; font-size: 17; }
    .banner-close { width: 44; height: 44; margin: 0; padding: 0; background-color: transparent; color: #14532d; }
    .dark .success-banner { background-color: #153c27; color: #c0f2d2; }
    .dark .banner-close { color: #c0f2d2; }
    .primary { background-color: #005bbb; color: #ffffff; border-radius: 12; min-height: 44; margin: 0; }
    .dark { background-color: #111111; color: #ffffff; }
    .dark .field { background-color: #252525; color: #ffffff; }
  `],
})
export class ReportBugComponent implements OnDestroy {
  private confirmationTimer?: ReturnType<typeof setTimeout>;

  animateConfirmation(event: EventData): void {
    const banner = event.object as View;
    banner.translateY = -18;
    banner.opacity = 0;
    void banner.animate({ translate: { x: 0, y: 0 }, opacity: 1, duration: 220, curve: 'easeOut' })
      .catch(() => {});
  }

  dismissConfirmation(): void {
    clearTimeout(this.confirmationTimer);
    this.confirmation = '';
  }

  ngOnDestroy(): void {
    clearTimeout(this.confirmationTimer);
  }
  @ViewChild('descriptionInput') private descriptionInput?: ElementRef<TextView>;

  onFormTap(event: GestureEventData): void {
    const input = this.descriptionInput?.nativeElement;
    if (!__IOS__ || !input?.ios || !event.ios) {
      return;
    }
    const field = input.ios as UITextView;
    const point = (event.ios as UITapGestureRecognizer).locationInView(field);
    if (!CGRectContainsPoint(field.bounds, point)) {
      input.dismissSoftInput();
    }
  }

  onScrollLoaded(event: EventData): void {
    if (__IOS__) {
      const scrollView = (event.object as ScrollView).ios as UIScrollView;
      scrollView.keyboardDismissMode = UIScrollViewKeyboardDismissMode.OnDrag;
    }
  }
  readonly dark = Application.systemAppearance() === 'dark';
  view: 'new' | 'history' | 'detail' = 'new';
  description = '';
  error = '';
  confirmation = '';
  busy = false;
  pickingPhoto = false;
  photos: ReportPhoto[] = [];
  readonly trackPhoto = (_index: number, photo: ReportPhoto): string => photo.id;
  reports: BugReport[] = [];
  report?: BugReport;
  preview?: ImageSource;
  more = true;
  private page = 1;
  private pickerDelegate: any;

  constructor(
    private readonly modal: ModalDialogParams,
    private readonly api: BugReportsService,
    private readonly version: VersionService,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  back(): void {
    this.error = '';
    if (this.view === 'detail') {
      this.view = 'history';
    } else if (this.view === 'history') {
      this.view = 'new';
    } else {
      this.modal.closeCallback();
    }
  }

  submit(): Promise<void> {
    return this.run(async () => {
      const description = this.description.trim();
      if (!description) return;
      const result = await this.api.create({
        description,
        screen: 'today',
        appVersion: this.version.getLocalVersion(),
        appBuild: __IOS__ ? String(NSBundle.mainBundle.infoDictionary?.objectForKey('CFBundleVersion') || '') : '',
        platform: Device.os.toLowerCase(),
        osVersion: Device.osVersion,
      }, this.photos.map(photo => photo.bytes));
      clearTimeout(this.confirmationTimer);
      this.confirmation = `Report submitted · ${result.reference}`;
      this.confirmationTimer = setTimeout(() => {
        this.dismissConfirmation();
        if (!(this.cdr as ViewRef).destroyed) this.cdr.detectChanges();
      }, 5000);
      this.description = '';
      this.photos = [];
    });
  }

  history(): void {
    this.view = 'history';
    this.reports = [];
    this.page = 1;
    this.more = true;
    void this.loadPage();
  }

  loadPage(): Promise<void> {
    return this.run(async () => {
      const reports = await this.api.list(this.page);
      this.reports = [...this.reports, ...reports];
      this.more = reports.length === 25;
      this.page++;
    });
  }

  detail(item: BugReport): Promise<void> {
    return this.run(async () => {
      const report = await this.api.detail(item.id);
      this.report = report;
      this.attachmentPreviews = {};
      this.view = 'detail';
      void this.loadAttachmentPreviews(report);
    });
  }

  attachmentPreviews: Record<string, ImageSource | null | undefined> = {};

  private async loadAttachmentPreviews(report: BugReport): Promise<void> {
    for (const file of report.attachments ?? []) {
      let image: ImageSource | null;
      try {
        image = await this.api.attachment(report.id, file.id);
      } catch {
        image = null;
      }
      if (this.report !== report || this.view !== 'detail' || (this.cdr as ViewRef).destroyed) return;
      this.attachmentPreviews[file.id] = image;
      this.cdr.detectChanges();
    }
  }

  openAttachment(id: string): Promise<void> {
    const image = this.attachmentPreviews[id];
    if (image) {
      this.preview = image;
      return Promise.resolve();
    }
    return this.run(async () => {
      if (this.report) {
        this.preview = await this.api.attachment(this.report.id, id);
        this.attachmentPreviews[id] = this.preview;
      }
    });
  }

  pick(): Promise<void> {
    this.descriptionInput?.nativeElement.dismissSoftInput();
    return this.run(async () => {
      if (this.photos.length >= 5) return;
      const providers = await this.pickImages(5 - this.photos.length);
      const attachments: typeof this.photos = [];
      let skipped = 0;
      for (const provider of providers) {
        try {
          const data = await new Promise<NSData>((resolve, reject) => {
            provider.loadDataRepresentationForTypeIdentifierCompletionHandler('public.image', (data, error) => {
              if (data?.length) resolve(data);
              else reject(error);
            });
          });
          const image = UIImage.imageWithData(data);
          if (!image) throw new Error('Unable to decode the selected photo.');
          attachments.push(await this.preparePhoto(image));
        } catch {
          skipped++;
        }
      }
      this.photos = [...this.photos, ...attachments];
      if (skipped) {
        this.error = `${skipped} photo(s) could not be added. Choose images up to 10 MB each.`;
      }
    }, true);
  }

  private async preparePhoto(image: UIImage): Promise<ReportPhoto> {
    const data = UIImageJPEGRepresentation(image, 0.9);
    if (!data || data.length > 10_000_000) throw new Error('Choose a photo under 10 MB.');
    const id = NSUUID.UUID().UUIDString;
    const filePath = path.join(knownFolders.temp().path, `bug-photo-${id}.jpg`);
    if (!data.writeToFileAtomically(filePath, true)) throw new Error('Unable to prepare this photo.');
    try {
      const buffer = getFileAccess().readBufferSync(filePath);
      if (!buffer || buffer.byteLength !== data.length) {
        throw new Error('Unable to read the prepared photo.');
      }
      const bytes = new ArrayBuffer(buffer.byteLength);
      new Uint8Array(bytes).set(new Uint8Array(buffer));
      return { id, preview: ImageSource.fromDataSync(data), bytes };
    } finally {
      await File.fromPath(filePath).remove();
    }
  }

  private pickImages(limit: number): Promise<NSItemProvider[]> {
    if (!__IOS__ || typeof PHPickerViewController === 'undefined') {
      throw new Error('Photo attachments are unavailable on this device.');
    }
    let presenter = Application.ios.rootController as UIViewController;
    while (presenter?.presentedViewController) presenter = presenter.presentedViewController;
    if (!presenter) throw new Error('Unable to open the photo library.');
    return new Promise(resolve => {
      photoDelegateClass ??= (NSObject as any).extend({
        pickerDidFinishPicking(controller: PHPickerViewController, results: NSArray<PHPickerResult>) {
          const selection = Array.from({ length: results.count }, (_, index) => results.objectAtIndex(index).itemProvider);
          controller.dismissViewControllerAnimatedCompletion(true, () => this.finish(selection));
        },
      }, { protocols: [PHPickerViewControllerDelegate], name: 'CCTecBugPhotoDelegate' });
      this.pickerDelegate = photoDelegateClass.new();
      this.pickerDelegate.finish = (selection: NSItemProvider[]) => {
        this.pickerDelegate = undefined;
        resolve(selection.slice(0, limit));
      };
      const configuration = PHPickerConfiguration.new();
      configuration.filter = PHPickerFilter.imagesFilter;
      configuration.selectionLimit = limit;
      const picker = PHPickerViewController.alloc().initWithConfiguration(configuration);
      picker.modalPresentationStyle = UIModalPresentationStyle.FullScreen;
      picker.delegate = this.pickerDelegate;
      presenter.presentViewControllerAnimatedCompletion(picker, true, null);
    });
  }

  private async run(task: () => Promise<void>, pickingPhoto = false): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.pickingPhoto = pickingPhoto;
    this.error = '';
    try {
      await task();
    } catch (error) {
      this.error = error?.message || 'Something went wrong. Please try again.';
    } finally {
      this.busy = false;
      this.pickingPhoto = false;
      if (!(this.cdr as ViewRef).destroyed) this.cdr.detectChanges();
    }
  }
}
