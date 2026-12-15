# Depostok

Depo ve stok yönetimi uygulaması: çoklu kiracı (firma, şube, depo), stok hareketleri, satın alma ve mal kabul, sayım, fatura eşleştirme, mağaza kasası (POS) ve kampanyalar.

## Proje durumu ve kararlar

Hedef bir mağaza pilotu. Geliştirme `development` dalında yürür.

Verilen ürün ve yön kararları, tarih ve gerekçeleriyle [docs/KARARLAR.md](docs/KARARLAR.md) dosyasındadır. Yeni bir karar, onu uygulayan ya da kaydeden değişiklikle birlikte oraya yazılır.

`development` dalında henüz olmayanlar:

- Canlı ortam kurulumu (sunucu, yedek, izleme)
- Kasada nakit giriş-çıkışı, gün sonu (Z) raporu (yazar kasanın Z raporu **Yazar Kasa** ekranındadır), müşteri, fiyat listesi, hediye kartı ve sadakat ekranları

## Fatura eşleştirme

**Faturalar** ekranındaki fatura kayıt sihirbazı (`/invoices`, **Yeni Fatura Kaydet**) kalemleri seçilen mal kabulden doldurur: fatura miktarı, birim fiyat, satır iskontosu (₺) ve KDV oranı. Satır iskontosu siparişin satır iskontosundan gelir; mal kabul siparişin bir kısmını kapsıyorsa kabul edilen miktara düşen payı yazılır (100 ₺ iskontolu 10 adetlik satırın 5 adedi için 50 ₺). Değerler faturada yazana göre değiştirilir; kaydedince eşleştirme faturayı sipariş ve mal kabulle karşılaştırır.

İskontosu olmayan satırda iskonto kutusu kapalıdır; yerinde **İskonto ekle** düğmesi durur ve basınca kutu açılır, imleç kutuya geçer. Siparişten iskonto gelen satırda kutu baştan açıktır.

- Karar (14 Aralık 2026): iskonto siparişten gelir ama değiştirilebilir. Gerekçe: iskontolu siparişin ekrandan girilen faturası hep fiyat farkı veriyordu ve tedarikçinin faturası siparişten farklı olabilir.
- Karar (14 Aralık 2026): satır iskontosu sürekli açık bir kutu değil, basınca açılan bir düğmedir; siparişten iskonto gelen satırda kutu açık gelir. Gerekçe: iskonto her satırda boş bir kutu olarak durmasın, gerektiğinde girilsin; siparişten gelen iskonto ise gizlenmesin.

**Faturalar** ekranında (`/invoices`) bir faturaya tıklayınca ayrıntı paneli açılır: toplam fark ve KDV farkı, her kalemde faturadaki ve beklenen miktar, birim fiyat, iskonto, KDV oranı ve satır toplamı, farklı hücreler ve farkın türü. Faturadaki miktar beklenenden farklıysa iskonto hücresi, o miktar için anlaşılan iskontoyu da yazar ve buna göre işaretlenir. Daha eski bir eşleştirme kaydında beklenen iskonto görünmez.

Fark çıkan fatura aynı panelden kapatılır: gerekçe yazılır ve **Farkı onayla** ya da **Reddet** denir. Panel faturayı gireni, karar vereni, zamanı ve gerekçeyi gösterir; karar denetim kaydına da yazılır ve değiştirilemez. Onaylanan ve reddedilen fatura ana sayfadaki fatura hatası sayısından düşer (sayı en geç 15 saniye içinde güncellenir).

- Karar vermek `INVOICE_APPROVE` yetkisi ister (ekranda "Fatura farkını onaylama ve reddetme"); Yönetici ve Müdür rolünde açık başlar. Faturayı giren kişi kendi faturasının farkını da onaylayabilir. **Faturalar** ekranını bu yetki ya da fatura eşleştirme yetkisi (`INVOICE_MATCH_MANAGE`) açar; fatura girmek ve eşleştirmek yalnızca ikincisiyle olur.
- Gerekçe hem onayda hem retde zorunludur.
- **Yeniden Eşleştir** yalnızca henüz eşleştirilmemiş (**İnceleme Bekliyor**) faturada görünür.
- Reddetme yalnızca depostok'taki kaydı kapatır; tedarikçiye ya da e-Fatura sistemine bir şey göndermez. Onaylanan fark stok maliyetine yansımaz.

### Yanlış girilen faturayı düzeltme ve iptal

Eşleşmemiş (İnceleme Bekliyor) ya da fark çıkmış faturanın ayrıntı panelinde, fatura eşleştirme yetkisi (`INVOICE_MATCH_MANAGE`) olan kullanıcı iki şey yapabilir:

- **Faturayı düzelt:** sihirbaz kayıtlı değerlerle açılır (fatura no, tarih, miktar, birim fiyat, satır iskontosu, KDV oranı). Kaydedince toplamlar yeniden hesaplanır ve fatura aynı işlemde yeniden eşleştirilir; eski ve yeni değerler denetim kaydına yazılır. Tedarikçi ve mal kabul değiştirilemez, kalem eklenip çıkarılamaz.
- **İptal et:** gerekçe ister. Fatura **İptal Edildi** durumuna geçer, ana sayfadaki fatura hata sayacından düşer ve aynı tedarikçi için aynı numara yeniden girilebilir.

Eşleşmiş, onaylanmış, reddedilmiş ve iptal edilmiş faturada bu düğmeler yoktur. Yeni fatura girerken seçilen mal kabulün reddedilmiş ya da iptal edilmiş faturası varsa sihirbaz bunu gösterir ve yeni faturayı onun yerine geçen fatura olarak bağlar; mal kabulün başka bir faturası varsa uyarır.

Bu seçimlerin tarihi ve gerekçesi [docs/KARARLAR.md](docs/KARARLAR.md) dosyasındadır.

## Gereksinimler

- Node.js 22 (`.nvmrc` ve `.node-version` dosyaları 22 sürümünü sabitler)
- Docker ve Docker Compose
- Git

## Tek komutla yerel kurulum

```bash
npm run setup
```

Bu komut sırasıyla:

1. Node sürümünü ve Docker'ı kontrol eder.
2. `.env` yoksa `.env.example` dosyasını kopyalar ve şifre ile sırları rastgele üretir. `.env` git'e eklenmez.
3. PostgreSQL 16'yı Docker Compose ile başlatır ve hazır olmasını bekler.
4. Bağımlılıkları kurar (`npm ci`).
5. Migration'ları uygular (`prisma migrate deploy`), çalışma zamanı veritabanı rolünü hazırlar ve başlangıç verisini yükler.

Kurulumdan sonra uygulamayı başlatın:

```bash
npm run dev
```

Tarayıcıdan `http://localhost:3000` adresine gidin. Yönetici e-postası `admin@didimkiyi.com`'dur; ilk şifre `.env` dosyasındaki `ADMIN_SEED_PASSWORD` değeridir ve ilk girişte değiştirmeniz istenir. Seed'i tekrar çalıştırmak seçtiğiniz şifreyi geri almaz.

Elle kurulum yapmak isterseniz `.env.example` dosyasındaki değişkenleri doldurun ve `docker compose up -d postgres`, `npx prisma migrate deploy`, `node scripts/provision_runtime_user.js`, `npx prisma db seed` komutlarını sırayla çalıştırın.

## Seed olmadan mağaza kurulumu

Gerçek bir mağaza için örnek veri yüklemeden kurulum:

1. `.env` dosyasını hazırlayın (`.env.example`). `SETUP_TOKEN` için en az 16 karakterlik rastgele bir değer yazın.
2. `npx prisma migrate deploy` ve `node scripts/provision_runtime_user.js` çalıştırın; `db seed` çalıştırmayın.
3. Uygulamayı başlatıp `http://localhost:3000/setup` adresini açın. Mağaza adı, yönetici hesabı ve kurulum anahtarı istenir. Bu sayfa yalnızca veritabanında hiç mağaza yokken çalışır.
4. Açılan **Kurulum sihirbazı** (`/onboarding`) sırayla firma, şube, depo, raf, kasa, kullanıcı ve yönetici PIN'i, ürünler ve açılış stoğunu tamamlatır. Tanımlar sonradan **Ayarlar** ekranından değiştirilir.

## Ekranda tutar girişi

Ürün alış/satış fiyatı, satın alma siparişinin birim maliyeti ve satır iskontosu, faturanın birim fiyatı ve satır iskontosu, tedarikçi iadesinin ve mobil mal kabulün birim maliyeti, kasadaki satır ve sepet indirimi, alınan nakit, karma ödemenin nakit ve kart kısmı, hediye kartından çekilecek tutar ve kullanılacak puan, kasa nakit giriş/çıkış tutarı, kasa oturumu açılırken yazılan açılış nakdi, gün sonu kapanışında sayılan kasa nakdi, verilen hediye kartının tutarı, fiyat listesi fiyatı, toplu fiyat güncellemenin değeri, **Yazar Kasa** ekranında elle girilen Z çıktısının satış toplamı, nakit ve kart tutarı ve **Ayarlar** ekranındaki kasa farkı eşiği kutuları tutarı yazıldığı gibi okur (`parseMoneyInput`, `src/lib/utils/currency-parser.ts`). Bu kutular sayı kutusu değil metin kutusudur: İngilizce ayarlı bir tarayıcıdaki sayı kutusu virgülü binlik ayırıcı sayar ve `152,50` yazılınca 15250 kaydeder.

- Kuruş virgülle ya da noktayla, en çok iki haneyle yazılır: `152,50`, `152.50` ve `152` kabul edilir.
- Binlik ayırıcılı ya da başka biçimdeki tutar (`1.234,50`, `1,234.50`, `1.000`, `1,000`) kaydedilmez; ekran örnekli bir uyarı gösterir. Bin lira `1000` diye yazılır. Satır indiriminde kutu kırmızı çerçevelenir; kutu düzelene kadar ödeme penceresi açılmaz, satış tamamlanmaz ve beklemeye alınmaz. Kasadaki ödeme kutularında (karma ödemenin kısımları, hediye kartından çekilecek tutar, puan) kutu kırmızı çerçevelenir ve satış tamamlanmaz; açılış nakdinde kutu kırmızı çerçevelenir ve kasa oturumu açılmaz; gün sonu sayımında kutu kırmızı çerçevelenir ve kasa kapanmaz, +500 ve +1000 düğmeleri de yazılanı değiştirmez; toplu fiyat güncellemesi önizlenmez.
- Siparişin birim maliyeti ve faturanın birim fiyatı virgülden sonra dört haneye kadar kuruş altı fiyat da alır (`2,125`); satırın KDV'si ve toplamı yazılan fiyattan hesaplanır. Noktadan sonra yine en çok iki hane yazılır. Bu iki kutuda `1,000` bin değil 1 ₺ okunur; bin lira burada da `1000` diye yazılır.
- Boş satır indirimi, satır iskontosu, karma ödeme kısmı, hediye kartından çekilecek tutar, puan, açılış nakdi ve gün sonu sayım kutusu 0 sayılır; boş fiyat, maliyet, Z tutarı ya da kasa farkı eşiği kutusu kaydedilmez.
- Karar (15 Aralık 2026): gün sonu sayım kutusu da bu kurala bağlandı. Gerekçe: kutu `1.000` sayımını 1 ₺ okuyordu ve fark yönetici onayıyla kapanınca kasa 999 ₺ eksik kaydediliyordu. Ayrıntı: [karar kaydı](docs/KARARLAR.md).

## Dosyadan içe aktarma

**İçe Aktarma** ekranı (`/import`) Excel (`.xlsx`) ve CSV (UTF-8 ya da Windows-1254; `;`, `,` veya sekme ayraçlı) okur. Dosya önce önizlenir; hatalı satır varsa hiçbir kayıt yazılmaz.

- **Ürünler:** bir satır bir çeşittir (ürün kodu, beden, renk). Aynı dosyayı yeniden yüklemek çift kayıt açmaz; değişen ad, marka, kategori, KDV ve fiyatlar güncellenir. Boş barkoda mağaza içi bir EAN-13 verilir. Ürün oluşturma, ürün güncelleme ve fiyat güncelleme yetkileri gerekir.
- **Açılış stoğu:** indirilen sayım listesine adetler yazılıp yüklenir. Yalnızca hareketi ve stoğu olmayan raf-ürün çiftine yazılır; sonrası sayım veya stok düzeltmeyle yapılır. Stok düzeltme yetkisi gerekir.

## Tablolardan CSV dışa aktarma

Tabloların **CSV Dışa Aktar** düğmesi tabloda o an listelenen satırları, **Stok Değerleme CSV İndir** ise stok değerlemesini, Türkçe ayarlı bir bilgisayardaki Excel'in çift tıklayınca sütunlara ayırdığı biçimde yazar (`src/lib/csv.ts`):

- Hücreler noktalı virgülle (`;`) ayrılır; dosya UTF-8 (BOM'lu) olduğu için Türkçe harfler doğru görünür.
- Ondalıklar virgülle yazılır (`499,9`), Excel bunları sayı olarak okur.
- Sıfırla başlayan ya da 12 ve daha çok haneli rakam dizileri (barkod, telefon) `="0012345678905"` olarak yazılır. Excel bunları yazıldığı gibi metin gösterir; `8,69732E+12` yapmaz, baştaki sıfırı silmez. LibreOffice'te açarken **Formülleri değerlendir** (Evaluate formulas) işaretlenmezse bu hücreler `="…"` olarak görünür.
- `=`, `+`, `-`, `@`, sekme ya da satır sonu ile başlayan metnin başına kesme işareti (`'`) eklenir; Excel bu metni formül olarak çalıştırmaz, kesme işareti hücrede görünür. Metnin içinde virgül, noktalı virgül ya da satır sonundan hemen sonra gelen `=`, `+`, `-` ve `@` önüne de kesme işareti konur: dosyayı başka bir ayraçla okuyan bir program metni orada bölse bile yeni hücre formül olmaz.
- Sayılar ve tek başına `-` kesme işareti almaz. Tırnak işaretleri ikilenir, metin kendi hücresinde kalır.

Ayracı virgül olan (ör. İngilizce ayarlı) bir Excel dosyayı tek sütunda açar; orada dosya **Veri** sekmesinden metin/CSV olarak alınır ve ayraç olarak `;` seçilir.

İçe aktarma şablonlarının CSV'si de `;` ayraçlıdır ve aynı kaçışla yazılır, ama barkodları `="…"` ile sarmaz. Barkodların metin kalması için şablonun Excel (`.xlsx`) sürümü vardır. İçe aktarma, metnin başında `=`, `+`, `-` ve `@` önündeki kesme işaretini yeniden siler.

## Ortam değişkenleri

| Değişken | Açıklama |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` | Docker Compose'daki PostgreSQL ayarları |
| `DATABASE_URL` | Migration, seed ve yönetim betikleri için süper kullanıcı bağlantısı |
| `APP_DB_USERNAME`, `APP_DB_PASSWORD` | Çalışma zamanı rolünün hesabı |
| `RUNTIME_DATABASE_URL` | Uygulamanın çalışırken kullandığı bağlantı; boşsa uygulama açılmaz |
| `JWT_SECRET` | Oturum belirteçlerinin imza anahtarı. Yerleşik bir yedek anahtar yoktur; boşsa ya da `CHANGE_ME` ise uygulama açılmaz |
| `SETUP_TOKEN` | Boş veritabanında `/setup` sayfasının istediği anahtar (en az 16 karakter); boşsa ilk kurulum sayfası kapalıdır |
| `ADMIN_SEED_PASSWORD` | Başlangıç yönetici kullanıcısının ilk şifresi |
| `HUGIN_SOFTWARE_ID` | Yazar kasa bağlantısı: yazılım sahibinin vergi numarası |
| `HUGIN_HARDWARE_ID` | Yazar kasa bağlantısı: uygulamanın çalıştığı sunucuyu tanıtan sabit değer |
| `HUGIN_TSM_TOKEN` | Yazar kasa bağlantısı: Hugin destek ekibinin verdiği anahtar |
| `HUGIN_GATEWAY_URL`, `HUGIN_TIMEOUT_MS` | İsteğe bağlı: TSM Gateway adresi ve yanıt bekleme süresi |
| `NILVERA_API_KEY`, `NILVERA_SERIES` | e-Arşiv faturası: Nilvera API anahtarı ve portalda tanımlı fatura serisi |
| `NILVERA_API_URL` | İsteğe bağlı: deneme için `https://apitest.nilvera.com/earchive`; boşsa canlı adres |
| `NILVERA_TIMEOUT_MS` | İsteğe bağlı: Nilvera yanıtını bekleme süresi, milisaniye (varsayılan 30000) |
| `EINVOICE_PROVIDER` | İsteğe bağlı: e-Arşiv entegratörü; şimdilik yalnız `nilvera` (varsayılan) |
| `TRUSTED_PROXY_HOPS` | Uygulamanın önündeki kendi ters vekil sunucularınızın sayısı. Boşsa `X-Forwarded-For` yok sayılır ve giriş denemesi sınırı yalnızca hesaba göre işler |

Kurulum betikleri, seed ve testler veritabanı şifresini kodda tutmaz; eksik bir değişken adıyla birlikte hata verir.

## Akıllı stok uyarıları

Stok uyarıları `GET /api/v1/stock/alerts` çağrıldığında (stok ekranı açıldığında) hesaplanır. Aynı çağrı bildirimleri de yazar; arka planda çalışan bir zamanlayıcı yoktur.

- **Kritik stok:** satılabilir stok ürünün kritik seviyesinde veya altındaysa.
- **Yeniden sipariş:** stok kritik seviyenin üstünde, ama açık satın alma siparişiyle toplamı yeniden sipariş noktasında veya altındaysa. Nokta, günlük ortalama çıkış × 7 gün + kritik seviyedir. Önerilen miktar toplamı noktanın bir haftalık çıkış üstüne çıkarır.
- **Çıkış hızı:** son 30 günün satış, tedarikçi iadesi ve imha hareketleri. Depodan mağazaya taşıma sayılmaz.
- **Bildirim:** uyarı sürdüğü sürece varyant ve uyarı türü başına bir kez yazılır. Stok düzeldikten sonraki ilk hesaplamada anahtar boşaltılır ve yeni düşüş yeniden bildirilir.

Bu davranışlardaki seçimlerin tarihi ve gerekçesi [docs/KARARLAR.md](docs/KARARLAR.md) dosyasındadır.

## Mobil mal kabul

**Mobil Mal Kabul** ekranı (`/mobile/receive`) irsaliyeyi telefondan kaydeder. Siparişsiz kabulde tedarikçi, depo ve irsaliye numarası seçilir, ürünler barkodla okutulur; aynı barkod yeniden okutulunca o kalemin adedi artar.

- Okutulan kalem ürünün adını, çeşidin SKU'sunu ve birim maliyetini gösterir. Maliyet görme yetkisi (`COST_VIEW`) olan kullanıcıda birim maliyet çeşidin maliyet fiyatıyla, o yoksa ürünün alış fiyatıyla dolar ve değiştirilebilir.
- Bu yetkisi olmayan kullanıcıda ve kayıtlı maliyeti olmayan üründe kutu boş gelir; birim maliyet irsaliyeden yazılır. Birim maliyeti boş kalem varken kabul kesinleşmez; boş maliyetin yerine 0 yazılmaz.
- Birim maliyet virgülle ya da noktayla, en çok iki ondalıkla yazılır (`152,50`). Binlik ayraçlı (`1.234,50`) ya da başka biçimde yazılan değer kabul edilmez ve kalem hatalı sayılır.
- Siparişten gelen kalemin birim maliyeti siparişteki fiyattır ve ekranda değiştirilmez.

## Mobil el terminali

- **Raf transferi (`/mobile/transfer`):** kaynak raf, ürün ve adet, sonra hedef raf okutulur; onayda stok hareketi yazılır ve ekran hareket numarasını gösterir. Raf barkoduyla ya da koduyla bulunur (büyük-küçük harf fark etmez); aynı raf kodu birden çok depoda varsa rafın barkodu okutulmalıdır. Ürün barkoduyla ya da varyant stok koduyla bulunur. Hareket türü depoların türünden gelir (depodan mağazaya, mağazadan depoya ya da raflar arası); masaüstü transfer sihirbazı da aynı kuralı kullanır. Aynı onay yeniden gönderilirse stok bir kez taşınır. `STOCK_TRANSFER` yetkisi gerekir.
- **Sayım (`/mobile/count`):** devam eden bir sayım oturumu ve o oturumun deposundan bir raf seçilir, sonra ürünler okutulur. Her okutma sunucudaki raf taslağına yazılır; tanınmayan barkod reddedilir. **Geri Al** sunucudaki son okutmayı geri alır. **Rafı Kaydet** okutmaları oturumun o raftaki satırlarına ekler: sayılan miktar okutma kadar artar, satırın beklenen miktarı kaydetme anındaki raf stoğu olur, oturum listesinde olmayan ürün için yeni satır açılır. Stok, sayım masaüstünde tamamlanıp onaylandığında düzelir. Kaydedilmemiş raf, aynı kişi aynı rafı yeniden açtığında kaldığı yerden sürer. Okutma ve kaydetme `COUNT_SCAN` yetkisi ister.
- Kaydedilen okutmalar toplanır: aynı raf iki kez ya da iki kişi tarafından kaydedilirse sayılanlar eklenir. Masaüstü sayım ekranında bir satıra yazılan miktar ise o satırın toplamının yerine geçer.
- **Bekleyen taslaklar (`/mobile/drafts`):** kaydedilmemiş sayım taslağı buradan da sayıma işlenir. Bir sayım oturumuna bağlı olmayan eski sayım taslakları işlenemez; silinip Mobil Sayım ekranında yeniden okutulur. Oturumu artık devam etmeyen taslak işlenmez ve listede kalır.

## Yetki ve satır düzeyi güvenlik

- Uygulama `RUNTIME_DATABASE_URL` ile `didim_app_user` rolüne bağlanır. Satır düzeyi güvenlik `tenantId` sütunu olan tabloları kapsar: bu tablolarda her sorgu oturumdaki kiracıyla sınırlanır ve kiracı bilinmiyorsa hiçbir satır dönmez. `tenantId` sütunu olmayan `Tenant`, `Permission`, `RolePermission`, `UserRole`, `UserPermission`, `UserLocationAccess`, `ProductImage`, `PriceListItem`, `StockRequestItem` ve `PosTestResult` tablolarında RLS yoktur; bunlarda kiracı ayrımı uygulama koduna bağlıdır. Göçler ve seed `DATABASE_URL` ile çalışır; bu hesap süper kullanıcı olmalıdır.
- PostgreSQL yabancı anahtarı RLS'i atlayarak denetler: başka kiracının bir kimliği yazılırsa veritabanı kabul eder. Bu yüzden istekten gelip bir yabancı anahtara yazılan her kimlik (müşteri, şube, depo, raf, varyant, tedarikçi, sipariş, mal kabul vb.) yazmadan önce oturumdaki kiracıda aranır; yoksa istek reddedilir (çoğunlukla 404) ve hiçbir satır yazılmaz. Servisler bunun için `src/lib/tenant-references.ts` içindeki `requireTenantRows` işlevini kullanır; yeni bir yazma ucu da kullanmalıdır.
- RLS'i olmayan alt tablolara yalnızca ana kayıt üzerinden yazılır: stok talebi onayı yalnızca o talebin kalemlerini değiştirir. Mal kabul satırındaki sipariş kalemi mal kabulün siparişine, fatura satırındaki sipariş ve mal kabul kalemleri faturanın siparişine ve mal kabulüne ait olmalıdır.
- API uçları `src/lib/api.ts` içindeki `apiRoute(izin, ...)` ile tanımlanır. Kullanıcı ve izinleri her istekte veritabanından okunur; pasife alınan kullanıcının oturumu hemen geçersiz olur.
- Varsayılan rol izinleri `src/lib/permissions.ts` dosyasındadır. `npm run db:seed` bunları yalnızca seed ile kurulan örnek mağazaya (`DIDIM-001`) işler; o kurulumda güncellemeden sonra seed'i çalıştırın. `/setup` ile kurulan mağazada seed çalıştırmayın: örnek mağazayı, `admin@didimkiyi.com` hesabını ve örnek ürün ile rafları gerçek veritabanına ekler.
- Yönetici, her rolün yetkilerini Kullanıcılar ekranındaki "Rol yetkileri" sayfasından (`/users/roles`) ekleyip çıkarır. Sayfa `USER_MANAGE` yetkisi ister; değişiklik bir sonraki istekte geçerli olur ve denetim kaydına yazılır. `ADMIN` rolü her yetkiye sahiptir ve değiştirilemez. `/setup` ile kurulan mağazada sonraki sürümlerde eklenen yetkiler rollerde işaretsiz görünür; hangi role verileceğine yönetici karar verir. Sunucunun henüz denetlemediği yetkiler listelenmez. Seed ile kurulan örnek mağazada `db:seed` yeniden çalıştırılırsa çıkarılan varsayılan yetkiler geri eklenir.
  - Karar (13 Aralık 2026): rollerin yetkilerini mağaza yöneticisi belirler. Gerekçe: hangi rolün ne yapabileceği mağazaya göre değişir ve sonradan eklenen bir yetkiyi kimseye sorulmadan bir role vermek doğru değildir.
- POS test laboratuvarının veri yükleme ve sıfırlama uçları canlı ortamda (`NODE_ENV=production`) kapalıdır.

### Mevcut kurulumu güncelleme

`.env` dosyasındaki `RUNTIME_DATABASE_URL` ve `APP_DB_PASSWORD` değerlerini kontrol edin, sonra sırayla `npx prisma migrate deploy` ve `node scripts/provision_runtime_user.js` çalıştırın. Yalnızca seed ile kurulan örnek mağazada ardından `npm run db:seed` çalıştırın; `/setup` ile kurulan mağazada çalıştırmayın.

Kullanıcılar ekranından eklenen kullanıcıların şifresi bir süre veritabanına düz metin olarak yazıldı; bu kullanıcılar giriş yapamıyordu. `npx prisma migrate deploy` bu şifreleri bcrypt özetine çevirir: kullanıcı kendisine verilen şifreyle girer ve ilk girişte yeni şifre belirlemesi istenir. Çevrilecek şifre varsa göç PostgreSQL'in `pgcrypto` eklentisini kullanır; eklenti resmî PostgreSQL imajlarında bulunur, kurulu değilse göç onu kurar ve iş bitince kaldırır. Göçü çalıştıran hesap satır düzeyi güvenliği aşamıyorsa (süper kullanıcı değilse) göç sessizce geçmez, hata verir.

## Yönetici onayı

Yönetici, `ADMIN` rolündeki ya da `RETAIL_MANAGER_OVERRIDE` yetkisi olan kullanıcıdır.

- Eşiği aşan kasa farkında yöneticinin kendi e-postası ve şifresi istenir.
- Kasiyerin indirim sınırını (%10) aşan satışta kasa ekranı yönetici PIN'i ve onay sebebi ister. Onay `POST /api/v1/pos/manager-override` ile alınır, 15 dakika geçerlidir, bir kez ve onaylanan yüzdeye kadar kullanılır.
- PIN ile onayda PIN, kullanıcının `pinHash` alanında bcrypt özeti olarak saklanır. PIN, **Kullanıcılar** ekranından yalnızca yöneticilere atanır (4-8 rakam) ve iki kullanıcı aynı PIN'i alamaz.

## Kasa, müşteri ve gün sonu

- Kasa ekranında: nakit giriş-çıkışı, müşteri seçimi (F7), satır indirimi, hediye kartı ve sadakat puanı ile ödeme.
- Nakit giriş-çıkışı yeni kurulumda `ADMIN` ve `MANAGER` rollerinde açıktır; diğer rollere "Rol yetkileri" sayfasından verilir. Daha önce `/setup` ile kurulmuş mağazada müdür için de bu sayfadan açılır.
  - Karar (14 Aralık 2026): çekmece parası müdürde kalır ve müdür için ek ayar gerekmez; kasiyer bu hareketi kendisi kaydedemez.
- Sadakat puanı: para ile ödenen her 100 ₺ için 1 puan kazanılır, 1 puan 1 ₺ olarak harcanır (`src/lib/loyalty-policy.ts`). İade, o satışta kazanılan puanı oranında geri alır.
- İade, ürün için ödenen tutarı geri verir: satır indirimi ve sepet indiriminin o satıra düşen payı düşülür. Sepet indirimi satırlara tutarları oranında, kuruşu kuruşuna paylaştırılır; aynı satırın parça parça iadelerinin toplamı o satır için ödeneni geçmez. Yazar kasalı kasada gider pusulası ve kart iadesi de bu tutardan yazılır.
- İade tutarı, satışın ödendiği yollara ödedikleri oranda bölünür: nakit payı kasadan ödenir, kart ve havale payı karta ya da hesaba iade edilir, hediye kartından harcanan pay o karta, puanla ödenen pay müşterinin puan hesabına geri yüklenir. Kart ve puan hareketi iadeye bağlı yazılır. Parça parça alınan iadelerde paylar kuruşu kuruşuna toplanır; hiçbir ödeme yoluna ödediğinden fazlası dönmez. İade penceresi, iade tamamlanmadan önce bu dökümü ve müşterinin hesabından düşülecek kazanılmış puanı gösterir.
  - Tamamı kullanılmış hediye kartı yeniden aktif olur. İptal edilmiş ya da süresi dolmuş karta da bakiye yüklenir ama kart kullanılamaz; pencere bunu uyarır.
  - Hediye kartı ve puan satışla aynı işlemde düşülmeden önce alınmış satışlarda geri yüklenecek kart ya da puan hareketi yoktur; pencere bunu yazar.
- İade edilen satışın nakit ödenmiş payı, iadenin alındığı kasanın açık oturumundan "iade ödemesi" hareketi olarak düşülür; o kasada açık oturum yoksa satışın yapıldığı kasanın açık oturumundan düşülür.
- Gün sonu raporu (`/pos/z-report`) oturum özetidir ve yazdırılabilir; mali Z raporu değildir.
- Kasada müşteri seçilince, müşterinin grubuna bağlı etkin fiyat listesindeki fiyat satışa uygulanır; sepet satırında listenin adı görünür. Müşteri kaldırılınca ya da değişince sepet yeniden fiyatlanır; bekletilen satış müşteriyi saklamaz, geri yüklenince o an seçili müşteriye göre fiyatlanır.
  - Liste fiyatı o müşterinin standart fiyatıdır: indirim sayılmaz, fiyat değiştirme yetkisi ya da yönetici onayı istemez. Satış satırında ürünün kendi fiyatı da saklanır ve fiş önizlemesinde normal fiyat olarak görünür.
  - Pasif, tarihi dışında ya da TL dışında tutulan liste ve tarihi dışındaki liste kalemi uygulanmaz. Bir şubeye bağlı grup listesi yalnızca o şubenin kasalarında uygulanır; kasa değişince sepet yeniden fiyatlanır. Bir ürünü grubun birden çok listesi fiyatlıyorsa önceliği yüksek olan, öncelik eşitse en yeni liste geçerlidir.
  - «Tüm müşteriler» (gruba bağlı olmayan) listeler kasada henüz uygulanmaz. Toplu fiyat güncelleme ürünlerin kendi satış fiyatını değiştirir.
- Stok hareketi geri alma, stok ekranındaki hareket geçmişindedir. Satış, iade ve mal kabul hareketleri buradan geri alınmaz.

## Yazar kasa (ÖKC)

> Karar (13 Aralık 2026): cihaz olarak Hugin S1, PC Link (Gateway) bağlantısıyla seçildi; API belgeleri açık ve 20 günlük deneme sunuluyor. Mağaza pilotu bu bağlantıyla birlikte başlar; araştırmaya göre satış yazılımının cihaza bağlı olması zorunlu (VUK 483). Ayrıntı: [karar kaydı](docs/KARARLAR.md).
>
> Karar (14 Aralık 2026): aynı günkü kısmi kart iadesi Z raporundan sonra bankaya gönderilir, çünkü cihaz gün kapanmadan istenen kısmi iadeyi ödemenin tamamının iptaline çeviriyor. Her mali sicil numarası ayrı cihaz kaydıdır, çünkü yeni cihazın fiş ve Z sayaçları baştan başlar.
>
> Karar (14 Aralık 2026): bu bağlantı gerçek cihazda denenmeden kabul edildi, çünkü Hugin test cihazı ve test anahtarı henüz yok; akışlar taklit cihazla denendi. Cihaz gelince 20 deneme satışı, aynı gün kısmi kart iadesi, faturalı tahsilat ve Z raporu denenir; o zamana kadar mağazada yazar kasa bağlamayın.
>
> Karar (14 Aralık 2026): Hediye kartı ve puanla ödeme yazar kasada gizlenmez, cihaza nakit dışı ödeme olarak gönderilir; her ödeme her kasada çalışsın diye. Puanın fişte ödeme mi indirim mi sayılacağı için mali müşavir onayı ve gerçek cihaz denemesi bekliyor.

Desteklenen cihaz Hugin PC Link kullanan yeni nesil yazar kasalardır (ör. Hugin S1). Bağlantı Hugin'in TSM Gateway'i üzerinden kurulur; mağazaya ek program kurulmaz. Sözleşme: <https://api-docs.pclink.hugin.com.tr>.

1. Hugin ile entegrasyon sözleşmesini yapın ve yukarıdaki `HUGIN_*` değişkenlerini doldurun.
2. **Yazar Kasa** ekranında kasaya cihazın mali sicil numarasını girin. O kasanın satışları artık mali fişe bağlanır.

Bu kasada:

- Satış, yazar kasa fişi basana kadar **Fiş Bekliyor** durumundadır ve uygulama ayrıca bilgi fişi basmaz (**Yazar kasaya göndermeden kaydet** kutusuyla kaydedilen satış hariç, aşağıya bakın).
- Nakit, tek kart, hediye kartı ve sadakat puanı ödemesi alınır; hediye kartı ve puan yazar kasaya nakit dışı ödeme (`GIFT_CARD`, `LOYALTY_POINTS`) olarak gider, fişi kesilmeden vazgeçilen satışta bakiyeleri geri yüklenir. Havale yalnız e-Arşiv faturalı satışta kullanılır. KDV oranları tam sayı olmalıdır.
- Cevap gelmeyen bir istek yeniden gönderilmez. Kasiyer önce cihazı sorgular, gerekirse basılı fişin numarasını girer. "Fiş basılmadı" onayını yalnız yönetici verir.
- Yazar kasada iade fişi yoktur: iade için gider pusulası basılır (VKN'li işletme alıcıda bunun yerine alıcının iade faturası numarası girilir), kart parası cihazdan geri gönderilir.
- Aynı gün kartın tamamı iade ediliyorsa banka iptali yapılır. Kısmi kart iadesi bekler ve o günün ya da sonraki bir günün Z raporu uygulamaya kaydedilince gönderilir.
- Gün sonunda Z raporu cihazdan alınır (ya da çıktıdaki toplamlar elle girilir) ve kayıtlı fişlerle karşılaştırılır. Elle girişte Z no yalnız rakamla yazılır (`1000`); `1.000` ya da `1,000` kaydedilmez, ekran örnekli bir uyarı gösterir.
- Yazar kasa değişecekse önce eski cihazdan Z raporu alın ve bekleyen kart iadelerini sonuçlandırın, sonra **Yazar Kasa** ekranına yeni sicil numarasını girin. Eski cihazın fişleri ve Z raporları eski kayıtta kalır; alınmamış günü ekrandan elle girilebilir.

### Yazar kasaya göndermeden kaydetme

> Karar (15 Aralık 2026): bazı satışlar yazar kasayla ve faturayla yapılmıyor; yine de satış sayılıp stoktan düşmeli. Yazar kasa bağlı kasada bu, ödeme penceresinde satış başına işaretlenen **Yazar kasaya göndermeden kaydet** kutusuyla yapılır. Yetkisi olan kendisi yapar (yönetici PIN'i istenmez). Gerekçe: kasiyer ekran değiştirmez, rutin satış beklemez. Ayrıntı: [karar kaydı](docs/KARARLAR.md).

Kutu yalnız yazar kasa bağlı kasada ve **Yazar kasaya göndermeden satış** yetkisi (`RETAIL_SALE_WITHOUT_DEVICE`) olana görünür. Yetki yeni kurulan mağazada yönetici ve mağaza müdüründe açık başlar; `/setup` ile kurulan mağazada ve diğer rollerde **Rol yetkileri** ekranından verilir.

- Kutu işaretliyken satış hemen **Tamamlandı** olur; stok aynı işlemde satış (`SATIS`) hareketiyle düşer. Yazar kasaya hiçbir iş gitmez, **Fiş Bekliyor** olmaz. Kutu boşsa satış eskisi gibi cihaza gider.
- İsteğe bağlı **Belge no**: fiş ya da fatura başka yerde (portal, muhasebe programı, kâğıt) kesildiyse numarası satış kaydına yazılır.
- e-Arşiv ile birlikte seçilemez; sunucu da reddeder. Fatura bu yoldan kesilmez.
- Kasada yazar kasada bekleyen (Fiş Bekliyor) bir satış varken kutulu satış da kaydedilmez; önce bekleyen satış sonuçlandırılır.
- Yetkisiz istek 403 alır; satış ve stok hareketi yazılmaz. Yazar kasası olmayan kasada kutu yoktur ve o kasa hiç değişmez.
- Satış **Satışlar** ekranında «Yazar kasasız» etiketiyle görünür ve süzülebilir; Mağaza Kasa Paneli'nde (`/pos/dashboard`) satış adedi kartında «Yazar kasaya gitmeyen» satırında ayrı sayı ve tutarla yazılır. Gizlenmez.
- Gün sonu raporunda satış toplamına ve beklenen nakde girer (nakit aynı çekmeceye girer); ayrıca «Yazar kasaya gitmeyen satış» satırında sayı ve tutarı yazılır. Z karşılaştırması yalnız cihaz fişlerini topladığı için değişmez.
- Puan kazanımı ve ödeme türleri yazar kasası olmayan kasadaki gibidir. İadesinde yazar kasaya kart iadesi ya da iş gitmez; yazar kasası olmayan kasadaki gibi gider pusulası da basılmaz. Satıştan sonra bilgi fişi, yazar kasası olmayan kasadaki gibi yazdırılabilir.
- Her satış `RETAIL_SALE_COMPLETE_WITHOUT_DEVICE` olarak denetim kaydına yazılır: kim, hangi kasa, tutar, belge no.

Yazar kasasız ikinci kasa da kurulabilir (kod gerekmez): **Ayarlar → Kasa Ekle** ile yeni kasa açılır ve **Yazar Kasa** ekranında ona sicil numarası girilmez. O kasanın satışları o kasanın oturumunda sayılır. Kutu yerine bunu seçmek kasiyerin kasa değiştirmesini ve iki oturumu ayrı saymayı gerektirir.

Yasal not (hukuki yorum değildir): 2026'da fatura sınırı 12.000 TL'dir ve sınırın altındaki satışa yazar kasa fişi yeter. Hiç belge vermemenin cezası ilk tespitte en az 17.000 TL'dir (VUK 353; tutar ikincil bir kaynaktan alındı). Yazar kasa kullanan mağazada satış programının cihaza bağlı olması gerekir (VUK 483); programda kaydedilip cihaza gitmeyen satışın cezası her tespitte 17.000–35.000 TL'dir (VUK mükerrer 355; 13 Aralık 2026 tarihli ÖKC araştırması). Bu kutu 13 Aralık «Pilot, ÖKC bağlantısıyla birlikte başlar» kararını değiştirmez, yalnız onun uyardığı düzeni bir istisna olarak açar. Hangi satışın nasıl belgelenmesi gerektiği mali müşavirle netleşene kadar kutuyu yalnız belgesi başka yerde kesilen ya da fişe gerek olmayan satışlarda kullanın. Soru [Bekleyen kararlar](docs/KARARLAR.md) listesindedir.

### e-Arşiv faturası

> Karar (13 Aralık 2026): faturayı özel entegratör API'siyle depostok keser, yazar kasa yalnız tahsilatı alır. Entegratör şimdilik Nilvera'dır; ayrı test ortamı olduğu için gerçek fatura kesmeden denenebilir. Koşul: sonradan Mysoft'a geçilebilmeli; bunun için aşağıdaki yeni bağlayıcı yeterlidir.
>
> Karar (14 Aralık 2026): e-Fatura'ya kayıtlı alıcıya kasada e-Arşiv kesilmez (ona e-Arşiv düzenlenmemiş sayılır). VKN'li alıcının iadesinde gider pusulası yerine alıcının iade faturası kaydedilir (mali müşavir onayı bekliyor). Deneme şimdilik taklit Nilvera ile kalır. Ayrıntı: [karar kaydı](docs/KARARLAR.md).

Yazar kasalı kasada ödeme ekranında **Fatura istiyor** seçilir. Önce fatura Nilvera'da kesilir, sonra tahsilat yazar kasadan geçirilir; entegratöre ulaşılamazsa satış bekler ve tahsilat yapılmaz. Havale ile satış yalnız faturalı yapılır ve yazar kasadan geçmez. Fişi kesilmeden vazgeçilen satışın faturası iptal edilir. Şirket kaydında vergi numarası bulunmalıdır. Satıştan önce alıcı Nilvera'nın mükellef listesinden sorgulanır; e-Fatura'ya kayıtlıysa satış reddedilir ve faturası Nilvera portalından kesilir.

Başka bir entegratöre geçmek için `src/lib/einvoice/types.ts` içindeki `EInvoiceProvider` arayüzünü uygulayın, yeni sağlayıcıyı `src/lib/einvoice/index.ts` içine ekleyin ve `EINVOICE_PROVIDER` ile seçin. Geçmeden önce **Fiş Bekliyor** durumundaki faturalı satışları sonuçlandırın: bekleyen faturaya yeni entegratörden bakılır. Daha önce kesilen faturalar eski entegratörde kalır.

Yazar kasa bağlantısı gerçek cihazda, Nilvera bağlantısı gerçek hesapla henüz denenmedi; bir kasaya cihaz bağlamadan ya da canlı fatura kesmeden önce Hugin'in test cihazı ve Nilvera'nın test ortamıyla deneyin.

## Veritabanı ve migration'lar

- `prisma/migrations/20260726120000_baseline`: `prisma/schema.prisma` dosyasının tamamı.
- `prisma/migrations/20261213180000_runtime_role_login_lookup`: giriş sırasında e-postadan kiracıyı bulan işlev.
- `prisma/migrations/20260726120100_rls_and_immutability`: satır bazlı güvenlik (RLS) politikaları, çalışma zamanı rolü için yetkiler ve değiştirilemezlik tetikleyicileri (tamamlanmış stok hareketleri, satışlar, mal kabul, tedarikçi iadesi, kapatılmış satın alma siparişleri, eşleşmiş fatura eşleştirme kayıtları, denetim kayıtları).
- `prisma/migrations/20261214090000_matched_snapshot_own_status`: fatura eşleştirme kaydının tetikleyicisi, kaydın korunup korunmayacağına faturanın değil kaydın kendi durumuna bakarak karar verir.
- `prisma/migrations/20261214120000_invoice_approval`: faturayı giren kişi ve onay ya da ret kararı alanları; onaylanmış ya da reddedilmiş fatura ile eşleştirme kaydı değiştirilemez.
- `prisma/migrations/20261214150000_invoice_cancelled_status` ve `20261214150100_invoice_correction`: İptal Edildi durumu, yerine geçilen fatura alanı, iptal edilen faturanın numarasını serbest bırakan kısmi benzersizlik indeksi `InvoiceRecord_live_number_key` (yalnızca migration'da durur; `schema.prisma` bunu ifade edemez, `migrate dev` onun için bir `DROP INDEX` yazarsa o satırı silin) ve iptal edilmiş faturanın değiştirilemezliği.
- `prisma/migrations/20261215120000_hash_plaintext_passwords`: Kullanıcılar ekranının düz metin olarak kaydettiği şifreleri bcrypt özetine çevirir ve o kullanıcılardan ilk girişte yeni şifre ister. `$2` ile başlayan değerleri bcrypt özeti (ya da POS test laboratuvarı kasiyerinin yer tutucusu) sayar ve dokunmaz; `$2` ile başlayan bir düz metin şifre de bu yüzden olduğu gibi kalır.
- `prisma/migrations/20261215150000_count_draft_shelf`: el terminalindeki sayım taslağının bağlı olduğu sayım oturumu ve raf alanları.

Yeni bir şema değişikliği için `npx prisma migrate dev --name <ad>` kullanın. Yeni bir tenant tablosu eklediğinizde RLS politikasını ve gerekiyorsa değiştirilemezlik tetikleyicisini yeni bir migration'a yazın; mevcut RLS migration'ı değiştirmeyin.

### Fatura eşleştirme sonucu

Eşleşti (`MATCHED`) sonucu alan bir faturanın eşleştirme kaydı (`MatchResultSnapshot`) güncellenemez ve silinemez. Onaylanan (`APPROVED`), reddedilen (`REJECTED`) ve iptal edilen (`CANCELLED`) faturada hem eşleştirme kaydı hem faturanın kendisi korunur. `POST /api/v1/invoices/{id}/match` bu dört durumdaki faturayı yeniden eşleştirmez ve 409 yanıtı verir. İstek gövdesinden tolerans almaz; fark ancak gerekçeli onayla kapanır.

`POST /api/v1/invoices/{id}/approve` ve `/reject` gövdede `{ "reason": "..." }` ister ve yalnızca fark durumundaki faturada çalışır. Gövdede isteğe bağlı `matchedAt` (ekranda görülen eşleştirme kaydının zamanı) gönderilirse, fatura o zamandan sonra yeniden eşleşmişse karar 409 ile reddedilir. `PUT /api/v1/invoices/{id}` (düzeltme) ve `POST /api/v1/invoices/{id}/cancel` (gerekçeli iptal) yalnızca eşleşmemiş ya da fark durumundaki faturada çalışır.

### Önceden elle oluşturulmuş veritabanı

Veritabanı migration'lar olmadan (örneğin `prisma db push` ile) oluşturulduysa, verilerine dokunmadan migration takibine alabilirsiniz:

```bash
DATABASE_URL="postgresql://..." npm run db:adopt
```

Betik önce veritabanının `prisma/schema.prisma` ile birebir aynı olduğunu doğrular. Fark varsa durur ve gerekli SQL'i gösterir; bu durumda farkı elle giderin. Eşleşirse bu projeden olmayan eski migration kayıtlarını siler, temel migration'ı uygulanmış olarak işaretler ve RLS migration'ını uygular.

## Komutlar

| Komut | Ne yapar |
| --- | --- |
| `npm run setup` | Yerel kurulum (yukarıya bakın) |
| `npm run dev` | Geliştirme sunucusu |
| `npm run typecheck` | TypeScript tip denetimi |
| `npm run lint` | ESLint |
| `npm run build` | Prisma client üretir ve uygulamayı derler |
| `npm test` | Vitest birim ve entegrasyon testleri (veritabanı gerekir) |
| `npm run test:e2e` | Playwright uçtan uca testleri (uygulama ve veritabanı gerekir) |
| `npm run db:seed` | Örnek mağaza verisini yeniden yükler; `/setup` ile kurulan mağazada çalıştırmayın |

Testler `DATABASE_URL` ve `RUNTIME_DATABASE_URL` değerlerini `.env` dosyasından okur. Testler tek bir veritabanını paylaştığı için sırayla çalışır.

## Sürekli entegrasyon

`.github/workflows/ci.yml` her çekme isteğinde, `main` dalına gönderimde ve elle başlatıldığında şunları çalıştırır: tip denetimi, lint, derleme, PostgreSQL 16 servisine migration ve seed, Vitest. Ayrı bir iş, Playwright uçtan uca testlerini çalıştırır.

## Proje yapısı

- `docs`: karar kaydı
- `src/app`: Next.js sayfaları ve API uç noktaları
- `src/lib`: iş kuralları ve servisler (`src/lib/services`)
- `prisma`: şema, migration'lar ve seed
- `scripts`: kurulum, çalışma zamanı rolü ve mevcut veritabanı betikleri
- `tests`: Vitest testleri; `tests/e2e` Playwright testleri
