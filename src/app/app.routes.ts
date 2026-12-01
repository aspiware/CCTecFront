import { Routes } from '@angular/router';
import { TabsContainerComponent } from './tabs/tabs-container.component';
import { SummaryComponent } from './summary/summary.component';
import { JobsComponent } from './jobs/jobs.component';
import { ExpensesComponent } from './expenses/expenses.component';
import { TodayComponent } from './today/today.component';
import { SettingsComponent } from './settings/settings.component';
import { CustomerConsentComponent } from './customer-consent/customer-consent.component';
import { SubscriptionComponent } from './subscription/subscription.component';
import { subscriptionGuard } from './subscription/subscription.guard';
import { LoginComponent } from './login/login.component';
import { authGuard } from './login/auth.guard';
import { ActivateServiceComponent } from './activate-service/activate-service.component';
import { ResidentialJobPricesComponent } from './residential-job-prices/residential-job-prices.component';
import { XhJobPricesComponent } from './xh-job-prices/xh-job-prices.component';
import { FiberJobPricesComponent } from './fiber-job-prices/fiber-job-prices.component';
import { BusinessJobPricesComponent } from './business-job-prices/business-job-prices.component';
import { PayrollComponent } from './payroll/payroll.component';
import { XmUpdateTokenComponent } from './xm-update-token/xm-update-token.component';
import { XmIngressComponent } from './xm-ingress/xm-ingress.component';
import { XmPhtScansComponent } from './xm-pht-scans/xm-pht-scans.component';
import { SmsSurveyComponent } from './sms-survey/sms-survey.component';
import { SmsAvailabilityComponent } from './sms-availability/sms-availability.component';
import { EzeeTabsContainerComponent } from './providers/ezee/tabs/ezee-tabs-container.component';
import { EzeeHomeComponent } from './providers/ezee/home/ezee-home.component';
import { EzeeOrdersComponent } from './providers/ezee/orders/ezee-orders.component';
import { EzeeSettingsComponent } from './providers/ezee/settings/ezee-settings.component';
import { EzeeJobsComponent } from './providers/ezee/jobs/ezee-jobs.component';
import { EzeeExpensesComponent } from './providers/ezee/expenses/ezee-expenses.component';
import { EzeePayrollComponent } from './providers/ezee/settings/ezee-payroll.component';
import { EzeePayRateComponent } from './providers/ezee/settings/ezee-pay-rate.component';
import { EzeeSmsEditorComponent } from './providers/ezee/settings/ezee-sms-editor.component';
import { ezeeProviderGuard, xfinityProviderGuard } from './shared/guards/provider-route.guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'tabs',
    pathMatch: 'full',
  },
  {
    path: 'subscription',
    component: SubscriptionComponent,
  },
  {
    path: 'login',
    component: LoginComponent,
  },
  {
    path: 'tabs',
    canActivate: [authGuard, xfinityProviderGuard, subscriptionGuard],
    component: TabsContainerComponent,
    children: [
      {
        path: 'summary',
        outlet: 'summaryTab',
        component: SummaryComponent,
      },
      {
        path: 'jobs',
        outlet: 'jobListTab',
        component: JobsComponent,
      },
      {
        path: 'expenses',
        outlet: 'expensesTab',
        component: ExpensesComponent,
      },
      {
        path: 'activate-service',
        outlet: 'jobListTab',
        component: ActivateServiceComponent,
      },
      {
        path: 'today',
        outlet: 'todayListTab',
        component: TodayComponent,
      },
      {
        path: 'customer-consent',
        outlet: 'todayListTab',
        component: CustomerConsentComponent,
      },
      {
        path: 'activate-service',
        outlet: 'todayListTab',
        component: ActivateServiceComponent,
      },
      {
        path: 'xm-ingress',
        outlet: 'todayListTab',
        component: XmIngressComponent,
      },
      {
        path: 'xm-pht-scans',
        outlet: 'todayListTab',
        component: XmPhtScansComponent,
      },
      {
        path: 'settings',
        outlet: 'settingsTab',
        component: SettingsComponent,
      },
      {
        path: 'residential-job-prices',
        outlet: 'settingsTab',
        component: ResidentialJobPricesComponent,
      },
      {
        path: 'xh-job-prices',
        outlet: 'settingsTab',
        component: XhJobPricesComponent,
      },
      {
        path: 'fiber-job-prices',
        outlet: 'settingsTab',
        component: FiberJobPricesComponent,
      },
      {
        path: 'business-job-prices',
        outlet: 'settingsTab',
        component: BusinessJobPricesComponent,
      },
      {
        path: 'payroll',
        outlet: 'settingsTab',
        component: PayrollComponent,
      },
      {
        path: 'xm-update-token',
        outlet: 'settingsTab',
        component: XmUpdateTokenComponent,
      },
      {
        path: 'sms-survey',
        outlet: 'settingsTab',
        component: SmsSurveyComponent,
      },
      {
        path: 'sms-availability',
        outlet: 'settingsTab',
        component: SmsAvailabilityComponent,
      },
    ],
  },
  {
    path: 'ezee-tabs',
    canActivate: [authGuard, ezeeProviderGuard, subscriptionGuard],
    component: EzeeTabsContainerComponent,
    children: [
      {
        path: 'home',
        outlet: 'ezeeHomeTab',
        component: EzeeHomeComponent,
      },
      {
        path: 'orders',
        outlet: 'ezeeOrdersTab',
        component: EzeeOrdersComponent,
      },
      {
        path: 'jobs',
        outlet: 'ezeeJobsTab',
        component: EzeeJobsComponent,
      },
      {
        path: 'expenses',
        outlet: 'ezeeExpensesTab',
        component: EzeeExpensesComponent,
      },
      {
        path: 'settings',
        outlet: 'ezeeSettingsTab',
        component: EzeeSettingsComponent,
      },
      {
        path: 'payroll',
        outlet: 'ezeeSettingsTab',
        component: EzeePayrollComponent,
      },
      {
        path: 'pay-rate',
        outlet: 'ezeeSettingsTab',
        component: EzeePayRateComponent,
      },
      {
        path: 'sms-availability',
        outlet: 'ezeeSettingsTab',
        component: EzeeSmsEditorComponent,
        data: { type: 'availability' },
      },
      {
        path: 'sms-google-review',
        outlet: 'ezeeSettingsTab',
        component: EzeeSmsEditorComponent,
        data: { type: 'google-review' },
      },
    ],
  },
];
