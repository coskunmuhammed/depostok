import { MOVEMENT_LABELS } from '@/lib/movement-labels';

// A movement that a sale, return, goods receipt or count booked is undone on that document, not here:
// reversing only the stock would leave the document saying it still happened.
const DOCUMENT_TYPES = ['MAL_KABUL', 'SATIS', 'SATIS_IADE', 'TEDARIKCI_IADE', 'SAYIM_DUZELTME'];

export interface ReversalCandidate {
  type: string;
  isReversal: boolean;
  saleId: string | null;
  salesReturnId: string | null;
  purchaseOrderId: string | null;
}

/**
 * Why this movement may not be reversed, or null when it may. The stock screen's Geri Al button and the
 * reverse endpoint both follow this, so the screen and the server agree on which movements may be reversed.
 * Whether it was already reversed is checked apart from this, under a lock on the movement.
 */
export function reversalRefusal(movement: ReversalCandidate): string | null {
  if (movement.isReversal) {
    return 'Geri alma hareketi geri alınamaz.';
  }
  if (movement.saleId || movement.salesReturnId || movement.purchaseOrderId || DOCUMENT_TYPES.includes(movement.type)) {
    return `${MOVEMENT_LABELS[movement.type] ?? movement.type} hareketi stok ekranından geri alınmaz; kendi belgesinden düzeltilir.`;
  }
  return null;
}
