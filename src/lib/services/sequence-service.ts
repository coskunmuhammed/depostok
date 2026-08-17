import { Prisma } from '@prisma/client';

export type DocumentType = 'PO' | 'GRN' | 'SRT' | 'INV' | 'RCV' | 'OUT' | 'TRF' | 'CNT' | 'ADJ' | 'REV' | 'SAL' | 'RET';

export async function getNextDocumentNumber(
  tx: Prisma.TransactionClient,
  tenantId: string,
  type: DocumentType,
  customDate?: Date
): Promise<string> {
  const dateObj = customDate || new Date();
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  const datePrefix = `${year}${month}${day}`;

  // Upsert & atomic increment sequence for tenantId + type + datePrefix
  const seq = await tx.documentSequence.upsert({
    where: {
      tenantId_type_datePrefix: {
        tenantId,
        type,
        datePrefix,
      },
    },
    update: {
      currentValue: {
        increment: 1,
      },
    },
    create: {
      tenantId,
      type,
      datePrefix,
      currentValue: 1,
    },
  });

  const formattedCounter = String(seq.currentValue).padStart(6, '0');
  return `${type}-${datePrefix}-${formattedCounter}`;
}
