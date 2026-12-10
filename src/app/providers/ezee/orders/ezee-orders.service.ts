import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { File, Http, knownFolders, path } from '@nativescript/core';
import { getBoolean, getString, setBoolean } from '@nativescript/core/application-settings';
import { BehaviorSubject, finalize, Observable, of, Subject, tap, timeout } from 'rxjs';
import { ConfigService } from '../../../shared/services/config.service';
import {
  EzeeOrderGroup,
  EzeeTruckEquipmentDetail,
  EzeeTruckEquipmentGroup,
  EzeeOrderChargeUpdate,
  EzeeChargeOptionsResponse,
  EzeeAddOrderNoteResponse,
  EzeeOrderCustomerResponse,
  EzeeOrderNotesResponse,
  EzeeFinalizeOrderResponse,
  EzeeFinalizeReason,
  EzeeOrderStatusResponse,
  EzeeOrderEquipmentResponse,
  EzeeOrderPackagesResponse,
  EzeeWorkOrderInfoResponse,
  EzeeOspTicketTemplateResponse,
  EzeeAddOrderEquipmentResponse,
  EzeeSwapOrderEquipmentResponse,
  EzeePreProvisionOrderResponse,
  EzeeOrderListItem,
  EzeeOrdersDay,
  EzeeOrdersResponse,
  EzeeOrdersByDateResponse,
} from './ezee-order.model';

@Injectable({ providedIn: 'root' })
export class EzeeOrdersService {
  private static readonly OPEN_PHOTOS_AFTER_FINALIZE_KEY = 'ezee-open-photos-after-finalize';

  public get openPhotosAfterFinalize(): boolean {
    return getBoolean(EzeeOrdersService.OPEN_PHOTOS_AFTER_FINALIZE_KEY, true);
  }

  public set openPhotosAfterFinalize(enabled: boolean) {
    setBoolean(EzeeOrdersService.OPEN_PHOTOS_AFTER_FINALIZE_KEY, enabled);
  }

  private readonly ordersSubject = new BehaviorSubject<EzeeOrderListItem[]>([]);
  private readonly summarySubject = new BehaviorSubject<EzeeOrdersDay>(this.emptySummary());
  private readonly loadingSubject = new BehaviorSubject<boolean>(false);
  private readonly errorSubject = new Subject<string>();
  private readonly historyOrdersSubject = new BehaviorSubject<EzeeOrderListItem[]>([]);
  private readonly historyLoadingSubject = new BehaviorSubject<boolean>(false);
  private readonly historyErrorSubject = new Subject<string>();
  private historyRequestId = 0;

  public getTruckEquipment(): Observable<{ data: { total: number; equipment: EzeeTruckEquipmentGroup[] } }> {
    const headers = new HttpHeaders({ Authorization: `Bearer ${getString('token', '')}` });
    return this.httpClient.get<{ data: { total: number; equipment: EzeeTruckEquipmentGroup[] } }>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/truck-equipment`, { headers }
    ).pipe(timeout(20000));
  }

  public getTruckEquipmentDetail(groupId: string, id: string): Observable<{ data: EzeeTruckEquipmentDetail }> {
    const headers = new HttpHeaders({ Authorization: `Bearer ${getString('token', '')}` });
    return this.httpClient.get<{ data: EzeeTruckEquipmentDetail }>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/truck-equipment/${encodeURIComponent(groupId)}/${encodeURIComponent(id)}`,
      { headers }
    ).pipe(timeout(20000));
  }

  public getTechnicianStatuses(): Observable<{ data: Array<{ id: string; name: string; selected?: boolean }> }> {
    const headers = new HttpHeaders({ Authorization: `Bearer ${getString('token', '')}` });
    return this.httpClient.get<{ data: Array<{ id: string; name: string; selected?: boolean }> }>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/technician-statuses`, { headers }
    ).pipe(timeout(20000));
  }

  public setTechnicianStatus(id: string): Observable<unknown> {
    const headers = new HttpHeaders({ Authorization: `Bearer ${getString('token', '')}` });
    return this.httpClient.patch(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/technician-statuses/${encodeURIComponent(id)}`,
      {}, { headers }
    ).pipe(timeout(20000));
  }
  private readonly chargesChangedSubject = new Subject<void>();
  public readonly chargesChanged$ = this.chargesChangedSubject.asObservable();
  private customerCache = new Map<string, EzeeOrderCustomerResponse>();
  private customerCacheToken = '';

  public readonly orders$ = this.ordersSubject.asObservable();
  public readonly summary$ = this.summarySubject.asObservable();
  public readonly loading$ = this.loadingSubject.asObservable();
  public readonly error$ = this.errorSubject.asObservable();
  public readonly historyOrders$ = this.historyOrdersSubject.asObservable();
  public readonly historyLoading$ = this.historyLoadingSubject.asObservable();
  public readonly historyError$ = this.historyErrorSubject.asObservable();

  constructor(
    private httpClient: HttpClient,
    private configService: ConfigService
  ) {
    this.configService.isLoggedIn$.subscribe((loggedIn) => {
      if (!loggedIn) {
        this.customerCache = new Map();
        this.customerCacheToken = '';
      }
    });
  }

  public getOrderEquipment(number: string): Observable<EzeeOrderEquipmentResponse> {
    const token = getString('token', '');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
    });

    return this.httpClient.get<EzeeOrderEquipmentResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/equipment/${encodeURIComponent(number)}`,
      { headers }
    ).pipe(timeout(20000));
  }

  public getOrderPackages(number: string): Observable<EzeeOrderPackagesResponse> {
    const token = getString('token', '');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
    });

    return this.httpClient.get<EzeeOrderPackagesResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/packages/${encodeURIComponent(number)}`,
      { headers }
    ).pipe(timeout(20000));
  }

  public getWorkOrderInfo(number: string): Observable<EzeeWorkOrderInfoResponse> {
    const token = getString('token', '');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
    });

    return this.httpClient.get<EzeeWorkOrderInfoResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/address/${encodeURIComponent(number)}`,
      { headers }
    ).pipe(timeout(20000));
  }

  public getOspTicketTemplate(number: string): Observable<EzeeOspTicketTemplateResponse> {
    const token = getString('token', '');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
    });

    return this.httpClient.get<EzeeOspTicketTemplateResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/osp-ticket-template/${encodeURIComponent(number)}`,
      { headers }
    ).pipe(timeout(20000));
  }

  public async downloadOrderScreenshot(number: string): Promise<File> {
    const token = getString('token', '');
    const response = await Http.request({
      url: `${this.configService.getUrlBase()}/ezee-fiber/orders/${encodeURIComponent(number)}/screenshot`,
      method: 'GET',
      headers: { Authorization: `Bearer ${token}`, Accept: 'image/png' },
      timeout: 60000,
    });

    if (response.statusCode !== 200 || !response.content) {
      const fallback = 'Unable to capture the Ezee Fiber work order.';
      let message = fallback;
      try {
        message = String(response.content?.toJSON()?.message || fallback);
      } catch {
        // Keep the default message when the response is not JSON.
      }
      throw new Error(message);
    }

    const fileName = `Ezee_Fiber_Order_${encodeURIComponent(number)}.png`;
    const screenshotFolder = knownFolders.temp().getFolder('ezee-order-screenshots');
    return response.content.toFile(path.join(screenshotFolder.path, fileName));
  }

  public addOrderEquipment(
    number: string,
    id: string
  ): Observable<EzeeAddOrderEquipmentResponse> {
    const token = getString('token', '');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });

    return this.httpClient.post<EzeeAddOrderEquipmentResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/equipment/add/${encodeURIComponent(number)}`,
      { id },
      { headers }
    ).pipe(timeout(20000));
  }

  public swapOrderEquipment(
    number: string,
    removeId: string,
    id: string
  ): Observable<EzeeSwapOrderEquipmentResponse> {
    const token = getString('token', '');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });

    return this.httpClient.post<EzeeSwapOrderEquipmentResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/equipment/swap/${encodeURIComponent(number)}`,
      { removeId, id },
      { headers }
    ).pipe(timeout(20000));
  }

  public getChargeOptions(number: string): Observable<EzeeChargeOptionsResponse> {
    const token = getString('token', '');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
    });

    return this.httpClient.get<EzeeChargeOptionsResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/${encodeURIComponent(number)}/charge-options`,
      { headers }
    ).pipe(timeout(20000));
  }

  public updateOrder(
    number: string,
    updates: { charges?: EzeeOrderChargeUpdate[]; notes?: string | null; baseWorkType?: string }
  ): Observable<any> {
    const token = getString('token', '');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
    });

    return this.httpClient.patch<any>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/${encodeURIComponent(number)}/charges`,
      updates,
      { headers }
    ).pipe(
      timeout(20000),
      tap((response) => {
        if (!response?.error && updates.charges !== undefined) {
          this.chargesChangedSubject.next();
        }
      })
    );
  }

  public getOrderCustomer(number: string, refresh = false): Observable<EzeeOrderCustomerResponse> {
    const token = getString('token', '');
    if (token !== this.customerCacheToken) {
      this.customerCache = new Map();
      this.customerCacheToken = token;
    }
    const cache = this.customerCache;
    const cached = cache.get(number);
    if (!refresh && cached) {
      return of(cached);
    }
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    return this.httpClient.get<EzeeOrderCustomerResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/${encodeURIComponent(number)}/customer`,
      { headers }
    ).pipe(
      timeout(20000),
      tap((response) => {
        if (token && cache === this.customerCache && response.data.customer && !response.error) {
          cache.set(number, response);
        }
      })
    );
  }

  public getOrderNotes(number: string): Observable<EzeeOrderNotesResponse> {
    const token = getString('token', '');
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    return this.httpClient.get<EzeeOrderNotesResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/${encodeURIComponent(number)}/notes`,
      { headers }
    ).pipe(timeout(20000));
  }

  public addNote(number: string, comment: string): Observable<EzeeAddOrderNoteResponse> {
    const token = getString('token', '');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });
    // Keep disabled for now: Ezee was already preserving the original line breaks.
    // const normalizedComment = String(comment || '').replace(/\r\n|\r|\n/g, '\r\n');
    console.log('[EzeeOrders] Sending note to backend:\n' + comment);

    return this.httpClient.post<EzeeAddOrderNoteResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/${encodeURIComponent(number)}/notes`,
      { comment },
      { headers }
    ).pipe(timeout(20000));
  }

  public finalizeOrder(
    number: string,
    selectedReason: EzeeFinalizeReason
  ): Observable<EzeeFinalizeOrderResponse> {
    const token = getString('token', '');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });

    return this.httpClient.post<EzeeFinalizeOrderResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/finalize/${encodeURIComponent(number)}`,
      {
        reason: selectedReason.reason,
        reasonId: selectedReason.reasonId,
      },
      { headers }
    ).pipe(timeout(20000));
  }

  public setEnroute(number: string): Observable<EzeeOrderStatusResponse> {
    const token = getString('token', '');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
    });

    return this.httpClient.post<EzeeOrderStatusResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/enroute/${encodeURIComponent(number)}`,
      {},
      { headers }
    ).pipe(timeout(20000));
  }

  public setInProgress(number: string): Observable<EzeeOrderStatusResponse> {
    const token = getString('token', '');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
    });

    return this.httpClient.post<EzeeOrderStatusResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/in-progress/${encodeURIComponent(number)}`,
      {},
      { headers }
    ).pipe(timeout(20000));
  }

  public preProvisionOrder(number: string): Observable<EzeePreProvisionOrderResponse> {
    const token = getString('token', '');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
    });

    return this.httpClient.post<EzeePreProvisionOrderResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/pre-provision/${encodeURIComponent(number)}`,
      {},
      { headers }
    ).pipe(timeout(20000));
  }

  public loadToday(onFinished?: (success: boolean) => void): void {
    if (this.loadingSubject.value) {
      console.log('[EzeeOrdersService] GET /ezee-fiber/orders skipped: request already in progress');
      onFinished?.(false);
      return;
    }

    const token = getString('token', '');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`,
    });

    this.loadingSubject.next(true);
    this.errorSubject.next('');
    console.log('[EzeeOrdersService] GET /ezee-fiber/orders request started');
    let succeeded = false;

    this.httpClient.get<EzeeOrdersResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders`,
      { headers }
    ).pipe(
      timeout(20000),
      finalize(() => {
        this.loadingSubject.next(false);
        onFinished?.(succeeded);
      })
    ).subscribe({
      next: (response) => {
        console.log(
          `[EzeeOrdersService] GET /ezee-fiber/orders response:\n${JSON.stringify(response, null, 2)}`
        );
        if (response?.error) {
          this.ordersSubject.next([]);
          this.summarySubject.next(this.emptySummary());
          this.errorSubject.next(response?.message || 'Unable to load today\'s orders.');
          return;
        }
        const summary = this.normalizeResponse(response);
        succeeded = true;
        this.summarySubject.next(summary);
        this.ordersSubject.next([
          ...summary.pending.orders.map((order) => ({ ...order, workflowStatus: 'Pending' as const })),
          ...summary.completed.orders.map((order) => ({ ...order, workflowStatus: 'Completed' as const })),
        ]);
      },
      error: (error) => {
        console.log(
          `[EzeeOrdersService] GET /ezee-fiber/orders error:\n${JSON.stringify(error, null, 2)}`
        );
        this.ordersSubject.next([]);
        this.summarySubject.next(this.emptySummary());
        this.errorSubject.next(
          String(error?.error?.message || error?.message || 'Unable to load today\'s orders.')
        );
      },
    });
  }

  public loadByDate(
    startDate: string,
    endDate: string,
    onFinished?: (success: boolean) => void
  ): void {
    const requestId = ++this.historyRequestId;
    const token = getString('token', '');
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    const params = { startDate, endDate };
    this.historyLoadingSubject.next(true);
    this.historyErrorSubject.next('');
    let succeeded = false;

    this.httpClient.get<EzeeOrdersByDateResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/orders/by-date`,
      { headers, params }
    ).pipe(
      timeout(20000),
      finalize(() => {
        if (requestId === this.historyRequestId) {
          this.historyLoadingSubject.next(false);
        }
        onFinished?.(succeeded);
      })
    ).subscribe({
      next: (response) => {
        if (requestId !== this.historyRequestId) {
          return;
        }
        if (response?.error) {
          this.historyOrdersSubject.next([]);
          this.historyErrorSubject.next(response?.message || 'Unable to load orders.');
          return;
        }

        const orders = Array.isArray(response?.data?.orders) ? response.data.orders : [];
        this.historyOrdersSubject.next(orders.map((order) => this.normalizeHistoryOrder(order)));
        succeeded = true;
      },
      error: (error) => {
        if (requestId !== this.historyRequestId) {
          return;
        }
        this.historyOrdersSubject.next([]);
        this.historyErrorSubject.next(
          String(error?.error?.message || error?.message || 'Unable to load orders.')
        );
      },
    });
  }

  private normalizeHistoryOrder(order: any): EzeeOrderListItem {
    const isCompleted = String(order?.state || order?.status || '').toLowerCase() === 'completed' ||
      String(order?.status || '').toLowerCase() === 'complete';

    return {
      ...order,
      number: String(order?.number || ''),
      date: String(order?.date || ''),
      status: String(order?.status || ''),
      timeFrom: order?.timeFrom || null,
      timeTo: order?.timeTo || null,
      workType: String(order?.workType || ''),
      initialReason: order?.initialReason || null,
      workUnits: order?.workUnits ?? 0,
      callFirst: order?.callFirst ?? null,
      address: String(order?.address || ''),
      detailPath: String(order?.detailPath || ''),
      customer: order?.customer || {
        subscriberNumber: '',
        status: '',
        fullName: '',
        firstName: '',
        lastName: '',
        phones: [],
        emails: [],
        contactMethods: [],
      },
      workflowStatus: isCompleted ? 'Completed' : 'Pending',
    };
  }

  private normalizeResponse(response: EzeeOrdersResponse): EzeeOrdersDay {
    const data = response?.data;
    const pendingOrders = Array.isArray(data?.pending?.orders) ? data.pending.orders : [];
    const completedOrders = Array.isArray(data?.completed?.orders) ? data.completed.orders : [];

    return {
      date: String(data?.date || ''),
      pending: this.normalizeGroup(data?.pending, pendingOrders),
      completed: this.normalizeGroup(data?.completed, completedOrders),
    };
  }

  private normalizeGroup(group: EzeeOrderGroup | undefined, orders: EzeeOrderGroup['orders']): EzeeOrderGroup {
    return {
      count: Number.isFinite(Number(group?.count)) ? Number(group?.count) : orders.length,
      orders,
    };
  }

  private emptySummary(): EzeeOrdersDay {
    return {
      date: '',
      pending: { count: 0, orders: [] },
      completed: { count: 0, orders: [] },
    };
  }
}
