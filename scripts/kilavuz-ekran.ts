// Kullanım kılavuzu için ekran görüntülerini çeker. Yalnız yerel bir uygulama ve seed ile kurulmuş
// veritabanına karşı çalışır; gerçek mağaza verisi kullanılmaz. Çıktı docs/kilavuz/ekran klasörüne yazılır.
// Önce scripts/kilavuz-veri.ts örnek veriyi yükler (var olanı yinelemez, eksik kasa stokunu tamamlar), sonra her
// ekranın yüklenmesini bekler: iskelet ya da «Yükleniyor...» kalmadan görüntü alınır; sayfa animasyonları
// Playwright'ın animations: 'disabled' seçeneğiyle bitirilir.
// Çalıştırma (.env dosyası ile, uygulama ayakta iken):
//   node --env-file-if-exists=.env ./node_modules/ts-node/dist/bin.js --compiler-options '{"module":"CommonJS"}' scripts/kilavuz-ekran.ts
import * as fs from 'node:fs';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { ORNEK_SKU_ONEKI } from './kilavuz-ornek-urunler';

const DEPO_KOKU = path.resolve(__dirname, '..');
const ORNEK_VERI_BETIGI = path.join(DEPO_KOKU, 'scripts', 'kilavuz-veri.ts');
const SEED_KIRACI_KODU = 'DIDIM-001';
// Kasa ekranında sepete konan örnek ürünlerin barkodu sayısı.
const KASA_SEPET_ADEDI = 3;
const TABAN_ADRES = process.env.KILAVUZ_TABAN_ADRES ?? 'http://localhost:3000';
const E_POSTA = process.env.KILAVUZ_E_POSTA ?? 'admin@didimkiyi.com';
const SIFRE = process.env.KILAVUZ_SIFRE ?? process.env.ADMIN_SEED_PASSWORD;
// Bir ekran bu süre içinde yüklenmezse betik o ekranın adıyla durur; iskelet görüntüsü kaydedilmez.
const YUKLEME_ZAMAN_ASIMI_MS = Number(process.env.KILAVUZ_YUKLEME_ZAMAN_ASIMI_MS ?? 30000);

// Kılavuz içindekiler sayfasındaki (docs/kilavuz/README.md) her ekran: dosya adı ve adres.
const EKRANLAR: Array<{ dosya: string; adres: string }> = [
  { dosya: 'genel-bakis', adres: '/' },
  { dosya: 'kasa', adres: '/pos' },
  { dosya: 'kasa-paneli', adres: '/pos/dashboard' },
  { dosya: 'yazar-kasa', adres: '/fiscal' },
  { dosya: 'satis-gecmisi', adres: '/sales' },
  { dosya: 'gun-sonu-raporu', adres: '/pos/z-report' },
  { dosya: 'musteriler', adres: '/customers' },
  { dosya: 'fiyat-listeleri', adres: '/price-lists' },
  { dosya: 'hediye-kartlari', adres: '/gift-cards' },
  { dosya: 'kampanyalar', adres: '/campaigns' },
  { dosya: 'perakende-paneli', adres: '/retail-dashboard' },
  { dosya: 'urunler', adres: '/products' },
  { dosya: 'ice-aktarma', adres: '/import' },
  { dosya: 'barkod-ve-etiket', adres: '/labels' },
  { dosya: 'stok', adres: '/stock-control' },
  { dosya: 'mal-kabul', adres: '/goods-receipts' },
  { dosya: 'transferler', adres: '/transfers' },
  { dosya: 'sayim', adres: '/counts' },
  { dosya: 'ikmal', adres: '/replenishment' },
  { dosya: 'mobil-terminal', adres: '/mobile' },
  { dosya: 'mobil-mal-kabul', adres: '/mobile/receive' },
  { dosya: 'mobil-raf-transferi', adres: '/mobile/transfer' },
  { dosya: 'mobil-sayim', adres: '/mobile/count' },
  { dosya: 'mobil-bekleyen-taslaklar', adres: '/mobile/drafts' },
  { dosya: 'mobil-urun-sorgu', adres: '/mobile/lookup' },
  { dosya: 'satin-alma', adres: '/purchase-orders' },
  { dosya: 'tedarikciler', adres: '/suppliers' },
  { dosya: 'tedarikci-iadeleri', adres: '/supplier-returns' },
  { dosya: 'faturalar', adres: '/invoices' },
  { dosya: 'raporlar', adres: '/reports' },
  { dosya: 'bildirimler', adres: '/notifications' },
  { dosya: 'kullanicilar', adres: '/users' },
  { dosya: 'rol-yetkileri', adres: '/users/roles' },
  { dosya: 'ayarlar', adres: '/settings' },
  { dosya: 'denetim-kayitlari', adres: '/audit-logs' },
  { dosya: 'kasa-test-laboratuvari', adres: '/pos/test-lab' },
];

// Kasa ekranını dolu gösterir: oturum kapalıysa bir kasa oturumu açar (yalnız bu bir satır yazılır), sonra örnek
// ürünleri barkodla sepete okutur. Sepet tarayıcıda kalır; satış tamamlanmaz ve veritabanına satır yazılmaz.
// Oturum zaten açıksa dokunulmaz, böylece ikinci çalıştırma yeni oturum açmaz.
async function kasaHazirla(sayfa: Page, veritabani: PrismaClient): Promise<void> {
  // Kasa ekranı oturum durumunu istekle alır; ilk çizimde durum «kapalı» görünür. İstekler bitmeden düğmeye bakılmaz.
  await sayfa.waitForLoadState('networkidle', { timeout: YUKLEME_ZAMAN_ASIMI_MS });
  const oturumAcDugmesi = sayfa.getByRole('button', { name: 'Kasa Oturumunu Aç', exact: true });
  if ((await oturumAcDugmesi.count()) > 0) {
    await oturumAcDugmesi.click();
    await sayfa.getByLabel('Açılış Nakit Parası (₺)').fill('500');
    await sayfa.getByRole('button', { name: 'Kasa Oturumunu Başlat', exact: true }).click();
    await oturumAcDugmesi.waitFor({ state: 'detached', timeout: YUKLEME_ZAMAN_ASIMI_MS });
  }

  const barkodlar = await veritabani.barcode.findMany({
    where: { tenant: { code: SEED_KIRACI_KODU }, variant: { product: { isDeleted: false, mainSku: { startsWith: ORNEK_SKU_ONEKI } } } },
    orderBy: { code: 'asc' },
    take: KASA_SEPET_ADEDI,
    select: { code: true },
  });
  if (barkodlar.length < KASA_SEPET_ADEDI) {
    throw new Error(`Kasa sepeti için ${KASA_SEPET_ADEDI} barkod gerekli; ${barkodlar.length} bulundu. Örnek veri yüklenmemiş olabilir.`);
  }
  const barkodGirisi = sayfa.locator('[data-scanner-capture="true"]');
  for (const { code } of barkodlar) {
    await barkodGirisi.fill(code);
    await barkodGirisi.press('Enter');
    await sayfa.getByText(`Barkod: ${code}`).first().waitFor({ timeout: YUKLEME_ZAMAN_ASIMI_MS });
  }
  // Son «sepete eklendi» bildirimi üst sağdaki düğmelerin üstüne biner; kapanana kadar beklenir.
  await sayfa.getByText('sepete eklendi').first().waitFor({ state: 'detached', timeout: YUKLEME_ZAMAN_ASIMI_MS });
}

async function main(): Promise<void> {
  if (!SIFRE) {
    throw new Error('KILAVUZ_SIFRE ya da ADMIN_SEED_PASSWORD tanımlı değil. Seed ile kurulmuş yerel bir veritabanı gerekir.');
  }
  const cikti = path.resolve(__dirname, '..', 'docs', 'kilavuz', 'ekran');
  fs.mkdirSync(cikti, { recursive: true });

  // Örnek veri ekranları dolu gösterir; yükleyici idempotenttir, veri varsa hiçbir şey yazmaz. Başarısız olursa
  // boş ekranlı görüntü kaydedilmesin diye betik burada durur.
  execFileSync(process.execPath, ['./node_modules/vite-node/dist/cli.mjs', '--config', 'vitest.config.ts', ORNEK_VERI_BETIGI], {
    cwd: DEPO_KOKU,
    stdio: 'inherit',
  });

  const veritabani = new PrismaClient();
  // Bayrak, girişin döndürdüğü kullanıcı kimliğiyle kapatılır; e-posta aynı olan başka mağazalara dokunulmaz.
  let kullaniciKimligi: string | null = null;
  let bayragiGeriAl = false;
  const tarayici = await chromium.launch();
  try {
    const baglam = await tarayici.newContext({
      baseURL: TABAN_ADRES,
      viewport: { width: 1280, height: 800 },
      locale: 'tr-TR',
    });

    const giris = await baglam.request.post('/api/auth/login', { data: { email: E_POSTA, password: SIFRE } });
    if (!giris.ok()) {
      throw new Error(`Giriş başarısız (HTTP ${giris.status()}). Uygulama ayakta mı ve seed çalıştı mı?`);
    }
    // Seed ile açılan hesap ilk girişte şifre değiştirir. Kılavuz görüntüsü için bayrak geçici olarak
    // kapatılır ve iş bitince eski değerine döndürülür; şifre hiç değişmez.
    const girisKullanicisi = (await giris.json()).user;
    kullaniciKimligi = girisKullanicisi.id;
    // Kasa oturumu açan betik yalnız seed kiracısının yerel veritabanında çalışır; giriş başka bir kiracıya aitse durur.
    const kullanici = await veritabani.user.findUnique({ where: { id: girisKullanicisi.id }, select: { tenantId: true } });
    const kiraci = kullanici ? await veritabani.tenant.findUnique({ where: { id: kullanici.tenantId }, select: { code: true } }) : null;
    if (kiraci?.code !== SEED_KIRACI_KODU) {
      throw new Error(`Giriş yapılan kullanıcı ${SEED_KIRACI_KODU} kiracısında değil; kasa oturumu açılmadı.`);
    }
    if (girisKullanicisi.mustChangePassword === true) {
      bayragiGeriAl = true;
      await veritabani.user.update({ where: { id: girisKullanicisi.id }, data: { mustChangePassword: false } });
      const yeniden = await baglam.request.post('/api/auth/login', { data: { email: E_POSTA, password: SIFRE } });
      if (!yeniden.ok() || (await yeniden.json()).user.mustChangePassword === true) {
        throw new Error('Giriş yenilenemedi; şifre değiştirme bayrağı hâlâ açık.');
      }
    }

    const sayfa = await baglam.newPage();
    for (const ekran of EKRANLAR) {
      const yanit = await sayfa.goto(ekran.adres, { waitUntil: 'networkidle' });
      if (!yanit || !yanit.ok()) {
        throw new Error(`${ekran.adres} açılmadı (HTTP ${yanit?.status() ?? 'yok'}).`);
      }
      const yol = new URL(sayfa.url()).pathname;
      if (yol !== ekran.adres) {
        throw new Error(`${ekran.adres} ${yol} adresine yönlendirdi; oturum geçerli değil.`);
      }
      // Yükleme iskeleti (Skeleton: animate-pulse bg-slate-200) ya da «Yükleniyor...» paneli kalkana kadar beklenir.
      await sayfa
        .waitForFunction(
          () =>
            document.querySelector('.animate-pulse.bg-slate-200') === null &&
            !document.body.innerText.includes('Yükleniyor'),
          undefined,
          { timeout: YUKLEME_ZAMAN_ASIMI_MS },
        )
        .catch(() => {
          throw new Error(`${ekran.adres} ${YUKLEME_ZAMAN_ASIMI_MS} ms içinde yüklenmedi; yükleme iskeleti kaldı.`);
        });
      if (ekran.adres === '/pos') {
        await kasaHazirla(sayfa, veritabani);
      }
      // Geliştirme sunucusunun köşedeki göstergesi kılavuz görüntüsüne girmesin.
      await sayfa.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
      const dosya = path.join(cikti, `${ekran.dosya}.png`);
      await sayfa.screenshot({ path: dosya, animations: 'disabled' });
      console.log(`${ekran.adres} -> ${path.relative(process.cwd(), dosya)}`);
    }
  } finally {
    // Bayrak önce geri alınır; tarayıcının kapanması bu adımı atlatamaz.
    try {
      if (bayragiGeriAl && kullaniciKimligi) {
        await veritabani.user.update({ where: { id: kullaniciKimligi }, data: { mustChangePassword: true } });
      }
    } finally {
      await tarayici.close();
      await veritabani.$disconnect();
    }
  }
}

main().catch((hata: unknown) => {
  console.error(hata);
  process.exit(1);
});
