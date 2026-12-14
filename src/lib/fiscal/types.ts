/** Amounts are in kuruş-exact TRY numbers; providers format them for their protocol. */
export interface FiscalLine {
  name: string;
  quantity: number;
  unitPrice: number;
  /** quantity x unitPrice, before the line discount. */
  grossAmount: number;
  discount: number;
  vatRate: number;
}

export type FiscalPaymentType = 'CASH' | 'CARD' | 'GIFT_CARD' | 'LOYALTY_POINTS';

export interface FiscalSaleRequest {
  lines: FiscalLine[];
  cartDiscount: number;
  total: number;
  payments: Array<{ type: FiscalPaymentType; amount: number }>;
  /** Set when this is the collection for an e-Arşiv invoice; the register then prints no receipt of its own sale. */
  invoice?: { number: string | null; name: string; taxNumber: string; taxOffice?: string };
}

export interface CardPayment {
  transactionId?: number;
  authorizationCode?: string;
  bankId?: number;
  bankReferenceNo?: string;
}

export type FinalizeResult =
  | { kind: 'printed'; receiptNo: string; total: number; vatTotal: number | null; cardPayment?: CardPayment }
  /** The card was charged but the receipt did not come out (paper, battery). The same document is finished later. */
  | { kind: 'paidNotPrinted'; message: string; cardPayment?: CardPayment }
  /** The device certainly printed nothing. */
  | { kind: 'rejected'; message: string }
  /** No trustworthy answer: the receipt may or may not exist. */
  | { kind: 'unknown'; message: string };

export type StartResult = { ok: true; documentId: string } | { ok: false; message: string };

export type MoneyResult =
  /** `voidedAll`: the register turned a refund into a void of the whole payment. */
  | { kind: 'done'; voidedAll?: boolean }
  | { kind: 'rejected'; message: string } | { kind: 'unknown'; message: string };

export interface DeviceState {
  activeDocumentId: string | null;
  /** The device keeps only its last few documents; null means this one is not among them. */
  documentOutcome(documentId: string): 'completed' | 'cancelled' | null;
}

export interface ZTotals {
  zNo: number;
  receiptCount: number;
  total: number;
  /** Collections for e-Arşiv invoices, which the report counts apart from receipts; absent when typed from paper. */
  invoiceCount?: number;
  invoiceTotal?: number;
  cash: number;
  card: number;
}

export interface FiscalDeviceProvider {
  status(serialNo: string): Promise<DeviceState>;
  /** The number of a printed sale still in the open day, or null; lastDocuments does not carry it. */
  findReceipt(serialNo: string, documentId: string): Promise<{ receiptNo: string; total: number } | null>;
  startDocument(serialNo: string): Promise<StartResult>;
  finalize(serialNo: string, documentId: string, sale: FiscalSaleRequest): Promise<FinalizeResult>;
  cancelDocument(serialNo: string, documentId: string): Promise<MoneyResult>;
  voidCardPayment(serialNo: string, transactionId: number): Promise<MoneyResult>;
  refundCard(serialNo: string, amount: number, bankId: number, bankReferenceNo: string): Promise<MoneyResult>;
  /** Prints the Z report, which closes the device's fiscal day, and returns its totals. */
  takeZReport(serialNo: string): Promise<ZTotals>;
}
