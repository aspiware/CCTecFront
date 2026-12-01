import { ChangeDetectorRef, Component, NO_ERRORS_SCHEMA, OnDestroy, OnInit } from '@angular/core';
import { NativeScriptCommonModule } from '@nativescript/angular';
import { SummaryService } from './summary.service';
import { CommonModule } from '@angular/common';
import { UsersService } from "~/app/shared/services/users.service";
import { UserModel } from '../shared/models/user.model';
import { Application, Page } from '@nativescript/core';
import { weekBarWidth, weekChartScale } from './week-chart';

@Component({
  standalone: true,
  selector: 'app-summary',
  imports: [NativeScriptCommonModule, CommonModule],
  schemas: [NO_ERRORS_SCHEMA],
  templateUrl: './summary.component.html',
  styleUrl: './summary.component.scss',
})
export class SummaryComponent implements OnInit, OnDestroy {
  public showWeeklyReportExport = false;
  public isExportingWeeklyReport = false;
  public showMeterRentalAmount = true;
  public showBillingPlatform = true;
  public isDarkTheme = Application.systemAppearance() === 'dark';
  public isSyncing = false;
  public user: UserModel;
  public weekAverage: any = {};

  public get weekChartScale(): number {
    return weekChartScale(this.weekAverage.totalsPerDay ?? []);
  }

  public readonly weekBarWidth = weekBarWidth;
  public summaryAmount: any = {
    meterRent: 0,
    billingPlatform: 0,
    carRentalAmount: 0,
    toolRentalAmount: 0,
    net: 0
  };
  private appearanceChangedHandler?: () => void;


  constructor(
    private usersService: UsersService,
    private summaryService: SummaryService,
    private cdr: ChangeDetectorRef,
    private page: Page
  ) {

  }

  ngOnInit(): void {
    this.syncTheme();
    this.appearanceChangedHandler = () => {
      this.syncTheme();
      this.cdr.detectChanges();
    };
    Application.on(Application.systemAppearanceChangedEvent, this.appearanceChangedHandler);

    this.user = this.usersService.getUser();

    this.syncSummary();
  }

  ngOnDestroy(): void {
    if (this.appearanceChangedHandler) {
      Application.off(Application.systemAppearanceChangedEvent, this.appearanceChangedHandler);
    }
  }

  public onRootLoaded(): void {
    this.syncTheme();
    this.cdr.detectChanges();
  }

  public syncSummary() {
    if (this.usersService.isDemoUser(this.user)) {
      const totalsPerDay = [
          { date: '2026-03-09', total: 380 },
          { date: '2026-03-10', total: 425 },
          { date: '2026-03-11', total: 460 },
          { date: '2026-03-12', total: 398 },
          { date: '2026-03-13', total: 399.75 },
        ];
      this.weekAverage = {
        totalsPerDay,
      };
      this.weekAverage.dailyAverage = this.calculateDailyAverage(totalsPerDay);
      this.weekAverage.todayHourlyAverage = this.calculateTodayHourlyAverage(totalsPerDay);
      this.summaryAmount = {
        startDate: '2026-03-01',
        endDate: '2026-03-14',
        gross: 2485.75,
        meterRent: 35,
        billingPlatform: 12,
        carRentalAmount: 55,
        toolRentalAmount: 18,
        net: 2365.75,
      };
      this.isSyncing = false;
      this.cdr.detectChanges();
      return;
    }

    if (this.isSyncing) {
      return;
    }

    this.isSyncing = true;
    this.cdr.detectChanges();
    let pending = 2;
    const onDone = () => {
      pending -= 1;
      if (pending <= 0) {
        this.isSyncing = false;
      }
      this.cdr.detectChanges();
    };

    this.summaryService.getNextPayment(this.user.userId).subscribe({
      next: (res) => {
        this.summaryAmount = res;
        onDone();
      },
      error: () => {
        onDone();
      },
    });

    this.summaryService.getWeekAverage(this.user.userId).subscribe({
      next: (res) => {
        console.log('[SUMMARY]', 'weekAverage', res);
        this.weekAverage = res;
        const list = Array.isArray(res?.totalsPerDay) ? res.totalsPerDay : [];
        this.weekAverage.dailyAverage = this.calculateDailyAverage(list);
        this.weekAverage.todayHourlyAverage = Number(res?.todayHourlyAverage || 0);
        this.weekAverage.totalsPerDay = list;
        onDone();
      },
      error: () => {
        onDone();
      },
    });
  }

  public onSummaryDirectRefresh(): void {
    this.syncSummary();
  }

  public onWeeklyReportExport(): void {}

  protected formatMinus(value: number): string {
    if (!value) {
      return '0.00';
    }
    return `-${value}`;
  }

  private calculateDailyAverage(list: Array<{ date: string; total: number }>): number {
    return list.length
      ? list.reduce((total, item) => total + Number(item.total || 0), 0) / list.length
      : 0;
  }

  private calculateTodayHourlyAverage(list: Array<{ date: string; total: number }>): number {
    const todayKey = this.toDateKey(new Date());
    const todayItem = list.find((item) => this.toDateKey(item.date) === todayKey);
    const todayTotal = Number(todayItem?.total || 0);
    if (!todayTotal) {
      return 0;
    }

    const now = new Date();
    const startHour = 8;
    const endHour = 18;
    const endMinutes = 30;
    const start = new Date(now);
    start.setHours(startHour, 0, 0, 0);
    const end = new Date(now);
    end.setHours(endHour, endMinutes, 0, 0);

    if (now <= start) {
      return 0;
    }

    const effectiveEnd = now < end ? now : end;
    const elapsedHours = (effectiveEnd.getTime() - start.getTime()) / (1000 * 60 * 60);
    if (elapsedHours <= 0) {
      return 0;
    }

    return todayTotal / elapsedHours;
  }

  private toDateKey(value: string | Date): string {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) {
      return '';
    }

    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private syncTheme(): void {
    const appAppearance = Application.systemAppearance();
    if (appAppearance === 'dark' || appAppearance === 'light') {
      this.isDarkTheme = appAppearance === 'dark';
      return;
    }

    const pageClassName = String(this.page.className || '');
    this.isDarkTheme = pageClassName.includes('ns-dark');
  }

}
