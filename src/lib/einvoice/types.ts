// What the sale flow needs from an e-Arşiv integrator. Changing integrator means one new implementation of
// EInvoiceProvider; invoices already issued stay with the integrator named on their record.

export interface InvoiceCustomer {
  /** VKN (10 digits) or TCKN (11 digits). */
  taxNumber: string;
  name: string;
  taxOffice?: string;
  address: string;
  district: string;
  city: string;
  email?: string;
}

export interface InvoiceLine {
  name: string;
  quantity: number;
  /** KDV included, as sold. */
  unitPrice: number;
  /** KDV included: what was actually charged for the line after every discount. */
  paid: number;
  vatRate: number;
}

export interface InvoiceRequest {
  seller: { taxNumber: string; name: string; taxOffice?: string; address?: string };
  customer: InvoiceCustomer;
  lines: InvoiceLine[];
  issuedAt: Date;
}

export type IssueResult =
  | { kind: 'issued'; number: string }
  | { kind: 'rejected'; message: string }
  /** No usable answer: it may or may not exist. Safe to issue again under the same id. */
  | { kind: 'unknown'; message: string };

export interface EInvoiceProvider {
  readonly name: string;
  /** `id` is the invoice's ETTN, chosen by us, so the same invoice can never be created twice. */
  issue(id: string, invoice: InvoiceRequest): Promise<IssueResult>;
  /** Throws when the integrator cannot be asked. */
  find(id: string): Promise<{ number: string | null; cancelled: boolean } | null>;
  cancel(id: string): Promise<{ kind: 'done' } | { kind: 'failed'; message: string }>;
  pdf(id: string): Promise<Buffer>;
  /** Whether the buyer is registered for e-Fatura, who must get that instead of an e-Arşiv. Throws when unknown. */
  isEInvoiceUser(taxNumber: string): Promise<boolean>;
}
