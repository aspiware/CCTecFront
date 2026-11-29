import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { getString } from '@nativescript/core/application-settings';
import { Observable, timeout } from 'rxjs';
import { ConfigService } from '../../../shared/services/config.service';

export interface EzeePayRate {
  payItemId: number;
  code: string;
  payCode: string;
  name: string;
  category: string;
  selectionMode: string;
  unitType: string;
  amount: number;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface EzeePayRateResponse {
  statusCode: number;
  message: string;
  error: boolean;
  data: {
    date: string;
    rates: EzeePayRate[];
  };
}

export interface EzeePayRateUpdate {
  rates: Array<{
    payItemId: number;
    amount: number;
  }>;
}

@Injectable({ providedIn: 'root' })
export class EzeePayRateService {
  public constructor(
    private httpClient: HttpClient,
    private configService: ConfigService
  ) {}

  public getPayRates(): Observable<EzeePayRateResponse> {
    return this.httpClient.get<EzeePayRateResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/settings/pay-rates`,
      { headers: this.headers() }
    ).pipe(timeout(20000));
  }

  public updatePayRates(payload: EzeePayRateUpdate): Observable<EzeePayRateResponse> {
    return this.httpClient.patch<EzeePayRateResponse>(
      `${this.configService.getUrlBase()}/ezee-fiber/settings/pay-rates`,
      payload,
      { headers: this.headers(true) }
    ).pipe(timeout(20000));
  }

  private headers(includeContentType = false): HttpHeaders {
    const values: Record<string, string> = {
      Authorization: `Bearer ${getString('token', '')}`,
    };
    if (includeContentType) {
      values['Content-Type'] = 'application/json';
    }
    return new HttpHeaders(values);
  }
}
