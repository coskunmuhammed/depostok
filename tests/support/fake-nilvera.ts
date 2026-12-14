// Stand-in for Nilvera's e-Arşiv API, following https://apitest.nilvera.com/earchive/swagger/v1/swagger.json.
import http from 'node:http';
import type { AddressInfo } from 'node:net';

export type Fault =
  | 'drop' // the request dies and nothing happens
  | 'create-then-drop'; // the invoice is created and the answer is lost

export class FakeNilvera {
  invoices = new Map<string, { number: string; model: any; cancelled: boolean }>();
  /** Every authorised request, as "METHOD /path". */
  calls: string[] = [];
  /** Applies to every request until cleared. */
  fault: Fault | null = null;
  /** The invoice is accepted but not numbered yet, which the schema allows. */
  unnumbered = false;
  /** Tax numbers registered for e-Fatura. */
  eInvoiceUsers = new Set<string>();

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

  private async handle(req: http.IncomingMessage, res: http.ServerResponse) {
    let text = '';
    for await (const chunk of req) text += chunk;
    const send = (status: number, json: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(json));
    };
    const fail = (status: number, code: number, description: string) =>
      send(status, { Message: description, Errors: [{ Code: code, Description: description }] });
    if (req.headers.authorization !== 'Bearer test-nilvera-key') return fail(401, 401, 'Yetkisiz');
    this.calls.push(`${req.method} ${req.url}`);
    if (this.fault === 'drop') return req.socket.destroy();

    const taxpayer = /^\/general\/GlobalCompany\/Check\/TaxNumber\/(\d+)\?globalUserType=Invoice$/.exec(req.url!);
    if (taxpayer) return send(200, this.eInvoiceUsers.has(taxpayer[1]) ? [{ TaxNumber: taxpayer[1] }] : []);
    if (req.method === 'POST' && req.url === '/Send/Model') {
      const model = JSON.parse(text).ArchiveInvoice;
      const id = model.InvoiceInfo.UUID;
      if (this.invoices.has(id)) return fail(409, 1001, 'ETTN Numarası Sistemde Kayıtlıdır.');
      const number = `${model.InvoiceInfo.InvoiceSerieOrNumber}2026${String(this.invoices.size + 1).padStart(9, '0')}`;
      this.invoices.set(id, { number, model, cancelled: false });
      if (this.fault === 'create-then-drop') return req.socket.destroy();
      return send(200, { UUID: id, InvoiceNumber: this.unnumbered ? null : number });
    }
    const match = /^\/Invoices\/([^/]+)\/(Status|Details|Cancel|pdf)$/.exec(req.url!);
    const invoice = match && this.invoices.get(match[1]);
    if (!match || !invoice) return fail(404, 404, 'Bulunamadı');
    if (match[2] === 'Status') return send(200, { StatusCode: 'succeed', CancelStatus: invoice.cancelled });
    if (match[2] === 'Details') return send(200, { InvoiceNumber: this.unnumbered ? null : invoice.number });
    if (match[2] === 'Cancel') {
      invoice.cancelled = true;
      return send(200, []);
    }
    return send(200, Buffer.from('%PDF-1.4 test').toString('base64'));
  }
}
