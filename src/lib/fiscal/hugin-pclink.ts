// Hugin PC Link over the TSM Gateway, as published at https://api-docs.pclink.hugin.com.tr.
// The gateway relays each request to the register over its own connection; nothing is installed in the shop.
import { AppError } from '@/lib/errors/app-error';
import type {
  CardPayment,
  DeviceState,
  FinalizeResult,
  FiscalDeviceProvider,
  FiscalSaleRequest,
  MoneyResult,
  StartResult,
  ZTotals,
} from './types';

export interface HuginConfig {
  gatewayUrl: string;
  /** The software vendor's tax number. */
  softwareId: string;
  hardwareId: string;
  /** One key per vendor, issued by Hugin support. */
  tsmToken: string;
  /** The gateway itself gives a device 120 s. */
  timeoutMs?: number;
}

/** Codes the gateway answers with before anything reaches the register. */
const NEVER_REACHED_DEVICE = new Set([
  'MISSING_HEADERS',
  'MISSING_TOKEN',
  'TOKEN_REQUIRED',
  'INVALID_TSM_TOKEN',
  'TSM_TOKEN_EXPIRED',
  'INVALID_ACCESS_TOKEN',
  'HARDWARE_MISMATCH',
  'SERIAL_NO_MISMATCH',
  'SOFTWARE_ID_MISMATCH',
  'DEVICE_ACCESS_DENIED',
  'RATE_LIMITED',
  'DEVICE_OFFLINE',
  'RELAY_SEND_FAILED',
]);

interface Reply {
  status: number;
  body: any;
}

type Outcome = { reply: Reply } | { failure: string; reachedDevice: boolean };

function errorText(reply: Reply): string {
  const error = reply.body?.error;
  return [error?.title, error?.description, error?.code].filter(Boolean).join(' — ') || `HTTP ${reply.status}`;
}

/** A 4xx is a refusal, except 408: the register may have done the work and only answered late. */
const refused = (status: number) => status >= 400 && status < 500 && status !== 408;

/** The documentation shows some fields at the top level and in its schema under `data`. */
function payload(body: any): any {
  return body?.data ?? body ?? {};
}

/** Reports print "1.250,00", other answers "1250.00". */
export function parseAmount(value: unknown): number {
  const text = String(value ?? '0').trim();
  const parsed = Number(text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text);
  if (!Number.isFinite(parsed)) throw new AppError(`Yazar kasadan okunamayan tutar: "${text}"`);
  return parsed;
}

const money = (amount: number) => amount.toFixed(2);

function cardPaymentOf(eft: any): CardPayment | undefined {
  if (eft?.transactionId === undefined && !eft?.bankReferenceNo) return undefined;
  return {
    transactionId: eft.transactionId,
    authorizationCode: eft.authorizationCode,
    bankId: eft.bankId,
    bankReferenceNo: eft.bankReferenceNo,
  };
}

export function saleBody(sale: FiscalSaleRequest) {
  const netBeforeCartDiscount = sale.total + sale.cartDiscount;
  return {
    ...(sale.invoice
      ? {
          saleType: 'E_ARCHIVE',
          customer: { taxName: sale.invoice.name, taxId: sale.invoice.taxNumber, taxOffice: sale.invoice.taxOffice ?? '' },
          ...(sale.invoice.number ? { invoiceId: sale.invoice.number } : {}),
        }
      : {}),
    items: sale.lines.map((line) => ({
      name: line.name,
      quantity: String(line.quantity),
      unitPrice: money(line.unitPrice),
      amount: money(line.grossAmount),
      vatRate: line.vatRate,
      ...(line.discount > 0 ? { discount: { amount: money(line.discount) } } : {}),
    })),
    payments: sale.payments.map((p) =>
      p.type === 'CARD'
        ? { type: 'EFT_POS', amount: money(p.amount), detailedResponse: true }
        : { type: 'CASH', amount: money(p.amount) }
    ),
    ...(sale.cartDiscount > 0
      ? {
          totals: {
            documentTotal: money(netBeforeCartDiscount),
            discounts: [{ amount: money(sale.cartDiscount) }],
            netTotal: money(sale.total),
          },
        }
      : {}),
  };
}

export class HuginPcLinkProvider implements FiscalDeviceProvider {
  private tokens = new Map<string, { token: string; expiresAt: number }>();

  constructor(private config: HuginConfig) {}

  private headers(serialNo: string): Record<string, string> {
    return {
      'X-SoftwareId': this.config.softwareId,
      'X-HardwareId': this.config.hardwareId,
      'X-SerialNo': serialNo,
    };
  }

  private async fetchJson(path: string, init: RequestInit): Promise<Reply> {
    const response = await fetch(new URL(path, this.config.gatewayUrl), {
      ...init,
      signal: AbortSignal.timeout(this.config.timeoutMs ?? 130_000),
    });
    const text = await response.text();
    let body: any = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      // A proxy error page; the status alone decides.
    }
    return { status: response.status, body };
  }

  private async token(serialNo: string): Promise<{ token: string } | { failure: string }> {
    const cached = this.tokens.get(serialNo);
    if (cached && cached.expiresAt > Date.now()) return { token: cached.token };
    try {
      const reply = await this.fetchJson('/v1/tsm/token', {
        method: 'POST',
        headers: { ...this.headers(serialNo), 'Content-Type': 'application/json' },
        body: JSON.stringify({ tsmToken: this.config.tsmToken }),
      });
      const data = payload(reply.body);
      if (reply.status !== 200 || !data.accessToken) return { failure: errorText(reply) };
      // Renewed a minute early so a request never leaves with a token about to lapse.
      this.tokens.set(serialNo, {
        token: data.accessToken,
        expiresAt: Date.now() + (Number(data.expiresIn ?? 60) - 60) * 1000,
      });
      return { token: data.accessToken };
    } catch (error) {
      return { failure: (error as Error).message };
    }
  }

  private async call(serialNo: string, method: string, path: string, body?: unknown, retried = false): Promise<Outcome> {
    const auth = await this.token(serialNo);
    if ('failure' in auth) return { failure: auth.failure, reachedDevice: false };

    let reply: Reply;
    try {
      reply = await this.fetchJson(path, {
        method,
        headers: {
          ...this.headers(serialNo),
          Authorization: `Bearer ${auth.token}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (error) {
      return { failure: `Yazar kasadan yanıt alınamadı (${(error as Error).message})`, reachedDevice: true };
    }

    const code = reply.body?.error?.code;
    if (reply.status === 401 && code === 'INVALID_ACCESS_TOKEN' && !retried) {
      this.tokens.delete(serialNo);
      return this.call(serialNo, method, path, body, true);
    }
    if (code && NEVER_REACHED_DEVICE.has(code)) return { failure: errorText(reply), reachedDevice: false };
    return { reply };
  }

  async status(serialNo: string): Promise<DeviceState> {
    const outcome = await this.call(serialNo, 'GET', '/v1/status');
    if ('failure' in outcome) throw new AppError(`Yazar kasaya ulaşılamadı: ${outcome.failure}`, 502);
    if (outcome.reply.status !== 200) throw new AppError(`Yazar kasaya ulaşılamadı: ${errorText(outcome.reply)}`, 502);
    const data = payload(outcome.reply.body);
    if (!data.state) throw new AppError('Yazar kasanın durum yanıtı okunamadı.', 502);
    const last: any[] = data.lastDocuments ?? [];
    return {
      activeDocumentId: data.state === 'DOC' ? data.activeDocument?.documentId ?? null : null,
      documentOutcome(documentId) {
        const status = last.find((d) => d.documentId === documentId)?.documentStatus;
        // The documentation writes a finished document both ways.
        if (status === 'COMPLETED' || status === 'SUCCESS') return 'completed';
        return status === 'CANCELLED' ? 'cancelled' : null;
      },
    };
  }

  async findReceipt(serialNo: string, documentId: string) {
    const outcome = await this.call(serialNo, 'GET', '/v1/reports/X');
    if ('failure' in outcome) throw new AppError(`Yazar kasadan X raporu okunamadı: ${outcome.failure}`, 502);
    const data = payload(outcome.reply.body);
    if (outcome.reply.status !== 200) throw new AppError(`Yazar kasadan X raporu okunamadı: ${errorText(outcome.reply)}`, 502);
    // A collection for an e-Arşiv invoice is listed apart from the receipts.
    const sale = [...(data.netSales ?? []), ...(data.eArchive ?? [])].find((s: any) => s.documentId === documentId);
    const zNo = Number(String(data.reportHeader?.receiptNo ?? '').split('_')[0]);
    if (!sale || !zNo) return null;
    const pad = (n: number) => String(n).padStart(4, '0');
    return { receiptNo: `${pad(zNo)}_${pad(Number(sale.receiptId))}`, total: parseAmount(sale.total) };
  }

  async startDocument(serialNo: string): Promise<StartResult> {
    const outcome = await this.call(serialNo, 'POST', '/v1/documents', { docCategory: 'SALE' });
    if ('failure' in outcome) return { ok: false, message: outcome.failure };
    const documentId = outcome.reply.body?.documentId ?? outcome.reply.body?.data?.documentId;
    if (outcome.reply.status !== 200 || !documentId) return { ok: false, message: errorText(outcome.reply) };
    return { ok: true, documentId };
  }

  async finalize(serialNo: string, documentId: string, sale: FiscalSaleRequest): Promise<FinalizeResult> {
    const outcome = await this.call(serialNo, 'PUT', `/v1/documents/${encodeURIComponent(documentId)}`, saleBody(sale));
    if ('failure' in outcome) {
      return { kind: outcome.reachedDevice ? 'unknown' : 'rejected', message: outcome.failure };
    }
    const { reply } = outcome;
    if (reply.status === 206) {
      // The body is the partial payment's answer: the only chance to learn how to void or refund it.
      const data = payload(reply.body);
      return { kind: 'paidNotPrinted', message: errorText(reply), cardPayment: cardPaymentOf(data.eftPayment ?? data) };
    }
    if (reply.status === 200) {
      const data = payload(reply.body);
      if (!data.receiptNo) return { kind: 'unknown', message: 'Yazar kasa fiş numarası döndürmedi.' };
      return {
        kind: 'printed',
        receiptNo: String(data.receiptNo),
        total: parseAmount(data.totals?.netTotal ?? data.totals?.documentTotal ?? sale.total),
        vatTotal: data.totals?.vatTotal != null ? parseAmount(data.totals.vatTotal) : null,
        cardPayment: cardPaymentOf(data.eftPayment),
      };
    }
    // 4xx is a refusal; a server error may follow a printed receipt.
    return { kind: refused(reply.status) ? 'rejected' : 'unknown', message: errorText(reply) };
  }

  private async moneyCall(serialNo: string, path: string, body?: unknown): Promise<MoneyResult> {
    const outcome = await this.call(serialNo, 'POST', path, body);
    if ('failure' in outcome) {
      return { kind: outcome.reachedDevice ? 'unknown' : 'rejected', message: outcome.failure };
    }
    const { status } = outcome.reply;
    // 206: a refund the device turned into a same-day void.
    if (status === 200 || status === 206) return { kind: 'done', voidedAll: status === 206 };
    return { kind: refused(status) ? 'rejected' : 'unknown', message: errorText(outcome.reply) };
  }

  cancelDocument(serialNo: string, documentId: string) {
    return this.moneyCall(serialNo, `/v1/documents/${encodeURIComponent(documentId)}/cancel`);
  }

  voidCardPayment(serialNo: string, transactionId: number) {
    return this.moneyCall(serialNo, `/v1/pos/transactions/${transactionId}/void`);
  }

  refundCard(serialNo: string, amount: number, bankId: number, bankReferenceNo: string) {
    return this.moneyCall(serialNo, '/v1/pos/refunds', { amount: money(amount), bankId, bankReferenceNo });
  }

  async takeZReport(serialNo: string): Promise<ZTotals> {
    const outcome = await this.call(serialNo, 'POST', '/v1/reports/Z/print');
    if ('failure' in outcome) throw new AppError(`Z raporu alınamadı: ${outcome.failure}`, 502);
    const data = payload(outcome.reply.body);
    const receiptNo = data.reportHeader?.receiptNo;
    if (outcome.reply.status !== 200 || !receiptNo) {
      throw new AppError(
        `Z raporu okunamadı: ${errorText(outcome.reply)}. Cihazdan Z çıktısı geldiyse toplamlarını elle girin.`,
        502
      );
    }
    return {
      zNo: Number(String(receiptNo).split('_')[0]),
      receiptCount: Number(data.netSales?.count ?? 0),
      total: parseAmount(data.netSales?.total),
      invoiceCount: Number(data.eArchive?.count ?? 0),
      invoiceTotal: parseAmount(data.eArchive?.total),
      cash: parseAmount(data.cash?.total),
      card: parseAmount(data.eftPos?.total),
    };
  }
}
