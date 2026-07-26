export type LedgerErrorCode =
  | 'INSUFFICIENT_STOCK'
  | 'INVALID_SOURCE_LOCATION'
  | 'INVALID_TARGET_LOCATION'
  | 'CROSS_TENANT_REFERENCE'
  | 'DUPLICATE_IDEMPOTENCY_KEY'
  | 'IDEMPOTENCY_PAYLOAD_MISMATCH'
  | 'MOVEMENT_ALREADY_REVERSED'
  | 'MOVEMENT_NOT_REVERSIBLE'
  | 'DRAFT_ALREADY_FINALIZED'
  | 'COUNT_ALREADY_APPROVED'
  | 'NEGATIVE_STOCK_NOT_ALLOWED'
  | 'CONCURRENT_STOCK_UPDATE'
  | 'DEADLOCK_RETRY_EXHAUSTED';

export class LedgerError extends Error {
  code: LedgerErrorCode;
  statusCode: number;
  details?: any;

  constructor(code: LedgerErrorCode, message: string, statusCode = 400, details?: any) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    this.name = 'LedgerError';
  }
}
