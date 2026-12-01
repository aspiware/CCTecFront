import { Injectable } from '@angular/core';
import { getString } from '@nativescript/core/application-settings';
import { request } from '@nativescript/core/http';
import { ConfigService } from '../shared/services/config.service';

export interface BugReport {
  id: string;
  reference: string;
  status: string;
  description?: string;
  attachments?: Array<{ id: string; name?: string; filename?: string }>;
}

@Injectable({ providedIn: 'root' })
export class BugReportsService {
  constructor(private readonly config: ConfigService) {}

  private async send(route: string, method = 'GET', content?: string | ArrayBuffer, contentType?: string) {
    const response = await request({
      url: `${this.config.getUrlBase()}/bug-reports${route}`,
      method,
      content,
      timeout: 30000,
      headers: {
        Authorization: `Bearer ${getString('token', '')}`,
        ...(contentType ? { 'Content-Type': contentType } : {}),
      },
    });
    if (response.statusCode < 200 || response.statusCode >= 300) {
      let message: string | undefined;
      try { message = response.content?.toJSON()?.message; } catch {}
      throw new Error(message || `Request failed (${response.statusCode}).`);
    }
    return response.content;
  }

  async create(fields: Record<string, string>, photos: ArrayBuffer[]): Promise<BugReport> {
    if (!photos.length) {
      return (await this.send('', 'POST', JSON.stringify(fields), 'application/json')).toJSON().data;
    }
    const boundary = `CCTecBug${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const encoder = new TextEncoder();
    const chunks: Uint8Array[] = [];
    chunks.push(encoder.encode(`--${boundary}\r\nContent-Disposition: form-data; name="description"\r\n\r\n${fields.description}\r\n`));
    photos.forEach((photo, index) => {
      const bytes = new Uint8Array(photo);
      if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
        throw new Error(`Photo ${index + 1} could not be prepared as JPEG. Remove it and attach it again.`);
      }
      chunks.push(
        encoder.encode(`--${boundary}\r\nContent-Disposition: form-data; name="attachments"; filename="photo-${index + 1}.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`),
        bytes,
        encoder.encode('\r\n'),
      );
    });
    chunks.push(encoder.encode(`--${boundary}--\r\n`));
    const buffer = new ArrayBuffer(chunks.reduce((size, chunk) => size + chunk.length, 0));
    const body = new Uint8Array(buffer);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.length;
    }
    return (await this.send('', 'POST', buffer, `multipart/form-data; boundary=${boundary}`)).toJSON().data;
  }

  async list(page: number): Promise<BugReport[]> {
    const data = (await this.send(`?page=${page}&limit=25`)).toJSON().data;
    const reports = Array.isArray(data) ? data : data?.reports ?? data?.items;
    if (!Array.isArray(reports)) {
      throw new Error('Unable to read the reports list.');
    }
    return reports;
  }

  async detail(id: string): Promise<BugReport> {
    return (await this.send(`/${encodeURIComponent(id)}`)).toJSON().data;
  }

  async attachment(id: string, attachmentId: string) {
    const content = await this.send(`/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attachmentId)}`);
    return content.toImage();
  }
}
