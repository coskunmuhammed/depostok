import { withTenantTransaction } from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors/app-error';
import { CountStatus, DraftStatus, DraftType } from '@prisma/client';

export interface RecordCountDraftInput {
  tenantId: string;
  userId: string;
  draftId: string;
}

/**
 * Adds the scans of a handheld count draft to its count session: each scanned product raises the
 * counted quantity of its line on the draft's shelf. Stock itself changes only when the session is
 * approved, which books the difference between counted and expected.
 */
export async function recordCountDraft(input: RecordCountDraftInput) {
  return withTenantTransaction(input.tenantId, async (tx) => {
    const draft = await tx.operationDraft.findFirst({
      where: { id: input.draftId, tenantId: input.tenantId },
      include: { items: true, location: { select: { code: true } } },
    });
    if (!draft || draft.type !== DraftType.COUNT) {
      throw new AppError('Sayım taslağı bulunamadı.', 404);
    }
    if (!draft.countSessionId || !draft.locationId) {
      throw new AppError(
        `${draft.draftNumber} bir sayım oturumuna bağlı değil, sayıma işlenemez. Taslağı silip Mobil Sayım ekranında oturum ve raf seçerek yeniden okutun.`
      );
    }

    // Claimed first, so two saves of the same draft cannot both add its scans.
    const claimed = await tx.operationDraft.updateMany({
      where: { id: draft.id, status: { notIn: [DraftStatus.SYNCED, DraftStatus.CANCELLED] } },
      data: { status: DraftStatus.SYNCED },
    });
    if (claimed.count === 0) {
      throw new AppError('Bu taslak zaten sayıma işlenmiş ya da silinmiş.', 409);
    }

    // Held until commit, so completing the session waits for these counts instead of passing between them.
    await tx.$queryRaw`SELECT id FROM "CountSession" WHERE id = ${draft.countSessionId} FOR UPDATE`;
    const session = await tx.countSession.findFirst({
      where: { id: draft.countSessionId, tenantId: input.tenantId },
    });
    if (!session || session.status !== CountStatus.IN_PROGRESS) {
      throw new AppError(
        `${session?.sessionNumber ?? 'Sayım'} artık devam etmiyor; okutmalar işlenemedi. Taslak bekleyen taslaklarda duruyor.`
      );
    }
    if (draft.items.length === 0) {
      throw new AppError('Taslakta sayıma işlenecek okutma yok.');
    }

    let quantity = 0;
    for (const item of draft.items) {
      quantity += item.quantity;
      const key = { sessionId: session.id, locationId: draft.locationId, variantId: item.variantId };
      const line = await tx.countItem.findUnique({ where: { sessionId_locationId_variantId: key } });
      // The shelf can be sold from or moved while the count runs, so each line expects the stock it
      // holds as it is counted, not the stock frozen when the session started; approval then books
      // only the real gain or loss.
      const balance = await tx.stockBalance.findUnique({
        where: { locationId_variantId: { locationId: draft.locationId, variantId: item.variantId } },
      });
      const onShelf = balance?.quantity ?? 0;
      const counted = (line?.countedQuantity ?? 0) + item.quantity;
      const values = {
        expectedQuantity: onShelf,
        countedQuantity: counted,
        difference: counted - onShelf,
        scannedByUserId: input.userId,
      };
      if (line) {
        await tx.countItem.update({ where: { id: line.id }, data: values });
      } else {
        await tx.countItem.create({ data: { tenantId: input.tenantId, ...key, ...values } });
      }
    }

    await createAuditLog(
      {
        tenantId: input.tenantId,
        userId: input.userId,
        action: 'COUNT_DRAFT_RECORD',
        entity: 'CountSession',
        entityId: session.id,
        details: {
          draftNumber: draft.draftNumber,
          sessionNumber: session.sessionNumber,
          locationCode: draft.location?.code,
          lineCount: draft.items.length,
          quantity,
        },
      },
      tx
    );

    return {
      draftNumber: draft.draftNumber,
      sessionNumber: session.sessionNumber,
      locationCode: draft.location?.code ?? '',
      lineCount: draft.items.length,
      quantity,
    };
  });
}
