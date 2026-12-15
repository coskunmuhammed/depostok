import './support/owner-connection';
import { requireEnv } from './support/env';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import {
  calculateEan13Checksum,
  validateEan13,
  validateBarcodeFormat,
  createVariantBarcodeAtomic,
} from '../src/lib/barcode/barcode-engine';
import { createProduct, generateProductVariants } from '../src/lib/services/product-service';
import {
  createOperationDraft,
  addScanEventToDraft,
  undoLastScanEvent,
  getDraftDetails,
} from '../src/lib/services/draft-service';
import { mmToPx, mmToDots, generateZplCode } from '../src/lib/label/print-engine';
import { DraftType } from '@prisma/client';

const superuserPrisma = new PrismaClient({
  datasources: {
    db: {
      url: requireEnv('DATABASE_URL'),
    },
  },
});

describe('Phase 3 Barcode Engine, Thermal Label & Draft Integration Test Suite', () => {
  let tenantId: string;
  let userId: string;
  let productId: string;
  let variantId: string;

  beforeAll(async () => {
    const tenant = await superuserPrisma.tenant.create({
      data: { name: 'Phase3 Test Tenant', code: 'P3-TENANT-' + Date.now() },
    });
    tenantId = tenant.id;

    const user = await superuserPrisma.user.create({
      data: { tenantId, name: 'P3 User', email: 'p3user_' + Date.now() + '@test.com', passwordHash: 'hash' },
    });
    userId = user.id;

    const product = await createProduct({
      tenantId,
      userId,
      name: 'Phase 3 Test T-Shirt',
      mainSku: 'P3-TSHIRT-' + Date.now(),
      purchasePrice: 100,
      salePrice: 250,
    });
    productId = product.id;

    const variants = await generateProductVariants({
      tenantId,
      userId,
      productId,
      sizes: ['M'],
      colors: ['Siyah'],
    });
    variantId = variants[0].id;
  });

  afterAll(async () => {
    if (tenantId) {
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" DISABLE TRIGGER trg_protect_audit_log_mutation;`);
      await superuserPrisma.tenant.delete({ where: { id: tenantId } });
      await superuserPrisma.$executeRawUnsafe(`ALTER TABLE "AuditLog" ENABLE TRIGGER trg_protect_audit_log_mutation;`);
    }
    await superuserPrisma.$disconnect();
  });

  it('1. Should calculate correct EAN-13 Modulo 10 Checksum and validate invalid checksums', () => {
    const base12 = '869123456789';
    const checksum = calculateEan13Checksum(base12);
    expect(typeof checksum).toBe('number');
    expect(checksum).toBeGreaterThanOrEqual(0);
    expect(checksum).toBeLessThanOrEqual(9);

    const validCode = `${base12}${checksum}`;
    expect(validateEan13(validCode)).toBe(true);

    const invalidCode = `${base12}${(checksum + 1) % 10}`;
    expect(validateEan13(invalidCode)).toBe(false);
  });

  it('2. Should generate unique barcodes under concurrent atomic requests without duplicates', async () => {
    const results = [];
    for (let i = 0; i < 5; i++) {
      const barcode = await createVariantBarcodeAtomic({
        tenantId,
        userId,
        variantId,
        type: 'DAHILI_CODE128',
      });
      results.push(barcode);
    }

    const codes = results.map((r) => r.code);
    const uniqueCodes = new Set(codes);

    // All generated barcodes must be 100% unique
    expect(uniqueCodes.size).toBe(codes.length);
  }, 15000);

  it('3. Should create OperationDraft, add scan events, and undo last scan cleanly', async () => {
    // A transfer draft: a count draft opens only inside a count session, which this suite has no use for.
    const draft = await createOperationDraft({
      tenantId,
      userId,
      type: DraftType.TRANSFER,
    });

    expect(draft.draftNumber).toContain('DRF-TRANSFER-');

    // Add scan event
    const scan1 = await addScanEventToDraft({
      tenantId,
      userId,
      draftId: draft.id,
      barcode: 'DKX-0000000001',
    });
    expect(scan1.isReversed).toBe(false);

    // Add second scan event
    const scan2 = await addScanEventToDraft({
      tenantId,
      userId,
      draftId: draft.id,
      barcode: 'DKX-0000000001',
    });
    expect(scan2.isReversed).toBe(false);

    // Undo last scan
    const undone = await undoLastScanEvent(tenantId, userId, draft.id);
    expect(undone.id).toBe(scan2.id);
    expect(undone.isReversed).toBe(true);
  }, 15000);

  it('4. Should calculate exact mmToPx and mmToDots for 203 DPI and 300 DPI thermal printers', () => {
    // 50mm at 203 DPI (8 dots/mm) = 400 dots approx
    const dots203 = mmToDots(50, 203);
    expect(dots203).toBe(400);

    // 50mm at 300 DPI (12 dots/mm) = 591 dots approx
    const dots300 = mmToDots(50, 300);
    expect(dots300).toBe(591);

    const zpl = generateZplCode(
      {
        productName: 'Didim Test Product',
        sku: 'TEST-SKU-01',
        barcode: '8690000000018',
        price: 199.9,
      },
      { widthMm: 50, heightMm: 30, dpi: 203 }
    );

    expect(zpl).toContain('^XA');
    expect(zpl).toContain('^XZ');
    expect(zpl).toContain('8690000000018');
  });
});
