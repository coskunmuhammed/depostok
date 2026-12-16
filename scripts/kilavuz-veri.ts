// Kullanım kılavuzu için örnek veri yükler: marka, kategoriler ve kategorili ürünler, düşük stoklu bir ürün, örnek müşteri
// ve kampanya, tedarikçi, satın alma, mal kabul, fatura, iade ve kasa sepetinin açılış stoku.
// Yalnız yerel seed kiracısında (DIDIM-001) ve üretim dışında çalışır. `prisma db seed` yönetici hesabını, ana depoyu
// (DEPO-MAIN), rafı (A-01-01-01) ve kasayı (KASA-01) kurar; örnek ürünleri ve kategorileri bu betik açar; markayı taban seed'den kullanır, yoksa açar.
// Müşteriyi doğrudan yazar, kampanyayı createCampaign servisiyle açar. Tekrar çalıştırmak var olan kaydı yinelemez;
// yalnız eksik kasa ve düşük stok girişlerini tamamlar.
// Çalıştırma (.env dosyası ile, seed çalıştıktan sonra):
//   node --env-file-if-exists=.env ./node_modules/vite-node/dist/cli.mjs --config vitest.config.ts scripts/kilavuz-veri.ts
import { PrismaClient } from '@prisma/client';
import { prisma, runAsTenant } from '@/lib/prisma';
import { createProduct, generateProductVariants } from '@/lib/services/product-service';
import { createCampaign } from '@/lib/services/campaign-service';
import { createBrand, createCategory } from '@/lib/services/category-brand-service';
import {
  DUSUK_STOKLU_KOD,
  DUSUK_STOK_ADEDI,
  ORNEK_KATEGORILER,
  ORNEK_MARKA_ADI,
  ORNEK_SEPET_SKULARI,
  ORNEK_URUNLER,
  ornekUrunKodu,
} from './kilavuz-ornek-urunler';
import { createSupplier } from '@/lib/services/supplier-service';
import {
  createPurchaseOrder,
  approvePurchaseOrder,
} from '@/lib/services/purchase-order-service';
import { createGoodsReceipt, completeGoodsReceipt } from '@/lib/services/goods-receipt-service';
import {
  createInvoiceRecord,
  matchSupplierInvoice,
} from '@/lib/services/invoice-matching-service';
import { createSupplierReturn } from '@/lib/services/supplier-return-service';
import { processManualStockAdjustment } from '@/lib/services/manual-adjust-service';

const E_POSTA = process.env.KILAVUZ_E_POSTA ?? 'admin@didimkiyi.com';
const TEDARIKCI_ADI = 'Ege Tekstil A.Ş.';
const DEPO_KODU = 'DEPO-MAIN';
const RAF_KODU = 'A-01-01-01';
const SEED_KIRACI_KODU = 'DIDIM-001';
const KASA_KODU = 'KASA-01';
const KASA_SEPET_ADEDI = 3;
const KASA_ACILIS_STOKU = 10;

function gun(sayi: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + sayi);
  return d;
}

// Hesabı yönetici bağlantısıyla bulur; uygulamanın kendi bağlantısı kiracı bağlamı olmadan hiçbir satırı görmez.
async function main(): Promise<void> {
  const yonetim = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
  try {
    // Test verisi yazan yol üretimde ve seed kiracısı dışında çalışmamalı; uygulama da test verisini üretimde reddeder.
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Bu betik üretim ortamında çalışmaz (NODE_ENV=production).');
    }
    const yonetici = await yonetim.user.findFirst({ where: { email: E_POSTA } });
    if (!yonetici) throw new Error(`${E_POSTA} hesabı bulunamadı. Önce seed çalıştırın.`);
    const kiraci = await yonetim.tenant.findUnique({ where: { id: yonetici.tenantId } });
    if (kiraci?.code !== SEED_KIRACI_KODU) {
      throw new Error(`Bu betik yalnız ${SEED_KIRACI_KODU} kiracısında çalışır; ${E_POSTA} başka bir kiracıya ait.`);
    }
    await runAsTenant(yonetici.tenantId, () => veriYaz(yonetici.tenantId, yonetici.id));
  } finally {
    await yonetim.$disconnect();
  }
}

async function veriYaz(tenantId: string, userId: string): Promise<void> {
  // Ana depo ve A-01-01-01 rafı taban seed ile gelir; test laboratuvarı verisi kullanılmaz.
  const { depo, raf } = await depoVeRafBul(tenantId);
  await ornekUrunleriYaz(tenantId, userId);
  await ornekMusteriVeKampanyaYaz(tenantId);
  await dusukStokYaz(tenantId, userId, raf.id);

  const mevcut = await prisma.supplier.findFirst({ where: { tenantId, company: TEDARIKCI_ADI } });
  if (mevcut) {
    // Önceki çalıştırmada satın alma verisi yazılmış; kasa stoku eksikse yalnız o eklenir.
    await kasaStokuYaz(tenantId, userId);
    console.log('Örnek satın alma verisi zaten var; yalnız eksik kasa stoku kontrol edildi.');
    return;
  }

  const varyantlar = await prisma.productVariant.findMany({
    where: { tenantId, product: { isDeleted: false, mainSku: { in: ORNEK_SEPET_SKULARI } } },
    include: { product: true },
    orderBy: { variantSku: 'asc' },
    take: 3,
  });
  if (varyantlar.length < 3) throw new Error('Örnek ürünler yüklenemedi; kilavuz-ornek-urunler.ts listesini kontrol edin.');

  const tedarikci = await createSupplier({
    tenantId,
    userId,
    company: TEDARIKCI_ADI,
    contact: 'Satış Müdürü',
    phone: '0232 000 00 00',
    email: 'satis@ornek-tedarikci.example',
    taxOffice: 'Kuşadası',
    taxNo: '1234567890',
    address: 'Örnek mahalle, İzmir',
    iban: 'TR000000000000000000000000',
  });

  const maliyet = (v: (typeof varyantlar)[number]) =>
    Number(v.costPrice || v.product.purchasePrice || 0) || 100;
  const kalemler = varyantlar.map((v) => ({
    variantId: v.id,
    orderedQuantity: 12,
    unitCost: Math.round(maliyet(v) * 100) / 100,
    vatRate: 20,
  }));

  // Taslak sipariş: onay bekliyor, yalnız yönetici onaylayabilir.
  await createPurchaseOrder(tenantId, userId, {
    supplierId: tedarikci.id,
    warehouseId: depo.id,
    expectedDeliveryDate: gun(7),
    notes: 'Yaz sezonu hazırlığı',
    items: kalemler.map((k) => ({ ...k, orderedQuantity: 8 })),
  });

  // Onaylı sipariş: mal kabul ve fatura için hazır.
  const siparis = await createPurchaseOrder(tenantId, userId, {
    supplierId: tedarikci.id,
    warehouseId: depo.id,
    expectedDeliveryDate: gun(-2),
    notes: 'Geçen hafta onaylanan sipariş',
    items: kalemler,
  });
  await approvePurchaseOrder(tenantId, userId, siparis.id);

  const siparisKalemleri = await prisma.purchaseOrderItem.findMany({
    where: { purchaseOrderId: siparis.id },
    orderBy: { id: 'asc' },
  });

  // Mal kabul: sipariş kalemlerinin yalnız bir kısmı teslim alınır (kısmi teslimat).
  const kabul = await createGoodsReceipt(tenantId, userId, {
    supplierId: tedarikci.id,
    purchaseOrderId: siparis.id,
    warehouseId: depo.id,
    deliveryNoteNumber: 'IRS-2026-0412',
    deliveryDate: gun(-1),
    items: siparisKalemleri.map((k) => ({
      variantId: k.variantId,
      purchaseOrderItemId: k.id,
      targetLocationId: raf.id,
      deliveredQuantity: 10,
      acceptedQuantity: 10,
      rejectedQuantity: 0,
      unitCostSnapshot: Number(k.unitCost),
    })),
  });
  await completeGoodsReceipt(tenantId, userId, { receiptId: kabul.id });

  const kabulKalemleri = await prisma.goodsReceiptItem.findMany({
    where: { receiptId: kabul.id },
    orderBy: { id: 'asc' },
  });

  // Fatura 1: birim fiyat siparişten yüksek; fiyat farkı çıkar ve karar bekler.
  const farkli = await createInvoiceRecord(tenantId, userId, {
    supplierInvoiceNumber: 'FT-2026-0412',
    supplierId: tedarikci.id,
    purchaseOrderId: siparis.id,
    goodsReceiptId: kabul.id,
    invoiceDate: gun(-1),
    items: siparisKalemleri.map((k) => ({
      purchaseOrderItemId: k.id,
      goodsReceiptItemId: kabulKalemleri.find((x) => x.variantId === k.variantId)!.id,
      variantId: k.variantId,
      invoicedQuantity: 10,
      unitPrice: Math.round(Number(k.unitCost) * 1.15 * 100) / 100,
      vatRate: 20,
    })),
  });
  await matchSupplierInvoice(tenantId, userId, farkli.id);

  // Fatura 2: sipariş ve mal kabulle birebir uyuşur; eşleşti olarak kalır.
  const uyumlu = await createInvoiceRecord(tenantId, userId, {
    supplierInvoiceNumber: 'FT-2026-0398',
    supplierId: tedarikci.id,
    purchaseOrderId: siparis.id,
    goodsReceiptId: kabul.id,
    invoiceDate: gun(-3),
    items: siparisKalemleri.map((k) => ({
      purchaseOrderItemId: k.id,
      goodsReceiptItemId: kabulKalemleri.find((x) => x.variantId === k.variantId)!.id,
      variantId: k.variantId,
      invoicedQuantity: 10,
      unitPrice: Number(k.unitCost),
      vatRate: 20,
    })),
  });
  await matchSupplierInvoice(tenantId, userId, uyumlu.id);

  // Tedarikçi iadesi: hasarlı bir kalem için taslak iade.
  await createSupplierReturn(tenantId, userId, {
    supplierId: tedarikci.id,
    goodsReceiptId: kabul.id,
    purchaseOrderId: siparis.id,
    warehouseId: depo.id,
    reason: 'Kutu ezik, kalemler hasarlı geldi',
    items: [
      {
        variantId: kabulKalemleri[0].variantId,
        sourceLocationId: raf.id,
        quantity: 2,
        unitCostSnapshot: Number(kabulKalemleri[0].unitCostSnapshot),
        reason: 'Hasarlı',
      },
    ],
  });

  await kasaStokuYaz(tenantId, userId);
  console.log('Örnek satın alma verisi yüklendi: 1 tedarikçi, 2 sipariş, 1 mal kabul, 2 fatura, 1 iade.');
}

// Örnek müşteri ve kampanyayı açar; var olanı yinelemez.
async function ornekMusteriVeKampanyaYaz(tenantId: string): Promise<void> {
  const musteriKodu = 'KLV-MUS-001';
  if (!(await prisma.customer.findUnique({ where: { tenantId_customerCode: { tenantId, customerCode: musteriKodu } } }))) {
    await prisma.customer.create({
      data: {
        tenantId,
        customerCode: musteriKodu,
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        phone: '0532 000 00 01',
        email: 'ayse.yilmaz@ornek.example',
        address: 'Örnek mahalle, Kuşadası',
        notes: 'Kılavuz örnek müşterisi',
      },
    });
  }

  const kampanyaKodu = 'KLV-YAZ-10';
  if (!(await prisma.campaign.findUnique({ where: { tenantId_code: { tenantId, code: kampanyaKodu } } }))) {
    await createCampaign(tenantId, {
      name: 'Yaz Sezonu İndirimi',
      code: kampanyaKodu,
      description: 'Örnek ürünlerde yüzde 10 indirim',
      type: 'PERCENT_DISCOUNT',
      actions: { discountPercent: 10 },
    });
  }
}

// Ana depo ve raf kayıtlarını taban seed'den bulur; yoksa hangisinin eksik olduğunu söyleyerek durur.
async function depoVeRafBul(tenantId: string) {
  const depo = await prisma.warehouse.findFirst({ where: { tenantId, code: DEPO_KODU } });
  if (!depo) throw new Error(`${DEPO_KODU} deposu bulunamadı; önce taban seed çalıştırın.`);
  const raf = await prisma.location.findFirst({ where: { tenantId, warehouseId: depo.id, code: RAF_KODU } });
  if (!raf) throw new Error(`${DEPO_KODU} deposunda ${RAF_KODU} rafı bulunamadı.`);
  return { depo, raf };
}

// Örnek markayı ve kategorileri, yoksa açar; varsa olduğu gibi kullanır.
async function markaVeKategorileriBul(tenantId: string, userId: string) {
  const marka =
    (await prisma.brand.findUnique({ where: { tenantId_name: { tenantId, name: ORNEK_MARKA_ADI } } })) ??
    (await createBrand({ tenantId, userId, name: ORNEK_MARKA_ADI }));
  const kategoriler = new Map<string, string>();
  for (const kategori of ORNEK_KATEGORILER) {
    const mevcut =
      (await prisma.category.findUnique({ where: { tenantId_code: { tenantId, code: kategori.kod } } })) ??
      (await createCategory({ tenantId, userId, name: kategori.ad, code: kategori.kod }));
    kategoriler.set(kategori.kod, mevcut.id);
  }
  return { markaId: marka.id, kategoriler };
}

// Örnek ürünleri (kilavuz-ornek-urunler.ts) ürün servisiyle açar; var olanı yinelemez. Test laboratuvarının tohum
// ürünleri kullanılmaz, çünkü görüntülerde test adları çıkardı.
async function ornekUrunleriYaz(tenantId: string, userId: string): Promise<void> {
  const { markaId, kategoriler } = await markaVeKategorileriBul(tenantId, userId);
  for (const urun of ORNEK_URUNLER) {
    const mainSku = ornekUrunKodu(urun.kod);
    const mevcut = await prisma.product.findUnique({ where: { tenantId_mainSku: { tenantId, mainSku } } });
    if (mevcut) continue;
    const yeni = await createProduct({
      tenantId,
      userId,
      name: urun.ad,
      mainSku,
      purchasePrice: urun.alisFiyati,
      salePrice: urun.satisFiyati,
      vatRate: 20,
      criticalStockLevel: 5,
      brandId: markaId,
      categoryId: kategoriler.get(urun.kategoriKodu),
    });
    await generateProductVariants({ tenantId, userId, productId: yeni.id, sizes: [urun.beden], colors: [urun.renk] });
  }
}

// Kasa ekranının sepetine okutulan ilk örnek ürünlerin, kasanın kendi konumunda stoğu olsun diye kasa konumuna
// açılış stoku girer. Bakiyesi pozitif olan ürüne dokunulmaz, böylece tekrar çalıştırma yeni stok ya da denetim kaydı yazmaz.
async function kasaStokuYaz(tenantId: string, userId: string): Promise<void> {
  const kasa = await prisma.cashRegister.findFirst({ where: { tenantId, code: KASA_KODU } });
  if (!kasa) throw new Error(`${KASA_KODU} kasası bulunamadı; kasa stoku yazılamadı.`);

  const barkodlar = await prisma.barcode.findMany({
    where: { tenantId, variant: { product: { isDeleted: false, mainSku: { in: ORNEK_SEPET_SKULARI } } } },
    orderBy: { code: 'asc' },
    take: KASA_SEPET_ADEDI,
    select: { variantId: true },
  });
  if (barkodlar.length < KASA_SEPET_ADEDI) throw new Error('Kasa sepeti için örnek barkod bulunamadı.');

  for (const { variantId } of barkodlar) {
    const bakiye = await prisma.stockBalance.findUnique({
      where: { locationId_variantId: { locationId: kasa.defaultLocationId, variantId } },
    });
    if ((bakiye?.quantity ?? 0) > 0) continue;
    await processManualStockAdjustment({
      tenantId,
      userId,
      variantId,
      locationId: kasa.defaultLocationId,
      adjustmentType: 'MANUAL_INCREASE',
      quantity: KASA_ACILIS_STOKU,
      reason: 'Kılavuz örnek verisi: kasa konumuna açılış stoku',
    });
  }
}

// Düşük stok uyarısı için örnek ürünün ana depo rafına kritik seviyenin altında stok girer. Bakiyesi pozitifse dokunmaz.
async function dusukStokYaz(tenantId: string, userId: string, rafId: string): Promise<void> {
  const varyant = await prisma.productVariant.findFirst({
    where: { tenantId, product: { mainSku: ornekUrunKodu(DUSUK_STOKLU_KOD) } },
  });
  if (!varyant) throw new Error(`${DUSUK_STOKLU_KOD} örnek varyantı bulunamadı.`);
  const bakiye = await prisma.stockBalance.findUnique({
    where: { locationId_variantId: { locationId: rafId, variantId: varyant.id } },
  });
  if ((bakiye?.quantity ?? 0) > 0) return;
  await processManualStockAdjustment({
    tenantId,
    userId,
    variantId: varyant.id,
    locationId: rafId,
    adjustmentType: 'MANUAL_INCREASE',
    quantity: DUSUK_STOK_ADEDI,
    reason: 'Kılavuz örnek verisi: düşük stok uyarısı için açılış stoku',
  });
}

main()
  .catch((hata: unknown) => {
    console.error(hata);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
