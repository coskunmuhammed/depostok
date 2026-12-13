// The settings the application already reads; anything else would be a field that changes nothing.
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { createAuditLog } from '@/lib/audit';

const DEFAULTS = { receiptFooterText: '', cashDifferenceThreshold: 250, gs1Enabled: false, gs1CompanyPrefix: '' };

export const settingsSchema = z
  .object({
    receiptFooterText: z.string().trim().max(300, 'Fiş alt yazısı en fazla 300 karakter olabilir.'),
    cashDifferenceThreshold: z
      .number({ invalid_type_error: 'Kasa farkı eşiği sayı olmalıdır.' })
      .min(0, 'Kasa farkı eşiği negatif olamaz.')
      .max(1_000_000),
    gs1Enabled: z.boolean(),
    gs1CompanyPrefix: z.string().trim().regex(/^(\d{3,10})?$/, 'GS1 firma öneki 3-10 rakam olmalıdır.'),
  })
  .refine((s) => !s.gs1Enabled || s.gs1CompanyPrefix, { message: 'GS1 için firma önekini yazın.' });

export type StoreSettings = z.infer<typeof settingsSchema>;

export async function getStoreSettings(auth: AuthContext): Promise<StoreSettings> {
  const rows = await prisma.systemSetting.findMany({ where: { tenantId: auth.tenantId } });
  const values = new Map(rows.map((r) => [r.key, r.value]));
  let gs1: { gs1Enabled?: boolean; gs1CompanyPrefix?: string } = {};
  try {
    gs1 = JSON.parse(values.get('GS1_CONFIG') ?? '{}');
  } catch {
    // The barcode engine treats an unreadable value as GS1 off, and so does this screen.
  }
  const threshold = values.get('cashDifferenceManagerApprovalThreshold');
  return {
    receiptFooterText: values.get('receiptFooterText') ?? DEFAULTS.receiptFooterText,
    cashDifferenceThreshold: threshold === undefined ? DEFAULTS.cashDifferenceThreshold : Number(threshold),
    gs1Enabled: Boolean(gs1.gs1Enabled),
    gs1CompanyPrefix: gs1.gs1CompanyPrefix ?? DEFAULTS.gs1CompanyPrefix,
  };
}

export async function saveStoreSettings(auth: AuthContext, body: unknown): Promise<StoreSettings> {
  const settings = settingsSchema.parse(body);
  const entries = {
    receiptFooterText: settings.receiptFooterText,
    cashDifferenceManagerApprovalThreshold: String(settings.cashDifferenceThreshold),
    GS1_CONFIG: JSON.stringify({ gs1Enabled: settings.gs1Enabled, gs1CompanyPrefix: settings.gs1CompanyPrefix }),
  };
  await prisma.$transaction(async (tx) => {
    for (const [key, value] of Object.entries(entries)) {
      await tx.systemSetting.upsert({
        where: { tenantId_key: { tenantId: auth.tenantId, key } },
        update: { value },
        create: { tenantId: auth.tenantId, key, value },
      });
    }
  });
  await createAuditLog({
    tenantId: auth.tenantId,
    userId: auth.userId,
    action: 'SETTINGS_UPDATE',
    entity: 'SystemSetting',
    details: settings,
  });
  return settings;
}
