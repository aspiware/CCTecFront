import { ChangeDetectorRef, Component, NO_ERRORS_SCHEMA, ViewRef } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { NativeScriptCommonModule, RouterExtensions } from '@nativescript/angular';
import { alert } from '@nativescript/core';
import { firstValueFrom } from 'rxjs';
import { EzeeSmsSettingsService, EzeeSmsType, readEzeeSms } from './ezee-sms-templates';

@Component({
  standalone: true,
  imports: [NativeScriptCommonModule],
  schemas: [NO_ERRORS_SCHEMA],
  template: `
    <ActionBar class="action-bar" [title]="title"></ActionBar>
    <ScrollView>
      <StackLayout padding="16">
        <ActivityIndicator *ngIf="busy" [busy]="true" width="28" height="28"></ActivityIndicator>
        <Label *ngIf="error" [text]="error" textWrap="true"></Label>
        <Button *ngIf="!loaded && !busy" text="Retry" (tap)="load()"></Button>
        <StackLayout *ngIf="loaded" [isEnabled]="!busy">
        <Label [text]="hint" textWrap="true" marginBottom="16"></Label>
        <Label text="English" fontWeight="bold"></Label>
        <TextView [text]="templates.english" (textChange)="templates.english = $event.value"
          height="150" marginBottom="16"></TextView>
        <Label text="Spanish" fontWeight="bold"></Label>
        <TextView [text]="templates.spanish" (textChange)="templates.spanish = $event.value"
          height="150" marginBottom="16"></TextView>
        <Button text="Save" (tap)="save()"></Button>
        </StackLayout>
      </StackLayout>
    </ScrollView>
  `,
})
export class EzeeSmsEditorComponent {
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
    this.title = this.type === 'availability' ? 'Availability' : 'Google Review';
    this.hint = this.type === 'availability'
      ? 'Use {customer} for the customer name and {time} for the appointment time.'
      : 'Use {customer} for the customer name and {reviewLink} for the review link.';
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
