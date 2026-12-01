import { ChangeDetectorRef, Component, NO_ERRORS_SCHEMA, ViewRef } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { NativeScriptCommonModule, RouterExtensions } from '@nativescript/angular';
import { alert, Application } from '@nativescript/core';
import { firstValueFrom } from 'rxjs';
import { MenuButtonAction } from '../../../shared/components/menu-button/common';
import { EzeeSmsSettingsService, EzeeSmsType, readEzeeSms } from './ezee-sms-templates';

@Component({
  standalone: true,
  imports: [NativeScriptCommonModule],
  schemas: [NO_ERRORS_SCHEMA],
  template: `
    <ActionBar class="action-bar" [title]="title">
      <ActionItem ios.position="right" [visibility]="busy ? 'collapse' : 'visible'">
        <StackLayout>
          <MenuButton style="height: 48; width: 35; padding: 0; margin: 0;" [useSFIcon]="true"
            [sfIconName]="'ellipsis.circle'" [isRightSide]="true" [options]="saveMenu"
            [isEnabled]="loaded" accessibilityLabel="SMS settings actions" (selected)="save()"></MenuButton>
        </StackLayout>
      </ActionItem>
      <ActionItem ios.position="right" [visibility]="busy ? 'visible' : 'collapse'">
        <ActivityIndicator [busy]="busy" width="20" height="20"></ActivityIndicator>
      </ActionItem>
    </ActionBar>
    <ScrollView [class]="isDarkTheme ? 'sms-editor sms-dark' : 'sms-editor'">
      <StackLayout padding="16">
        <Label *ngIf="error" [text]="error" textWrap="true"></Label>
        <Button *ngIf="!loaded && !busy" text="Retry" (tap)="load()"></Button>
        <StackLayout *ngIf="loaded">
          <StackLayout class="sms-card">
            <Label text="English" class="sms-label"></Label>
            <TextView class="sms-input" hint="Write the English message" accessibilityLabel="English SMS message"
              [isEnabled]="!busy" [text]="templates.english" (textChange)="templates.english = $event.value"></TextView>
          </StackLayout>
          <StackLayout class="sms-card">
            <Label text="Español" class="sms-label"></Label>
            <TextView class="sms-input" hint="Escribe el mensaje en español" accessibilityLabel="Mensaje SMS en español"
              [isEnabled]="!busy" [text]="templates.spanish" (textChange)="templates.spanish = $event.value"></TextView>
          </StackLayout>
          <Label [text]="hint" class="sms-hint" textWrap="true"></Label>
        </StackLayout>
      </StackLayout>
    </ScrollView>
  `,
  styles: [`
    .sms-editor { background-color: #f2f2f7; }
    .sms-card { background-color: #ffffff; border-radius: 16; padding: 14; margin-bottom: 14; }
    .sms-label { color: #1c1c1e; font-size: 16; font-weight: bold; margin-bottom: 8; }
    .sms-input {
      background-color: #f6f6fa; color: #1c1c1e; placeholder-color: #636366;
      border-width: 1; border-color: #c7c7cc; border-radius: 10;
      padding: 12; margin: 0; height: 182; font-size: 16;
    }
    .sms-hint { color: #51515a; font-size: 13; margin: 0 4 16; }
    .sms-dark { background-color: #111113; }
    .sms-dark .sms-card { background-color: #1c1c1e; }
    .sms-dark .sms-label { color: #ffffff; }
    .sms-dark .sms-input { background-color: #2c2c2e; color: #ffffff; placeholder-color: #aeaeb2; border-color: #636366; }
    .sms-dark .sms-hint { color: #c7c7cc; }
  `],
})
export class EzeeSmsEditorComponent {
  public readonly saveMenu: MenuButtonAction[] = [{
    name: 'Save',
    icon: 'checkmark.circle',
    destructive: true,
    confirm: {
      title: 'Are you sure you want to save changes?',
      confirmText: 'Yes',
      cancelText: 'Cancel',
      presentation: 'anchor',
    },
  }];
  public readonly isDarkTheme = Application.systemAppearance() === 'dark';
  private readonly type: EzeeSmsType;
  public readonly title: string;
  public readonly hint: string;
  public templates: ReturnType<typeof readEzeeSms>;
  public busy = false;
  public loaded = false;
  public error = '';

  constructor(
    route: ActivatedRoute,
    private readonly router: RouterExtensions,
    private readonly settings: EzeeSmsSettingsService,
    private readonly cdr: ChangeDetectorRef,
  ) {
    this.type = route.snapshot.data['type'];
    this.title = this.type === 'availability' ? 'Availability SMS' : 'Google Review SMS';
    this.hint = this.type === 'availability'
      ? 'Use {customer} for the customer name and {time} for the appointment time.'
      : 'Use {customer} for the customer name, {techName} for the technician name, {techNumber} for the technician number, and {reviewLink} for the review link.';
    this.templates = readEzeeSms(this.type);
  }

  public ngOnInit(): void {
    void this.load();
  }

  public async load(): Promise<void> {
    if (this.busy) {
      return;
    }
    this.busy = true;
    this.error = '';
    try {
      const { data } = await firstValueFrom(this.settings.load());
      this.templates = readEzeeSms(this.type, data ?? {});
      this.loaded = true;
    } catch (error) {
      this.error = error?.error?.message || (error?.name === 'TimeoutError'
        ? 'SMS settings took too long to load. Please try again.'
        : 'Unable to load SMS settings.');
    } finally {
      this.finishRequest();
    }
  }

  public async save(): Promise<void> {
    if (this.busy || !this.loaded) {
      return;
    }
    if (!this.templates.english.trim() || !this.templates.spanish.trim()) {
      await alert('Enter a message in both languages.');
      return;
    }
    this.busy = true;
    this.error = '';
    try {
      await firstValueFrom(this.settings.save(this.type, this.templates));
      this.router.back();
    } catch (error) {
      this.error = error?.error?.message || 'Unable to save SMS settings.';
    } finally {
      this.finishRequest();
    }
  }

  private finishRequest(): void {
    this.busy = false;
    if (!(this.cdr as ViewRef).destroyed) {
      this.cdr.detectChanges();
    }
  }
}
