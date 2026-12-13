# Depostok

Depo ve stok yönetimi uygulaması: çoklu kiracı (firma, şube, depo), stok hareketleri, satın alma ve mal kabul, sayım, fatura eşleştirme, mağaza kasası (POS) ve kampanyalar.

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

Tarayıcıdan `http://localhost:3000` adresine gidin. Yönetici e-postası `admin@didimkiyi.com`'dur; şifre `.env` dosyasındaki `ADMIN_SEED_PASSWORD` değeridir.

Elle kurulum yapmak isterseniz `.env.example` dosyasındaki değişkenleri doldurun ve `docker compose up -d postgres`, `npx prisma migrate deploy`, `node scripts/provision_runtime_user.js`, `npx prisma db seed` komutlarını sırayla çalıştırın.

## Ortam değişkenleri

| Değişken | Açıklama |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` | Docker Compose'daki PostgreSQL ayarları |
| `DATABASE_URL` | Migration, seed ve yönetim betikleri için süper kullanıcı bağlantısı |
| `APP_DB_USERNAME`, `APP_DB_PASSWORD` | Çalışma zamanı rolünün hesabı. Rol hazırlanır ama uygulama henüz bu rolle bağlanmaz |
| `RUNTIME_DATABASE_URL` | Çalışma zamanı rolüyle bağlantı; yalnızca RLS testleri bunu kullanır |
| `JWT_SECRET` | Oturum belirteçlerinin imza anahtarı. Yerleşik bir yedek anahtar yoktur; boşsa ya da `CHANGE_ME` ise uygulama açılmaz |
| `ADMIN_SEED_PASSWORD` | Başlangıç yönetici kullanıcısının şifresi |

Kurulum betikleri, seed ve testler veritabanı şifresini kodda tutmaz; eksik bir değişken adıyla birlikte hata verir.

Bugün uygulama `DATABASE_URL` ile süper kullanıcı olarak bağlanır. Bu yüzden RLS politikaları, uygulamanın kendisini değil, çalışma zamanı rolünü bağlayan testleri ve doğrudan rol bağlantılarını korur. Uygulamanın çalışma zamanı rolüne geçmesi ayrı bir iştir.

## Yönetici onayı

Yönetici, `ADMIN` rolündeki ya da `RETAIL_MANAGER_OVERRIDE` yetkisi olan kullanıcıdır.

- Eşiği aşan kasa farkında yöneticinin kendi e-postası ve şifresi istenir.
- Kasiyerin indirim sınırını (%10) aşan satış, `POST /api/v1/pos/manager-override` ile alınmış bir onay kimliği (`managerApprovalId`) ister. Onay 15 dakika geçerlidir, bir kez ve onaylanan yüzdeye kadar kullanılır.
- PIN ile onayda PIN, kullanıcının `pinHash` alanında bcrypt özeti olarak saklanır. PIN atayan bir ekran henüz yoktur.

## Veritabanı ve migration'lar

- `prisma/migrations/20260726120000_baseline`: `prisma/schema.prisma` dosyasının tamamı.
- `prisma/migrations/20260726120100_rls_and_immutability`: satır bazlı güvenlik (RLS) politikaları, çalışma zamanı rolü için yetkiler ve değiştirilemezlik tetikleyicileri (tamamlanmış stok hareketleri, satışlar, mal kabul, tedarikçi iadesi, kapatılmış satın alma siparişleri, denetim kayıtları).

Yeni bir şema değişikliği için `npx prisma migrate dev --name <ad>` kullanın. Yeni bir tenant tablosu eklediğinizde RLS politikasını ve gerekiyorsa değiştirilemezlik tetikleyicisini yeni bir migration'a yazın; mevcut RLS migration'ı değiştirmeyin.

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
| `npm run db:seed` | Başlangıç verisini yeniden yükler |

Testler `DATABASE_URL` ve `RUNTIME_DATABASE_URL` değerlerini `.env` dosyasından okur. Testler tek bir veritabanını paylaştığı için sırayla çalışır.

## Sürekli entegrasyon

`.github/workflows/ci.yml` her çekme isteğinde şunları çalıştırır: tip denetimi, lint, derleme, PostgreSQL 16 servisine migration ve seed, Vitest. Ayrı bir iş, Playwright uçtan uca testlerini çalıştırır.

## Proje yapısı

- `src/app`: Next.js sayfaları ve API uç noktaları
- `src/lib`: iş kuralları ve servisler (`src/lib/services`)
- `prisma`: şema, migration'lar ve seed
- `scripts`: kurulum, çalışma zamanı rolü ve mevcut veritabanı betikleri
- `tests`: Vitest testleri; `tests/e2e` Playwright testleri
