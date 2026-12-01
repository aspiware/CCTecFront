import { ChangeDetectorRef, Component, NO_ERRORS_SCHEMA, ViewRef } from '@angular/core';
import { ModalDialogParams, NativeScriptCommonModule } from '@nativescript/angular';
import { Application, Device, File, ImageSource, knownFolders, path } from '@nativescript/core';
import { getFileAccess } from '@nativescript/core/file-system';
import { VersionService } from '../shared/services/version.service';
import { BugReport, BugReportsService } from './bug-reports.service';

let photoDelegateClass: any;

@Component({
  standalone: true,
  imports: [NativeScriptCommonModule],
  schemas: [NO_ERRORS_SCHEMA],
  template: `
    <ModalStack dismissEnabled="false">
      <GridLayout rows="auto,*" [class]="dark ? 'report dark' : 'report'">
        <GridLayout columns="auto,*,auto" class="header">
          <Button [text]="view === 'new' ? 'Close' : 'Back'" [isEnabled]="!busy" (tap)="back()"></Button>
          <Label col="1" [text]="view === 'new' ? 'Report Bug' : view === 'history' ? 'My Reports' : report?.reference"
            class="title" verticalAlignment="center" textAlignment="center"></Label>
          <Button col="2" *ngIf="view === 'new'" text="My Reports" [isEnabled]="!busy" (tap)="history()"></Button>
        </GridLayout>
        <ScrollView row="1">
          <StackLayout padding="16">
            <ActivityIndicator [busy]="busy" [visibility]="busy ? 'visible' : 'collapse'" width="24" height="24"></ActivityIndicator>
            <Label [text]="error" *ngIf="error" class="notice" textWrap="true"></Label>
            <Label [text]="confirmation" *ngIf="confirmation && view === 'new'" class="notice" textWrap="true"></Label>
            <StackLayout *ngIf="view === 'new'">
              <Label text="What happened in CCTec?" class="title"></Label>
              <TextView class="field" hint="Describe the issue" [text]="description"
                (textChange)="description = $event.value" [isEnabled]="!busy" height="140"></TextView>
              <Label text="Screenshots · up to 5 photos, 10 MB each" class="notice" textWrap="true"></Label>
              <Label text="Review photos and remove any customer or order information before sending." textWrap="true"></Label>
              <GridLayout *ngFor="let photo of photos; let i = index" columns="64,*,auto" class="field">
                <Image [src]="photo.preview" width="60" height="60" stretch="aspectFill" (tap)="preview = photo.preview"></Image>
                <Label col="1" [text]="'Photo ' + (i + 1)" verticalAlignment="middle"></Label>
                <Button col="2" text="Remove" [isEnabled]="!busy" (tap)="photos.splice(i, 1)"></Button>
              </GridLayout>
              <Button text="Attach photo" [isEnabled]="!busy && photos.length < 5" (tap)="pick()"></Button>
              <Button text="Send" class="primary" [isEnabled]="!busy && !!description.trim()" (tap)="submit()"></Button>
            </StackLayout>
            <StackLayout *ngIf="view === 'history'">
              <Label *ngIf="!busy && !error && !reports.length" text="No reports yet."></Label>
              <Button *ngFor="let item of reports" [text]="item.reference + ' · ' + item.status"
                [isEnabled]="!busy" (tap)="detail(item)"></Button>
              <Button *ngIf="more" text="Load more" [isEnabled]="!busy" (tap)="loadPage()"></Button>
            </StackLayout>
            <StackLayout *ngIf="view === 'detail' && report">
              <Label [text]="report.status" class="notice"></Label>
              <Label [text]="report.description" textWrap="true"></Label>
              <Button *ngFor="let file of report.attachments; let i = index"
                [text]="file.name || file.filename || 'Photo ' + (i + 1)" [isEnabled]="!busy" (tap)="openAttachment(file.id)"></Button>
            </StackLayout>
          </StackLayout>
        </ScrollView>
        <GridLayout *ngIf="preview" rowSpan="2" rows="auto,*" backgroundColor="#111111">
          <Button text="Close preview" color="#ffffff" (tap)="preview = undefined"></Button>
          <Image row="1" [src]="preview" stretch="aspectFit"></Image>
        </GridLayout>
      </GridLayout>
    </ModalStack>
  `,
  styles: [`
    .report { background-color: #f2f2f7; color: #1c1c1e; }
    .header { padding: 12; }
    .title { font-size: 18; font-weight: bold; }
    .field { background-color: #ffffff; color: #1c1c1e; border-radius: 12; padding: 10; margin: 8 0; }
    .notice { margin: 8 0; }
    .primary { background-color: #005bbb; color: #ffffff; border-radius: 12; }
    .dark { background-color: #111111; color: #ffffff; }
    .dark .field { background-color: #252525; color: #ffffff; }
  `],
})
export class ReportBugComponent {
  readonly dark = Application.systemAppearance() === 'dark';
  view: 'new' | 'history' | 'detail' = 'new';
  description = '';
  error = '';
  confirmation = '';
  busy = false;
  photos: Array<{ preview: ImageSource; bytes: ArrayBuffer }> = [];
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
      this.confirmation = `Report submitted · ${result.reference}`;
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
      this.report = await this.api.detail(item.id);
      this.view = 'detail';
    });
  }

  openAttachment(id: string): Promise<void> {
    return this.run(async () => {
      if (this.report) this.preview = await this.api.attachment(this.report.id, id);
    });
  }

  pick(): Promise<void> {
    return this.run(async () => {
      if (this.photos.length >= 5) return;
      const image = await this.pickImage();
      if (!image) return;
      const data = UIImageJPEGRepresentation(image, 0.9);
      if (!data || data.length > 10_000_000) throw new Error('Choose a photo under 10 MB.');
      const filePath = path.join(knownFolders.temp().path, `bug-photo-${Date.now()}.jpg`);
      if (!data.writeToFileAtomically(filePath, true)) throw new Error('Unable to prepare this photo.');
      try {
        this.photos.push({ preview: new ImageSource(image), bytes: getFileAccess().readBufferSync(filePath) });
      } finally {
        await File.fromPath(filePath).remove();
      }
    });
  }

  private pickImage(): Promise<UIImage | undefined> {
    if (!__IOS__ || !UIImagePickerController.isSourceTypeAvailable(UIImagePickerControllerSourceType.PhotoLibrary)) {
      throw new Error('Photo attachments are unavailable on this device.');
    }
    let presenter = Application.ios.rootController as UIViewController;
    while (presenter?.presentedViewController) presenter = presenter.presentedViewController;
    if (!presenter) throw new Error('Unable to open the photo library.');
    return new Promise(resolve => {
      photoDelegateClass ??= (NSObject as any).extend({
        imagePickerControllerDidCancel(controller: UIImagePickerController) {
          controller.dismissViewControllerAnimatedCompletion(true, () => this.finish());
        },
        imagePickerControllerDidFinishPickingMediaWithInfo(controller: UIImagePickerController, info: NSDictionary<any, any>) {
          const image = info.objectForKey(UIImagePickerControllerOriginalImage);
          controller.dismissViewControllerAnimatedCompletion(true, () => this.finish(image));
        },
      }, { protocols: [UIImagePickerControllerDelegate, UINavigationControllerDelegate], name: 'CCTecBugPhotoDelegate' });
      this.pickerDelegate = photoDelegateClass.new();
      this.pickerDelegate.finish = (image?: UIImage) => {
        this.pickerDelegate = undefined;
        resolve(image);
      };
      const picker = UIImagePickerController.new();
      picker.sourceType = UIImagePickerControllerSourceType.PhotoLibrary;
      picker.modalPresentationStyle = UIModalPresentationStyle.FullScreen;
      picker.delegate = this.pickerDelegate;
      presenter.presentViewControllerAnimatedCompletion(picker, true, null);
    });
  }

  private async run(task: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    try {
      await task();
    } catch (error) {
      this.error = error?.message || 'Something went wrong. Please try again.';
    } finally {
      this.busy = false;
      if (!(this.cdr as ViewRef).destroyed) this.cdr.detectChanges();
    }
  }
}
