// Nilvera e-Arşiv API: https://developer.nilvera.com and https://apitest.nilvera.com/earchive/swagger/v1/swagger.json
import { AppError } from '@/lib/errors/app-error';
import type { EInvoiceProvider, InvoiceRequest, IssueResult } from './types';

export interface NilveraConfig {
  /** https://api.nilvera.com/earchive, or the apitest host while trying out. */
  apiUrl: string;
  apiKey: string;
  /** Three-letter invoice series defined in the Nilvera portal. */
  series: string;
  timeoutMs?: number;
}

const kurus = (n: number) => Math.round(n * 100);
const fromKurus = (k: number) => k / 100;

/** Prices are sold KDV included; the invoice wants them without, adding up to what was charged. */
export function invoiceModel(id: string, series: string, invoice: InvoiceRequest) {
  const lines = invoice.lines.map((line) => {
    const paid = kurus(line.paid);
    const net = Math.round(paid / (1 + line.vatRate / 100));
    const price = Math.round((line.unitPrice / (1 + line.vatRate / 100)) * 1e6) / 1e6;
    return { ...line, price, net, vat: paid - net, gross: kurus(price * line.quantity) };
  });
  const sum = (pick: (l: (typeof lines)[number]) => number) => fromKurus(lines.reduce((s, l) => s + pick(l), 0));
  const vatAt = (rate: number) => sum((l) => (l.vatRate === rate ? l.vat : 0));

  return {
    ArchiveInvoice: {
      InvoiceInfo: {
        UUID: id,
        InvoiceType: 'SATIS',
        InvoiceSerieOrNumber: series,
        IssueDate: invoice.issuedAt.toISOString(),
        CurrencyCode: 'TRY',
        SalesPlatform: 'NORMAL',
        SendType: invoice.customer.email ? 'ELEKTRONIK' : 'KAGIT',
        ISDespatch: false,
        LineExtensionAmount: sum((l) => l.gross),
        GeneralKDV1Total: vatAt(1),
        GeneralKDV8Total: vatAt(8),
        GeneralKDV10Total: vatAt(10),
        GeneralKDV18Total: vatAt(18),
        GeneralKDV20Total: vatAt(20),
        GeneralAllowanceTotal: sum((l) => l.gross - l.net),
        KdvTotal: sum((l) => l.vat),
        PayableAmount: sum((l) => l.net + l.vat),
      },
      CompanyInfo: {
        TaxNumber: invoice.seller.taxNumber,
        Name: invoice.seller.name,
        TaxOffice: invoice.seller.taxOffice,
        Address: invoice.seller.address,
        Country: 'TÜRKİYE',
      },
      CustomerInfo: {
        TaxNumber: invoice.customer.taxNumber,
        Name: invoice.customer.name,
        TaxOffice: invoice.customer.taxOffice,
        Address: invoice.customer.address,
        District: invoice.customer.district,
        City: invoice.customer.city,
        Country: 'TÜRKİYE',
        Mail: invoice.customer.email,
      },
      InvoiceLines: lines.map((l, index) => ({
        Index: String(index + 1),
        Name: l.name,
        Quantity: l.quantity,
        UnitType: 'C62',
        Price: l.price,
        AllowanceTotal: fromKurus(l.gross - l.net),
        KDVPercent: l.vatRate,
        KDVTotal: fromKurus(l.vat),
      })),
    },
  };
}

export class NilveraProvider implements EInvoiceProvider {
  readonly name = 'nilvera';

  constructor(private config: NilveraConfig) {}

  private async request(method: string, path: string, body?: unknown, base = this.config.apiUrl.replace(/\/$/, '')) {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(this.config.timeoutMs ?? 30_000),
    });
    const data = Buffer.from(await response.arrayBuffer());
    let json: any = null;
    try {
      json = JSON.parse(data.toString('utf8'));
    } catch {
      // A PDF, or a proxy's error page.
    }
    return { status: response.status, data, json };
  }

  private errorText(reply: { status: number; json: any }) {
    const errors = (reply.json?.Errors ?? []).map((e: any) => [e.Description, e.Detail].filter(Boolean).join(': '));
    return errors.join('; ') || reply.json?.Message || `HTTP ${reply.status}`;
  }

  async issue(id: string, invoice: InvoiceRequest): Promise<IssueResult> {
    let reply;
    try {
      reply = await this.request('POST', '/Send/Model', invoiceModel(id, this.config.series, invoice));
    } catch (error) {
      return { kind: 'unknown', message: (error as Error).message };
    }
    if (reply.status === 200 && reply.json?.InvoiceNumber) return { kind: 'issued', number: reply.json.InvoiceNumber };
    // 409: this ETTN is already there, from an attempt whose answer was lost.
    if (reply.status === 200 || reply.status === 409) {
      try {
        // The register is told the invoice's number, so without one nothing may be collected yet.
        const existing = await this.find(id);
        if (existing?.number) return { kind: 'issued', number: existing.number };
        if (existing || reply.status === 200) return { kind: 'unknown', message: 'fatura numarası henüz verilmedi' };
      } catch (error) {
        return { kind: 'unknown', message: (error as Error).message };
      }
    }
    const kind = reply.status >= 400 && reply.status < 500 ? 'rejected' : 'unknown';
    return { kind, message: this.errorText(reply) };
  }

  async find(id: string) {
    const status = await this.request('GET', `/Invoices/${id}/Status`);
    if (status.status === 404) return null;
    if (status.status !== 200) throw new AppError(`Entegratöre sorulamadı: ${this.errorText(status)}`, 502);
    const details = await this.request('GET', `/Invoices/${id}/Details`);
    return {
      number: details.status === 200 ? (details.json?.InvoiceNumber ?? null) : null,
      cancelled: status.json?.CancelStatus === true,
    };
  }

  async cancel(id: string) {
    try {
      const reply = await this.request('PUT', `/Invoices/${id}/Cancel`);
      if (reply.status === 200) return { kind: 'done' as const };
      return { kind: 'failed' as const, message: this.errorText(reply) };
    } catch (error) {
      return { kind: 'failed' as const, message: (error as Error).message };
    }
  }

  async isEInvoiceUser(taxNumber: string) {
    // The taxpayer list is served beside the e-Arşiv API, not under it.
    const root = this.config.apiUrl.replace(/\/$/, '').replace(/\/earchive$/, '');
    const path = `/general/GlobalCompany/Check/TaxNumber/${taxNumber}?globalUserType=Invoice`;
    const reply = await this.request('GET', path, undefined, root);
    if (reply.status === 404) return false;
    if (reply.status !== 200 || !Array.isArray(reply.json)) {
      throw new AppError(`e-Fatura kaydı sorgulanamadı: ${this.errorText(reply)}`, 502);
    }
    return reply.json.length > 0;
  }

  async pdf(id: string) {
    const reply = await this.request('GET', `/Invoices/${id}/pdf`);
    if (reply.status === 200) {
      // The documentation does not say how the file comes: as bytes, or base64 in a JSON string.
      const file = typeof reply.json === 'string' ? Buffer.from(reply.json, 'base64') : reply.data;
      if (file.subarray(0, 4).toString() === '%PDF') return file;
    }
    throw new AppError(`Fatura PDF'i alınamadı: ${this.errorText(reply)}`, 502);
  }
}
