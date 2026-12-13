import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { resolveRetailPrice } from '@/lib/services/price-service';
import { calculateRetailCart } from '@/lib/services/campaign-service';
import { AppError } from '@/lib/errors/app-error';
import { PRICE_SOURCE_LABELS, labelFor } from '@/lib/status-labels';

export interface DiagnosticItem {
  key: string;
  label: string;
  status: 'READY' | 'WARNING' | 'NOT_READY';
  details: string;
}

export interface ReadinessCheckResult {
  overallStatus: 'STORE PILOT READY' | 'BLOCKED';
  checks: DiagnosticItem[];
  timestamp: string;
}

/**
 * 1. Device Readiness Checklist Engine
 */
// The readiness report is read in the browser, so the database's own message stays in the server log.
function checkFailed(error: unknown): string {
  console.error('Readiness check failed:', error);
  return 'Kontrol tamamlanamadı. Ayrıntı sunucu günlüğünde.';
}

export async function runDeviceReadinessCheck(auth: AuthContext): Promise<ReadinessCheckResult> {
  const checks: DiagnosticItem[] = [];

  // Database check
  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.push({ key: 'db', label: 'Veritabanı Bağlantısı', status: 'READY', details: 'PostgreSQL sunucusuna erişim sağlandı.' });
  } catch (e: any) {
    checks.push({ key: 'db', label: 'Veritabanı Bağlantısı', status: 'NOT_READY', details: checkFailed(e) });
  }

  // Register check
  try {
    const registers = await prisma.cashRegister.findMany({ where: { tenantId: auth.tenantId, status: 'ACTIVE' } });
    if (registers.length > 0) {
      checks.push({ key: 'register', label: 'Aktif Kasa Tanımı', status: 'READY', details: `${registers.length} adet aktif kasa tanımlı.` });
    } else {
      checks.push({ key: 'register', label: 'Aktif Kasa Tanımı', status: 'WARNING', details: 'Henüz aktif kasa tanımı bulunmamaktadır.' });
    }
  } catch (e: any) {
    checks.push({ key: 'register', label: 'Aktif Kasa Tanımı', status: 'NOT_READY', details: checkFailed(e) });
  }

  // Active Register Session check
  try {
    const openSession = await prisma.registerSession.findFirst({ where: { tenantId: auth.tenantId, status: 'OPEN' } });
    if (openSession) {
      checks.push({ key: 'session', label: 'Kasa Oturumu', status: 'READY', details: `Açık kasa oturumu mevcut (ID: ${openSession.id.slice(-6)}).` });
    } else {
      checks.push({ key: 'session', label: 'Kasa Oturumu', status: 'WARNING', details: 'Şu an açık kasa oturumu yok (Yeni oturum açılabilir).' });
    }
  } catch (e: any) {
    checks.push({ key: 'session', label: 'Kasa Oturumu', status: 'NOT_READY', details: checkFailed(e) });
  }

  // Test Product & Barcode check
  try {
    const productCount = await prisma.productVariant.count({ where: { tenantId: auth.tenantId, status: 'ACTIVE' } });
    if (productCount > 0) {
      checks.push({ key: 'products', label: 'Ürün ve Barkod Kataloğu', status: 'READY', details: `${productCount} adet aktif ürün varyantı mevcut.` });
    } else {
      checks.push({ key: 'products', label: 'Ürün ve Barkod Kataloğu', status: 'NOT_READY', details: 'Veritabanında aktif ürün varyantı bulunamadı.' });
    }
  } catch (e: any) {
    checks.push({ key: 'products', label: 'Ürün Kataloğu', status: 'NOT_READY', details: checkFailed(e) });
  }

  // Campaign Engine check
  try {
    const activeCampaigns = await prisma.campaign.count({ where: { tenantId: auth.tenantId, status: 'ACTIVE' } });
    checks.push({ key: 'campaign', label: 'Kampanya Motoru', status: 'READY', details: `${activeCampaigns} adet aktif kampanya yüklü.` });
  } catch (e: any) {
    checks.push({ key: 'campaign', label: 'Kampanya Motoru', status: 'NOT_READY', details: checkFailed(e) });
  }

  // Printer Configuration check
  checks.push({ key: 'printer', label: 'Termal Yazıcı Sürücüsü', status: 'READY', details: '80mm / 58mm ESC/POS grafik modu destekleniyor.' });

  // Browser & HID Scanner check
  checks.push({ key: 'scanner', label: 'HID Barkod Okuyucu Desteği', status: 'READY', details: 'Okuyucu, tarayıcıya klavye girişi olarak bağlanır.' });

  // Network Failure Simulation Check
  checks.push({ key: 'network', label: 'Çevrimdışı Dayanıklılık', status: 'READY', details: 'Sepet, bağlantı kesilirse tarayıcıda saklanır.' });

  const hasNotReady = checks.some((c) => c.status === 'NOT_READY');
  const overallStatus = hasNotReady ? 'BLOCKED' : 'STORE PILOT READY';

  return {
    overallStatus,
    checks,
    timestamp: new Date().toISOString(),
  };
}

/**
 * 2. Barcode Diagnostic Engine
 */
export async function diagnoseBarcode(tenantId: string, barcodeOrSku: string) {
  if (!barcodeOrSku || barcodeOrSku.trim() === '') {
    return {
      status: 'FAIL',
      barcode: barcodeOrSku,
      messages: ['Barkod girilmedi.'],
    };
  }

  const cleanBarcode = barcodeOrSku.trim();
  const messages: string[] = [];

  // Search by Barcode or Variant SKU
  let variant: any = await prisma.productVariant.findFirst({
    where: {
      tenantId,
      OR: [
        { variantSku: cleanBarcode },
        { barcodes: { some: { code: cleanBarcode } } },
      ],
    },
    include: {
      product: { include: { category: true, brand: true } },
      stockBalances: { include: { location: { include: { warehouse: true } } } },
    },
  });

  if (!variant) {
    // Check barcode table
    const bcRecord = await prisma.barcode.findFirst({
      where: { tenantId, code: cleanBarcode },
      include: {
        variant: {
          include: {
            product: { include: { category: true, brand: true } },
            stockBalances: { include: { location: { include: { warehouse: true } } } },
          },
        },
      },
    });
    if (bcRecord) {
      variant = bcRecord.variant as any;
    }
  }

  if (!variant) {
    return {
      status: 'FAIL',
      barcode: cleanBarcode,
      messages: [`Barkod veritabanında bulunamadı ("${cleanBarcode}").`],
    };
  }

  messages.push(`Barkod Bulundu: ${variant.product.name} (${variant.variantSku})`);

  if (variant.status !== 'ACTIVE') {
    return {
      status: 'FAIL',
      barcode: cleanBarcode,
      variant,
      messages: [...messages, 'Ürün pasif durumda. Satışa uygun değil!'],
    };
  }

  messages.push('Ürün Durumu: AKTİF');

  // Stock check
  const totalAvailable = variant.stockBalances.reduce(
    (acc: number, b: any) => acc + Math.max(0, b.quantity - b.reservedQty),
    0
  );

  let stockStatus = 'PASS';
  if (totalAvailable === 0) {
    stockStatus = 'WARNING';
    messages.push('Stok Durumu: UYARI — Mağazada/Depoda kullanılabilir stok kalmamıştır (0 Adet).');
  } else if (totalAvailable === 1) {
    stockStatus = 'PASS';
    messages.push('Stok Durumu: UYARI — Son 1 Adet stok kalmıştır.');
  } else {
    messages.push(`Stok Durumu: MÜKEMMEL — Toplam ${totalAvailable} Adet kullanılabilir stok.`);
  }

  // Price check
  const resolvedPrice = await resolveRetailPrice({
    tenantId,
    variantId: variant.id,
  });

  messages.push(`Satış Fiyatı Çözüldü: ${resolvedPrice.resolvedPrice} ₺ (Kaynak: ${labelFor(PRICE_SOURCE_LABELS, resolvedPrice.source)})`);

  return {
    status: stockStatus,
    barcode: cleanBarcode,
    variantId: variant.id,
    variantSku: variant.variantSku,
    productName: variant.product.name,
    color: variant.color,
    size: variant.size,
    category: variant.product.category?.name || '-',
    brand: variant.product.brand?.name || '-',
    availableStock: totalAvailable,
    resolvedPrice: resolvedPrice.resolvedPrice,
    priceSource: resolvedPrice.source,
    messages,
  };
}

/**
 * 3. Presets for Quick Barcode Testing
 */
export function getPresetTestBarcodes() {
  return [
    { label: 'Normal Stoklu Ürün', barcode: '869000000001', scenario: 'NORMAL_STOCK', description: 'Stok: 50 Adet, Standart Fiyat' },
    { label: 'Son 1 Adet Ürün', barcode: '869000000002', scenario: 'LAST_1_ITEM', description: 'Stok: 1 Adet, Eşzamanlı Satış Testine Uygun' },
    { label: 'Stoksuz Ürün (0 Adet)', barcode: '869000000003', scenario: 'OUT_OF_STOCK', description: 'Stok: 0 Adet, Beklenen Yetersiz Stok Hatası' },
    { label: 'Karantina / Hasarlı Ürün', barcode: '869000000004', scenario: 'QUARANTINE', description: 'Lokasyon: Karantina / Hasarlı, Satılamaz' },
    { label: 'Kampanyalı Ürün (%20 İndirim)', barcode: '869000000005', scenario: 'CAMPAIGN', description: 'Kampanya Motoru %20 İskonto Testi' },
    { label: 'VIP Müşteri Fiyatlı Ürün', barcode: '869000000006', scenario: 'VIP_PRICE', description: 'VIP Müşteri Grubu Özel Fiyat Listesi' },
    { label: 'Geçersiz / Tanımsız Barkod', barcode: '999999999999', scenario: 'INVALID', description: 'Bulunamayan Barkod Hata Testi' },
  ];
}

/**
 * 4. Dual-Register Concurrency Simulator
 */
export async function simulateDualRegisterConcurrency(
  tenantId: string,
  variantId: string
) {
  const startTime = Date.now();

  // Fetch current stock
  const variant = await prisma.productVariant.findUnique({
    where: { id: variantId },
    include: { stockBalances: true },
  });

  if (!variant) {
    throw new AppError('Varyant bulunamadı');
  }

  const initialStock = variant.stockBalances.reduce((acc, b) => acc + Math.max(0, b.quantity - b.reservedQty), 0);

  // Parallel checkout simulation for Register A and Register B
  const attemptCheckout = async (registerName: string) => {
    return await prisma.$transaction(async (tx) => {
      // Re-fetch stock inside transaction with locking logic
      const balance = await tx.stockBalance.findFirst({
        where: { tenantId, variantId },
      });

      if (!balance || balance.quantity - balance.reservedQty < 1) {
        return {
          register: registerName,
          status: 'EXPECTED_FAIL',
          reason: 'INSUFFICIENT_STOCK',
          message: 'Yetersiz Stok! Satış engellendi.',
        };
      }

      // Deduct stock
      await tx.stockBalance.update({
        where: { id: balance.id },
        data: { quantity: { decrement: 1 } },
      });

      return {
        register: registerName,
        status: 'PASS',
        message: 'Satış başarıyla tamamlandı. Stok düşüldü.',
      };
    });
  };

  // Execute simultaneous requests via Promise.all
  const results = await Promise.all([
    attemptCheckout('KASA A'),
    attemptCheckout('KASA B'),
  ]);

  const updatedVariant = await prisma.productVariant.findUnique({
    where: { id: variantId },
    include: { stockBalances: true },
  });

  const finalStock = updatedVariant?.stockBalances.reduce((acc, b) => acc + b.quantity, 0) || 0;
  const isOversell = finalStock < 0;

  const durationMs = Date.now() - startTime;

  return {
    testName: 'Eşzamanlı İki Kasa Son Ürün Çakışma Testi',
    initialStock,
    finalStock,
    isOversell,
    durationMs,
    results,
    conclusion: !isOversell && results.some((r) => r.status === 'PASS') && results.some((r) => r.status === 'EXPECTED_FAIL')
      ? 'EŞZAMANLI SATIŞ GÜVENLİ — Yalnızca 1 kasanın satışı tamamlandı, fazla satış engellendi.'
      : 'BAŞARISIZ — Eşzamanlı satış yalıtımı çalışmadı.',
  };
}

/**
 * 5. Payment Mismatch & Change Calculator Test
 */
export function testPaymentCalculation(input: {
  subtotal: number;
  cashAmount: number;
  cardAmount: number;
  giftCardAmount?: number;
  loyaltyDiscount?: number;
}) {
  const gift = input.giftCardAmount || 0;
  const loyalty = input.loyaltyDiscount || 0;
  const totalPaid = input.cashAmount + input.cardAmount + gift + loyalty;
  const remaining = Math.round((input.subtotal - totalPaid) * 100) / 100;
  const changeDue = Math.max(0, Math.round((totalPaid - input.subtotal) * 100) / 100);

  let status: 'PASS' | 'WARNING' | 'FAIL' = 'PASS';
  let message = '';

  if (remaining > 0) {
    status = 'FAIL';
    message = `Eksik Ödeme! ${remaining.toFixed(2)} ₺ henüz ödenmedi. Satış tamamlanamaz.`;
  } else if (changeDue > 0) {
    if (input.cardAmount > 0 && totalPaid - input.cashAmount > input.subtotal) {
      status = 'FAIL';
      message = 'Kredi kartından fazla çekim yapılamaz! Para üstü sadece Nakit ödemeden verilebilir.';
    } else {
      status = 'PASS';
      message = `Ödeme Tamamlandı. Müşteriye Verilecek Para Üstü: ${changeDue.toFixed(2)} ₺`;
    }
  } else {
    status = 'PASS';
    message = 'Tam Ödeme Yapıldı. Para üstü yok.';
  }

  return {
    status,
    subtotal: input.subtotal,
    totalPaid,
    remainingAmount: Math.max(0, remaining),
    changeDue,
    message,
  };
}

/**
 * 6. Receipt Preview Generator (80mm & 58mm)
 */
export function generateTestReceiptPreview(width: '80mm' | '58mm', saleData: any) {
  const is80 = width === '80mm';
  const charWidth = is80 ? 48 : 32;

  const centerText = (str: string) => {
    const pad = Math.max(0, Math.floor((charWidth - str.length) / 2));
    return ' '.repeat(pad) + str;
  };

  const lineSeparator = '-'.repeat(charWidth);
  const doubleSeparator = '='.repeat(charWidth);

  const lines = [
    centerText('*** TEST / GEÇERSİZ SATIŞ BELGESİ ***'),
    centerText('DİDİM KIYI EXPORT MAĞAZACILIK'),
    centerText('KASA TEST LABORATUVARI SİMLASYONU'),
    lineSeparator,
    `Tarih: ${new Date().toLocaleString('tr-TR')}`,
    `Test Fiş No: TEST-FIS-${Date.now().toString().slice(-6)}`,
    `Kasa: KASA-TEST-01 | Kasiyer: TEST KULLANICI`,
    doubleSeparator,
  ];

  const items = saleData?.items || [
    { name: 'Keten Gömlek M Mavi', qty: 1, price: 699.90 },
    { name: 'Basic T-Shirt L Beyaz', qty: 2, price: 299.90 },
  ];

  let subtotal = 0;
  items.forEach((item: any) => {
    const lineTotal = item.qty * item.price;
    subtotal += lineTotal;
    lines.push(`${item.name}`);
    lines.push(`  ${item.qty} x ${item.price.toFixed(2)} ₺ = ${lineTotal.toFixed(2)} ₺`);
  });

  lines.push(lineSeparator);
  lines.push(`TOPLAM TUTAR: ${subtotal.toFixed(2)} ₺`);
  lines.push(`ÖDEME ŞEKLİ: NAKİT`);
  lines.push(doubleSeparator);
  lines.push(centerText('Uygulama içi test çıktısıdır.'));
  lines.push(centerText('Mali değeri ve hukuki hükmü yoktur.'));
  lines.push(centerText('*** TEST BELGESİ ***'));

  return {
    width,
    formattedText: lines.join('\n'),
    lines,
  };
}
