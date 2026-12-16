# Kurulum ve işletim

Bu belge depostok'u bir bilgisayara ya da sunucuya kuran, ayarlayan ve güncelleyen kişiye yöneliktir. Panelde gündelik kullanım için [kullanım kılavuzu](kilavuz/README.md), geliştirme için [geliştirici belgesi](gelistirici.md) bakılır.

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
5. Raf adımında, hasarlı ürün alacak her depoya **Raf türü** **Karantina (satılamaz)** olan bir raf da ekleyin. Hasarlı iade ve mal kabul bu rafı kullanır; ayrıntı [ekran kurallarının](kurallar.md#karantina-rafı) **Karantina rafı** bölümündedir.

## Ortam değişkenleri

| Değişken | Açıklama |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` | Docker Compose'daki PostgreSQL ayarları |
| `DATABASE_URL` | Migration, seed ve yönetim betikleri için süper kullanıcı bağlantısı |
| `MIGRATION_DATABASE_URL` | `npm run db:provision` (`scripts/provision_runtime_user.js`) için süper kullanıcı bağlantısı; boşsa `DATABASE_URL` kullanılır |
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

## Mevcut kurulumu güncelleme

`.env` dosyasındaki `RUNTIME_DATABASE_URL` ve `APP_DB_PASSWORD` değerlerini kontrol edin, sonra sırayla `npx prisma migrate deploy` ve `node scripts/provision_runtime_user.js` çalıştırın. Yalnızca seed ile kurulan örnek mağazada ardından `npm run db:seed` çalıştırın; `/setup` ile kurulan mağazada çalıştırmayın.

Kullanıcılar ekranından eklenen kullanıcıların şifresi bir süre veritabanına düz metin olarak yazıldı; bu kullanıcılar giriş yapamıyordu. `npx prisma migrate deploy` bu şifreleri bcrypt özetine çevirir: kullanıcı kendisine verilen şifreyle girer ve ilk girişte yeni şifre belirlemesi istenir. Çevrilecek şifre varsa göç PostgreSQL'in `pgcrypto` eklentisini kullanır; eklenti resmî PostgreSQL imajlarında bulunur, kurulu değilse göç onu kurar ve iş bitince kaldırır. Göçü çalıştıran hesap satır düzeyi güvenliği aşamıyorsa (süper kullanıcı değilse) göç sessizce geçmez, hata verir.

## Önceden elle oluşturulmuş veritabanı

Veritabanı migration'lar olmadan (örneğin `prisma db push` ile) oluşturulduysa, verilerine dokunmadan migration takibine alabilirsiniz:

```bash
DATABASE_URL="postgresql://..." npm run db:adopt
```

Betik önce veritabanının `prisma/schema.prisma` ile birebir aynı olduğunu doğrular. Fark varsa durur ve gerekli SQL'i gösterir; bu durumda farkı elle giderin. Eşleşirse bu projeden olmayan eski migration kayıtlarını siler, temel migration'ı uygulanmış olarak işaretler ve RLS migration'ını uygular.

## Yazar kasa (ÖKC) bağlama

Desteklenen cihaz Hugin PC Link kullanan yeni nesil yazar kasalardır (ör. Hugin S1). Bağlantı Hugin'in TSM Gateway'i üzerinden kurulur; mağazaya ek program kurulmaz. Sözleşme: <https://api-docs.pclink.hugin.com.tr>.

1. Hugin ile entegrasyon sözleşmesini yapın ve yukarıdaki `HUGIN_*` değişkenlerini doldurun.
2. **Yazar Kasa** ekranında kasaya cihazın mali sicil numarasını girin. O kasanın satışları artık mali fişe bağlanır.

Kasiyerin bu kasada gördükleri için [ekran kuralları](kurallar.md#yazar-kasa-ökc) bölümüne bakın.

Yazar kasa değişecekse önce eski cihazdan Z raporu alın ve bekleyen kart iadelerini sonuçlandırın, sonra **Yazar Kasa** ekranına yeni sicil numarasını girin. Eski cihazın fişleri ve Z raporları eski kayıtta kalır; alınmamış günü ekrandan elle girilebilir.

Yazar kasa bağlantısı gerçek cihazda, Nilvera bağlantısı gerçek hesapla henüz denenmedi; bir kasaya cihaz bağlamadan ya da canlı fatura kesmeden önce Hugin'in test cihazı ve Nilvera'nın test ortamıyla deneyin.

## e-Arşiv (Nilvera) bağlama

e-Arşiv faturası Nilvera API'siyle kesilir; anahtar ve seri `NILVERA_API_KEY` ve `NILVERA_SERIES` ile girilir. Deneme için `NILVERA_API_URL` test adresine çevrilir. Fatura kesilmeyecekse bu alanlar boş kalabilir. Nilvera kararları ve geçiş notları [KARARLAR.md](KARARLAR.md) dosyasındadır.

## Canlı ortam

POS test laboratuvarının veri yükleme ve sıfırlama uçları canlı ortamda (`NODE_ENV=production`) kapalıdır.
