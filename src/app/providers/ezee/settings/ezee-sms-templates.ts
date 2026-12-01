import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { getString } from '@nativescript/core/application-settings';
import { timeout } from 'rxjs';
import { ConfigService } from '../../../shared/services/config.service';

export type EzeeSmsType = 'availability' | 'google-review';
export const GOOGLE_REVIEW_URL = 'https://search.google.com/local/writereview?placeid=ChIJfWXOqmLLQIYR_y_HQflTGCA';

const defaults = {
  availability: {
    english: 'Hi {customer}, this is your Ezee Fiber technician. I have your appointment scheduled for today at {time}. Would it be okay if I came earlier, possibly now?',
    spanish: 'Hola {customer}, soy tu técnico de Ezee Fiber. Tengo tu cita programada para hoy a las {time}. ¿Estaría bien si llego más temprano, posiblemente ahora?',
  },
  'google-review': {
    english: "Hi {customer}, thank you for choosing Ezee Fiber! If you have a moment, we'd appreciate your feedback in a Google review: {reviewLink}",
    spanish: 'Hola {customer}, ¡gracias por elegir Ezee Fiber! Si tiene un momento, agradeceríamos sus comentarios en una reseña de Google: {reviewLink}',
  },
};

type SmsTemplates = { english: string; spanish: string };
export type EzeeSmsSettings = Partial<Record<'availabilitySmsEn' | 'availabilitySmsEs' | 'googleReviewSmsEn' | 'googleReviewSmsEs', string | null>>;

export function readEzeeSms(type: EzeeSmsType, settings: EzeeSmsSettings = {}): SmsTemplates {
  const keys = smsKeys(type);
  return {
    english: settings[keys.english] ?? defaults[type].english,
    spanish: settings[keys.spanish] ?? defaults[type].spanish,
  };
}

function smsKeys(type: EzeeSmsType) {
  return type === 'availability'
    ? { english: 'availabilitySmsEn', spanish: 'availabilitySmsEs' } as const
    : { english: 'googleReviewSmsEn', spanish: 'googleReviewSmsEs' } as const;
}

@Injectable({ providedIn: 'root' })
export class EzeeSmsSettingsService {
  constructor(private http: HttpClient, private config: ConfigService) {}

  private get url(): string {
    return `${this.config.getUrlBase()}/ezee-fiber/settings`;
  }

  private headers(): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${getString('token', '')}` });
  }

  public load() {
    return this.http.get<{ data: EzeeSmsSettings }>(this.url, { headers: this.headers() }).pipe(timeout(20000));
  }

  public save(type: EzeeSmsType, templates: SmsTemplates) {
    const keys = smsKeys(type);
    return this.http.patch(this.url, {
      [keys.english]: templates.english,
      [keys.spanish]: templates.spanish,
    }, { headers: this.headers() }).pipe(timeout(20000));
  }
}

export function renderEzeeSms(type: EzeeSmsType, customer: string, time: string, settings: EzeeSmsSettings): SmsTemplates {
  const templates = readEzeeSms(type, settings);
  const values = { customer, time, reviewLink: GOOGLE_REVIEW_URL };
  const render = (template: string) =>
    template.replace(/\{(customer|time|reviewLink)\}/g, (_, key: keyof typeof values) => values[key]);
  return { english: render(templates.english), spanish: render(templates.spanish) };
}
