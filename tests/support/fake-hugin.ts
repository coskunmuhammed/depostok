// Stand-in for Hugin's TSM Gateway and the register behind it, following https://api-docs.pclink.hugin.com.tr.
// It keeps its own receipts, so a test can ask what was really printed whatever the app believes.
import http from 'node:http';
import type { AddressInfo } from 'node:net';

export type Fault =
  | 'decline' // the register refuses the payment, the document stays open
  | 'print-then-drop' // the receipt comes out and the answer is lost
  | 'drop' // the request dies and nothing happens
  | 'paid-not-printed'
  | 'offline';

export interface Printed {
  receiptNo: string;
  total: number;
  cash: number;
  card: number;
  body: any;
}

export class FakeHugin {
  zNo = 23;
  receipts: Printed[] = [];
  voids: number[] = [];
  refunds: Array<{ amount: string; bankId: number; bankReferenceNo: string }> = [];
  /** Every request past the token, as "METHOD /path". */
  calls: string[] = [];
  /** Applies once, to the next request whose "METHOD /path" starts with the key. */
  faults = new Map<string, Fault>();

  private active: string | null = null;
  private documents: Array<{ documentId: string; documentStatus: string; amount: string }> = [];
  private sequence = 0;
  private server = http.createServer((req, res) => this.handle(req, res));
  url = '';

  async start() {
    await new Promise<void>((done) => this.server.listen(0, '127.0.0.1', done));
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  stop() {
    this.server.closeAllConnections();
    return new Promise((done) => this.server.close(done));
  }

  /** A receipt rung up on the register itself, which the app never hears of. */
  ringUpOnDevice(total: number) {
    this.print({ items: [], payments: [{ type: 'CASH', amount: total.toFixed(2) }] }, total);
  }

  private print(body: any, total: number) {
    const sum = (type: string) =>
      body.payments.filter((p: any) => p.type === type).reduce((s: number, p: any) => s + Number(p.amount), 0);
    const receipt = {
      receiptNo: `${String(this.zNo).padStart(4, '0')}_${String(this.receipts.length + 1).padStart(4, '0')}`,
      total,
      cash: sum('CASH'),
      card: sum('EFT_POS'),
      body,
    };
    this.receipts.push(receipt);
    return receipt;
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse) {
    let text = '';
    for await (const chunk of req) text += chunk;
    const body = text ? JSON.parse(text) : {};
    const send = (status: number, json: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(json));
    };
    const fail = (status: number, code: string) => send(status, { error: { code, title: code } });

    for (const header of ['x-softwareid', 'x-hardwareid', 'x-serialno']) {
      if (!req.headers[header]) return fail(400, 'MISSING_HEADERS');
    }
    if (req.url === '/v1/tsm/token') {
      if (body.tsmToken !== 'test-tsm-token') return fail(401, 'INVALID_TSM_TOKEN');
      return send(200, { data: { accessToken: 'access', expiresIn: 3600 } });
    }
    if (req.headers.authorization !== 'Bearer access') return fail(401, 'INVALID_ACCESS_TOKEN');

    const call = `${req.method} ${req.url}`;
    this.calls.push(call);
    const key = [...this.faults.keys()].find((k) => call.startsWith(k));
    const fault = key ? this.faults.get(key) : undefined;
    if (key) this.faults.delete(key);
    if (fault === 'offline') return fail(503, 'DEVICE_OFFLINE');
    if (fault === 'drop') return req.socket.destroy();

    if (call === 'GET /v1/status') {
      return send(200, {
        data: {
          state: this.active ? 'DOC' : 'IDLE',
          activeDocument: this.active ? { documentId: this.active } : null,
          lastDocuments: this.documents.slice(-3),
        },
      });
    }
    if (call === 'POST /v1/documents') {
      if (this.active) return fail(409, 'DOCUMENT_ALREADY_OPEN');
      this.active = `doc-${++this.sequence}`;
      return send(200, { data: { documentId: this.active } });
    }

    const document = /^\/v1\/documents\/([^/]+)(\/cancel)?$/.exec(req.url!);
    if (document) {
      if (document[1] !== this.active) return fail(409, 'DOCUMENT_NOT_ACTIVE');
      if (document[2]) {
        this.documents.push({ documentId: this.active, documentStatus: 'CANCELLED', amount: '0.00' });
        this.active = null;
        return send(200, { data: {} });
      }
      if (fault === 'decline') return fail(400, 'PAYMENT_DECLINED');
      if (fault === 'paid-not-printed') return send(206, { error: { code: 'PAPER_OUT', title: 'Kağıt bitti' } });

      const lines = body.items.reduce((s: number, i: any) => s + Number(i.amount) - Number(i.discount?.amount ?? 0), 0);
      const total = Number(body.totals?.netTotal ?? lines.toFixed(2));
      // KDV is inside the price; a cart discount lowers each rate's share alike.
      const vat = body.items.reduce((s: number, i: any) => {
        const gross = Number(i.amount) - Number(i.discount?.amount ?? 0);
        return s + (gross - gross / (1 + i.vatRate / 100)) * (total / lines);
      }, 0);
      const receipt = this.print(body, total);
      this.documents.push({ documentId: this.active, documentStatus: 'COMPLETED', amount: total.toFixed(2) });
      this.active = null;
      if (fault === 'print-then-drop') return req.socket.destroy();

      const card = body.payments.find((p: any) => p.type === 'EFT_POS');
      return send(200, {
        data: {
          receiptNo: receipt.receiptNo,
          totals: { documentTotal: total.toFixed(2), vatTotal: vat.toFixed(2) },
          ...(card
            ? { eftPayment: { transactionId: 500 + this.receipts.length, authorizationCode: 'A1', bankId: 46, bankReferenceNo: `REF${this.receipts.length}` } }
            : {}),
        },
      });
    }

    const voided = /^\/v1\/pos\/transactions\/(\d+)\/void$/.exec(req.url!);
    if (voided) {
      this.voids.push(Number(voided[1]));
      return send(200, { data: {} });
    }
    if (call === 'POST /v1/pos/refunds') {
      this.refunds.push(body);
      return send(200, { data: {} });
    }
    if (call === 'POST /v1/reports/Z/print') {
      const today = this.receipts.filter((r) => Number(r.receiptNo.split('_')[0]) === this.zNo);
      // The register prints amounts the Turkish way.
      const tl = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const total = (pick: (r: Printed) => number) => tl(today.reduce((s, r) => s + pick(r), 0));
      const report = {
        reportHeader: { receiptNo: `${String(this.zNo).padStart(4, '0')}_9999` },
        netSales: { total: total((r) => r.total), count: today.length },
        cash: { total: total((r) => r.cash) },
        eftPos: { total: total((r) => r.card) },
      };
      this.zNo += 1;
      return send(200, { data: report });
    }
    return fail(404, 'NOT_FOUND');
  }
}
