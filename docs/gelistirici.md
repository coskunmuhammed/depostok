# Geliştirici belgesi

Bu belge depostok'u geliştiren kişiye yöneliktir: proje yapısı, veri güvenliği kuralları, API kuralları, veritabanı göçleri, komutlar ve testler. Kurulum için [isletim.md](isletim.md), rol tablosu için [roller.md](roller.md) bakılır.

## Proje yapısı

- `src/app`: Next.js sayfaları ve API uç noktaları
- `src/lib`: iş kuralları ve servisler (`src/lib/services`)
- `src/lib/permissions.ts`, `src/lib/permission-labels.ts`: yetki kodları, varsayılan roller ve adları
- `prisma`: şema, migration'lar ve seed
- `scripts`: kurulum, çalışma zamanı rolü ve mevcut veritabanı betikleri, rol tablosu ve kılavuz ekran betikleri
- `tests`: Vitest testleri; `tests/e2e` Playwright testleri
- `docs`: işletim, geliştirici, rol, ekran kuralları, karar kaydı ve kullanım kılavuzu belgeleri

## Yetki ve satır düzeyi güvenlik

- Uygulama `RUNTIME_DATABASE_URL` ile `didim_app_user` rolüne bağlanır. Satır düzeyi güvenlik `tenantId` sütunu olan tabloları kapsar: bu tablolarda her sorgu oturumdaki kiracıyla sınırlanır ve kiracı bilinmiyorsa hiçbir satır dönmez. `tenantId` sütunu olmayan `Tenant`, `Permission`, `RolePermission`, `UserRole`, `UserPermission`, `UserLocationAccess`, `ProductImage`, `PriceListItem`, `StockRequestItem` ve `PosTestResult` tablolarında RLS yoktur; bunlarda kiracı ayrımı uygulama koduna bağlıdır. Göçler ve seed `DATABASE_URL` ile çalışır; bu hesap süper kullanıcı olmalıdır.
- PostgreSQL yabancı anahtarı RLS'i atlayarak denetler: başka kiracının bir kimliği yazılırsa veritabanı kabul eder. Bu yüzden istekten gelip bir yabancı anahtara yazılan her kimlik (müşteri, şube, depo, raf, varyant, tedarikçi, sipariş, mal kabul vb.) yazmadan önce oturumdaki kiracıda aranır; yoksa istek reddedilir (çoğunlukla 404) ve hiçbir satır yazılmaz. Servisler bunun için `src/lib/tenant-references.ts` içindeki `requireTenantRows` işlevini kullanır; yeni bir yazma ucu da kullanmalıdır.
- RLS'i olmayan alt tablolara yalnızca ana kayıt üzerinden yazılır: stok talebi onayı yalnızca o talebin kalemlerini değiştirir. Mal kabul satırındaki sipariş kalemi mal kabulün siparişine, fatura satırındaki sipariş ve mal kabul kalemleri faturanın siparişine ve mal kabulüne ait olmalıdır.
- API uçları `src/lib/api.ts` içindeki `apiRoute(izin, ...)` ile tanımlanır. Kullanıcı ve izinleri her istekte veritabanından okunur; pasife alınan kullanıcının oturumu hemen geçersiz olur.
- `apiRoute`, `COST_VIEW` yetkisi olmayan kullanıcının JSON yanıtından `purchasePrice`, `costPrice` ve `costPriceSnapshot` alanlarını her derinlikte çıkarır (`src/lib/cost-visibility.ts`). JSON dışında yanıt veren (CSV, PDF, HTML) bir uç bu alanları kendisi çıkarmalıdır. Kural [roller.md](roller.md) belgesindeki «Maliyet görme» bölümündedir.

## Rol ve yetki denetimi

Her yetki kodu `src/lib/permissions.ts` içinde tanımlıdır; adı ve bölümü `src/lib/permission-labels.ts` içindedir. Yeni bir kod bu dosyaya eklenmeden derlenmez. Varsayılan roller ve yetkileri de aynı dosyadadır; tablosu [roller.md](roller.md) belgesinde koddan üretilir.

## API kuralları

Genel API ve yazma kuralları (`apiRoute`, `requireTenantRows`) yukarıdaki «Yetki ve satır düzeyi güvenlik» bölümündedir.

### Fatura eşleştirme uçları

Eşleşti (`MATCHED`) sonucu alan bir faturanın eşleştirme kaydı (`MatchResultSnapshot`) güncellenemez ve silinemez. Onaylanan (`APPROVED`), reddedilen (`REJECTED`) ve iptal edilen (`CANCELLED`) faturada hem eşleştirme kaydı hem faturanın kendisi korunur. `POST /api/v1/invoices/{id}/match` bu dört durumdaki faturayı yeniden eşleştirmez ve 409 yanıtı verir. İstek gövdesinden tolerans almaz; fark ancak gerekçeli onayla kapanır.

  `POST /api/v1/invoices/{id}/approve` ve `/reject` gövdede `{ "reason": "..." }` ister ve yalnızca fark durumundaki faturada çalışır. Gövdede isteğe bağlı `matchedAt` (ekranda görülen eşleştirme kaydının zamanı) gönderilirse, fatura o zamandan sonra yeniden eşleşmişse karar 409 ile reddedilir. `PUT /api/v1/invoices/{id}` (düzeltme) ve `POST /api/v1/invoices/{id}/cancel` (gerekçeli iptal) yalnızca eşleşmemiş ya da fark durumundaki faturada çalışır.

### Stok hareketi geri alma ucu

`POST /api/v1/stock/movements/{id}/reverse` `STOCK_REVERSE` yetkisi ve gövdede en az 5 karakterlik `{ "reason": "..." }` ister. Hareketin kaynak ve hedefini yer değiştiren bir ters hareket yazar; eski hareket değişmez. Hangi hareketin geri alınabileceği `src/lib/movement-reversal.ts` içindeki `reversalRefusal` işlevindedir; stok ekranının **Geri Al** düğmesi de bu işleve bakar.

- Belgeye bağlı hareket (satış, satış iadesi, mal kabul, tedarikçi iadesi, sayım düzeltmesi ya da satışa, iadeye veya siparişe bağlı hareket) ve bir geri alma hareketinin kendisi 409 `MOVEMENT_NOT_REVERSIBLE` ile reddedilir.
- Zaten geri alınmış hareket 409 `MOVEMENT_ALREADY_REVERSED` ile reddedilir. Kontroller, ters hareket ve denetim kaydı tek işlemde yürür ve işlem önce asıl hareketin satırını kilitler: aynı hareket için aynı anda gelen istekler sıraya girer, ilki ters kaydı yazar, sonrakiler 409 alır.

## Yazar kasa ve e-Arşiv sağlayıcıları

Yeni bir e-Arşiv sağlayıcısı için `src/lib/einvoice/types.ts` içindeki `EInvoiceProvider` arayüzünü uygulayın, sağlayıcıyı `src/lib/einvoice/index.ts` içine ekleyin ve `EINVOICE_PROVIDER` ile seçin. Geçmeden önce **Fiş Bekliyor** durumundaki faturalı satışları sonuçlandırın: bekleyen faturaya yeni entegratörden bakılır. Daha önce kesilen faturalar eski entegratörde kalır.

## Veritabanı ve migration'lar

Veritabanı şeması `prisma/schema.prisma` ve `prisma/migrations` klasöründeki 17 migration ile kurulur. Sıra adlarındaki tarihe göredir.

- `20260726120000_baseline`: `prisma/schema.prisma` dosyasının tamamı.
- `20260726120100_rls_and_immutability`: satır bazlı güvenlik (RLS) politikaları, çalışma zamanı rolü için yetkiler ve değiştirilemezlik tetikleyicileri (tamamlanmış stok hareketleri, satışlar, mal kabul, tedarikçi iadesi, kapatılmış satın alma siparişleri, eşleşmiş fatura eşleştirme kayıtları, denetim kayıtları).
- `20261213120000_manager_pin_and_approval_use`: kullanıcı tablosuna yönetici PIN özeti (`pinHash`) ve yönetici onayının kullanıldığı kişi ve zaman alanları (`requestedById`, `consumedAt`).
- `20261213180000_runtime_role_login_lookup`: giriş sırasında e-postadan kiracıyı bulan işlev.
- `20261214090000_loyalty_points_payment`: ödeme türü `LOYALTY_POINTS` (puanla ödeme), raporlarda nakit sayılmasın diye ayrı tutulur.
- `20261214090000_matched_snapshot_own_status`: fatura eşleştirme kaydının tetikleyicisi, kaydın korunup korunmayacağına faturanın değil kaydın kendi durumuna bakarak karar verir.
- `20261214090000_sale_awaiting_fiscal`: satış durumu `AWAITING_FISCAL` (Fiş Bekliyor).
- `20261214090100_fiscal_device`: yazar kasa iş kuyruğu tabloları ve durumları (satış ve iade işleri).
- `20261214090200_einvoice`: e-Arşiv faturası kaydı (`EInvoice`) ve durumları.
- `20261214120000_invoice_approval`: faturayı giren kişi ve onay ya da ret kararı alanları; onaylanmış ya da reddedilmiş fatura ile eşleştirme kaydı değiştirilemez.
- `20261214150000_invoice_cancelled_status` ve `20261214150100_invoice_correction`: İptal Edildi durumu, yerine geçilen fatura alanı, iptal edilen faturanın numarasını serbest bırakan kısmi benzersizlik indeksi `InvoiceRecord_live_number_key` (yalnızca migration'da durur; `schema.prisma` bunu ifade edemez, `migrate dev` onun için bir `DROP INDEX` yazarsa o satırı silin) ve iptal edilmiş faturanın değiştirilemezliği.
- `20261215120000_hash_plaintext_passwords`: Kullanıcılar ekranının düz metin olarak kaydettiği şifreleri bcrypt özetine çevirir ve o kullanıcılardan ilk girişte yeni şifre ister. `$2` ile başlayan değerleri bcrypt özeti (ya da POS test laboratuvarı kasiyerinin yer tutucusu) sayar ve dokunmaz; `$2` ile başlayan bir düz metin şifre de bu yüzden olduğu gibi kalır.
- `20261215140000_scan_event_shelf`: el terminali okutma olayına raf alanı (`DraftScanEvent.locationId`).
- `20261215140100_scan_event_shelf_backfill`: raf alanı eklenmeden önceki okutmalara raf doldurur; bir ürün tek rafta sayıldıysa o rafı, birden çok rafta sayıldıysa boş bırakır.
- `20261215150000_count_draft_shelf`: el terminalindeki sayım taslağının bağlı olduğu sayım oturumu ve raf alanları.
- `20261215160000_sale_without_device`: yazar kasaya göndermeden kaydedilen satış (`Sale.withoutDevice`) ve isteğe bağlı belge numarası (`externalDocumentNo`).

Yeni bir şema değişikliği için `npx prisma migrate dev --name <ad>` kullanın. Yeni bir tenant tablosu eklediğinizde RLS politikasını ve gerekiyorsa değiştirilemezlik tetikleyicisini yeni bir migration'a yazın; mevcut RLS migration'ı değiştirmeyin.

## Komutlar

`package.json` içindeki 14 npm betiği:

| Komut | Ne yapar |
| --- | --- |
| `npm run setup` | Yerel kurulum: `.env`, Docker PostgreSQL, bağımlılıklar, migration, çalışma zamanı rolü ve seed (bkz. [isletim.md](isletim.md)) |
| `npm run dev` | Geliştirme sunucusu (`next dev`) |
| `npm run start` | Derlenmiş uygulamayı çalıştırır (`next start`); önce `npm run build` gerekir |
| `npm run build` | Prisma client üretir ve uygulamayı derler |
| `npm run lint` | ESLint (`eslint .`) |
| `npm run typecheck` | TypeScript tip denetimi |
| `npm test` | Vitest birim ve entegrasyon testleri (veritabanı gerekir) |
| `npm run test:e2e` | Playwright uçtan uca testleri (uygulama ve veritabanı gerekir) |
| `npm run db:migrate` | Geliştirme için migration oluşturur ve uygular (`prisma migrate dev`) |
| `npm run db:deploy` | Bekleyen migration'ları uygular (`prisma migrate deploy`) |
| `npm run db:provision` | Çalışma zamanı veritabanı rolünü hazırlar (`scripts/provision_runtime_user.js`); bkz. `MIGRATION_DATABASE_URL` |
| `npm run db:adopt` | Migration takibi olmayan bir veritabanını takibe alır (`scripts/adopt-existing-db.js`) |
| `npm run db:seed` | Örnek mağaza verisini yeniden yükler; `/setup` ile kurulan mağazada çalıştırmayın |
| `npm run db:studio` | Prisma Studio ile veritabanını tarayıcıda açar |

Belge betikleri `package.json` dışındadır:

| Komut | Ne yapar |
| --- | --- |
| `npx ts-node --compiler-options '{"module":"CommonJS"}' scripts/roller-tablosu-yaz.ts` | [roller.md](roller.md) içindeki rol tablosunu koddan yeniden yazar |
| `node --env-file-if-exists=.env ./node_modules/ts-node/dist/bin.js --compiler-options '{"module":"CommonJS"}' scripts/kilavuz-ekran.ts` | Önce örnek satın alma verisini yükler (kilavuz-veri.ts), sonra seed verisiyle çalışan yerel uygulamadan kılavuz ekran görüntülerini `docs/kilavuz/ekran` klasörüne çeker; her ekran yükleme iskeleti kalkana kadar beklenir (`KILAVUZ_YUKLEME_ZAMAN_ASIMI_MS`, varsayılan 30000). Görüntüler taze seed edilmiş bir veritabanında çekilmelidir; eski bir veritabanında önceki çalıştırmaların kayıtları (test laboratuvarı ürünleri dahil) kalır. Kasa ekranında kasa oturumu kapalıysa 500 ₺ açılış nakdiyle bir oturum açılır ve üç örnek ürün barkodla sepete okutulur; satış tamamlanmaz. Asılı kalan bir ekranda betik o ekranın görüntüsünü kaydetmez ve çıkar; bu durumda hata mesajı, iskelet mesajı yerine Playwright'ın sayfa yükleme zaman aşımı mesajıdır. Uygulama ayakta olmalıdır |
| `node --env-file-if-exists=.env ./node_modules/vite-node/dist/cli.mjs --config vitest.config.ts scripts/kilavuz-veri.ts` | Kılavuz ekran görüntüleri için örnek ürünleri (`scripts/kilavuz-ornek-urunler.ts`; marka ve kategorili), düşük stoklu bir ürünü, satın alma, fatura ve iade verisini uygulamanın servisleriyle ekler; kampanyayı (KLV-YAZ-10) kampanya servisiyle, örnek müşteriyi (KLV-MUS-001) doğrudan veritabanına yazar; kasa sepetindeki ilk üç örnek ürüne kasa konumunda açılış stoku girer. Depo, raf ve kasa (DEPO-MAIN, A-01-01-01, KASA-01) taban seed'den gelir. İkinci çalıştırmada kayıt yinelenmez; yalnız eksik kasa ve düşük stok girişleri tamamlanır |

## Testler

- Vitest testleri `tests/*.test.ts` dosyalarındadır ve `DATABASE_URL` ile `RUNTIME_DATABASE_URL` değerlerini `.env` dosyasından okur. Testler tek bir veritabanını paylaştığı için sırayla çalışır.
- `tests/roller-tablosu.test.ts` [roller.md](roller.md) tablosunun koddan üretilmiş tabloyla aynı olduğunu denetler; tablo koddan saparsa kırılır.
- Playwright uçtan uca testleri `tests/e2e` klasöründedir. Yapılandırma uygulamayı `next dev` ile başlatır ve yazar kasa ile e-Arşiv için yerel taklit sunucuları (`tests/support/fake-hugin.ts`, `tests/support/fake-nilvera.ts`) kullanır.

## Sürekli entegrasyon

`.github/workflows/ci.yml` her çekme isteğinde, `main` dalına gönderimde ve elle başlatıldığında şunları çalıştırır: tip denetimi, lint, derleme, PostgreSQL 16 servisine migration ve seed, Vitest. Ayrı bir iş, Playwright uçtan uca testlerini çalıştırır.
