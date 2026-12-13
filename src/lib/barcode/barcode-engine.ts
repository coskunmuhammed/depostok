import { prisma, withTenantTransaction } from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { BarcodeType } from '@prisma/client';
import { AppError } from '@/lib/errors/app-error';

export interface GenerateBarcodeOptions {
  tenantId: string;
  userId: string;
  variantId: string;
  type?: 'DAHILI_CODE128' | 'GS1_EAN13';
}

/**
 * Calculate EAN-13 Modulo 10 Checksum digit
 */
export function calculateEan13Checksum(code12: string): number {
  if (!/^\d{12}$/.test(code12)) {
    throw new AppError('EAN-13 basamak hesabı için 12 adet rakam gereklidir.');
  }
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = parseInt(code12[i], 10);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * Validate EAN-13 Barcode Checksum
 */
export function validateEan13(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false;
  const base12 = code.slice(0, 12);
  const expectedChecksum = calculateEan13Checksum(base12);
  const actualChecksum = parseInt(code[12], 10);
  return expectedChecksum === actualChecksum;
}

/**
 * Validate general barcode formats (EAN-13, EAN-8, Code128, Code39, UPC-A, UPC-E, QR)
 */
export function validateBarcodeFormat(code: string, type?: string): { isValid: boolean; format: string; message?: string } {
  const clean = code.trim();
  if (!clean) return { isValid: false, format: 'UNKNOWN', message: 'Barkod boş olamaz.' };

  if (/^\d{13}$/.test(clean)) {
    const validEan = validateEan13(clean);
    return { isValid: validEan, format: 'EAN13', message: validEan ? undefined : 'Geçersiz EAN-13 checksum basamağı.' };
  }

  if (/^\d{8}$/.test(clean)) {
    return { isValid: true, format: 'EAN8' };
  }

  if (/^\d{12}$/.test(clean)) {
    return { isValid: true, format: 'UPCA' };
  }

  if (/^[A-Za-z0-9\-_./$%+\s]{3,64}$/.test(clean)) {
    return { isValid: true, format: 'CODE128' };
  }

  return { isValid: true, format: 'CUSTOM' };
}

/**
 * Atomic Barcode Generator and Assignment Service
 * Performs atomic row locking on BarcodeSequence inside a Prisma $transaction
 */
export async function createVariantBarcodeAtomic(options: GenerateBarcodeOptions) {
  return withTenantTransaction(options.tenantId, async (tx) => {
    // 1. Verify Product Variant ownership & tenant isolation
    const variant = await tx.productVariant.findFirst({
      where: { id: options.variantId, tenantId: options.tenantId },
      include: { product: true },
    });

    if (!variant) {
      throw new AppError('Varyant bulunamadı veya yetkisiz tenant erişimi.');
    }

    // 2. Check GS1 Settings in SystemSettings
    const gs1Setting = await tx.systemSetting.findUnique({
      where: { tenantId_key: { tenantId: options.tenantId, key: 'GS1_CONFIG' } },
    });

    let isGs1Enabled = false;
    let gs1Prefix = '869';

    if (gs1Setting) {
      try {
        const config = JSON.parse(gs1Setting.value);
        if (config.gs1Enabled && config.gs1CompanyPrefix) {
          isGs1Enabled = true;
          gs1Prefix = config.gs1CompanyPrefix;
        }
      } catch (e) {
        // Fallback to internal Code128
      }
    }

    const requestedType = options.type || (isGs1Enabled ? 'GS1_EAN13' : 'DAHILI_CODE128');
    let generatedCode = '';
    let barcodeType: BarcodeType = BarcodeType.CODE128;

    const seqType = requestedType === 'GS1_EAN13' ? 'EAN13' : 'CODE128_INTERNAL';

    // 3. Atomic Sequence Increment via raw SQL query to prevent deadlock
    const seqRows: Array<{ currentValue: bigint }> = await tx.$queryRawUnsafe(`
      INSERT INTO "BarcodeSequence" ("id", "tenantId", "type", "currentValue", "updatedAt")
      VALUES (gen_random_uuid(), '${options.tenantId}', '${seqType}', 1, NOW())
      ON CONFLICT ("tenantId", "type")
      DO UPDATE SET "currentValue" = "BarcodeSequence"."currentValue" + 1, "updatedAt" = NOW()
      RETURNING "currentValue";
    `);

    const seqVal = seqRows[0]?.currentValue?.toString() || '1';

    if (requestedType === 'GS1_EAN13' && isGs1Enabled) {
      barcodeType = BarcodeType.EAN13;
      const base12 = `${gs1Prefix}${seqVal.padStart(12 - gs1Prefix.length, '0')}`.slice(0, 12);
      const checksum = calculateEan13Checksum(base12);
      generatedCode = `${base12}${checksum}`;
    } else {
      barcodeType = BarcodeType.CODE128;
      generatedCode = `DKX-${seqVal.padStart(10, '0')}`;
    }

    // 4. Validate Format & Duplicate Check
    const validation = validateBarcodeFormat(generatedCode);
    if (!validation.isValid) {
      throw new AppError(`Üretilen barkod formata uymuyor: ${validation.message}`);
    }

    const existing = await tx.barcode.findFirst({
      where: { tenantId: options.tenantId, code: generatedCode },
    });

    if (existing) {
      throw new AppError(`Çakışma tespit edildi: ${generatedCode} barkodu zaten mevcut.`);
    }

    // 5. Create Barcode record in DB
    const barcodeRecord = await tx.barcode.create({
      data: {
        tenantId: options.tenantId,
        variantId: variant.id,
        code: generatedCode,
        type: barcodeType,
        isPrimary: true,
      },
    });

    // 6. Record Audit Log
    await createAuditLog({
      tenantId: options.tenantId,
      userId: options.userId,
      action: 'BARCODE_GENERATE',
      entity: 'Barcode',
      entityId: barcodeRecord.id,
      details: { code: generatedCode, type: barcodeType, variantId: variant.id },
    });

    return barcodeRecord;
  });
}
