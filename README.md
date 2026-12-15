# Depostok

Depo ve stok yönetimi uygulaması: çoklu kiracı (firma, şube, depo), stok hareketleri, satın alma ve mal kabul, sayım, fatura eşleştirme, mağaza kasası (POS) ve kampanyalar.

## Neler var

- **Stok:** ürün ve varyantlar, mal kabul, transfer, sayım, tedarikçi iadesi, akıllı stok uyarıları ve yeniden sipariş önerileri.
- **Satın alma ve fatura:** satın alma siparişi, tedarikçi, fatura kaydı, fatura ile mal kabul eşleştirmesi ve fark onayı.
- **Mağaza kasası (POS):** satış, iade, indirim, fiyat listeleri, müşteriler, hediye kartı ve sadakat puanı, kasa açma-kapatma ve gün sonu raporu.
- **Yazar kasa ve e-Arşiv:** kasa bağlantısı (Hugin PC Link) ve Nilvera ile e-Arşiv faturası.
- **El terminali:** mobil mal kabul, raf transferi ve sayım. Dosyadan içe aktarma masaüstündeki **İçe Aktarma** ekranından yapılır.

## Durum

Hedef bir mağaza pilotu. Geliştirme `development` dalında yürür.

`development` dalında bulunanlar: kasada nakit giriş-çıkışı, gün sonu raporu (yazar kasanın Z raporu **Yazar Kasa** ekranındadır), müşteri, fiyat listesi, hediye kartı ve sadakat ekranları.

Henüz olmayanlar:

- Canlı ortam kurulumu: sunucu, yedek ve izleme.
- Gerçek donanım ve hesapla deneme: yazar kasa (Hugin) ve e-Arşiv (Nilvera) henüz gerçek cihaz ve hesapla denenmedi.
- Kullanım kılavuzu: [docs/kilavuz](docs/kilavuz/README.md) yazılmakta.
- Mali müşavir görüşleri: [KARARLAR.md](docs/KARARLAR.md) dosyasındaki bekleyen kararlar.

## Kimin için

- **Mağaza çalışanı:** panelin nasıl kullanıldığı için [kullanım kılavuzu](docs/kilavuz/README.md) ve [ekran kuralları](docs/kurallar.md).
- **Kurulumu yapan kişi:** kurulum, seed'siz mağaza, ortam değişkenleri, güncelleme ve yazar kasa bağlama için [kurulum ve işletim](docs/isletim.md).
- **Geliştirici:** mimari, veri güvenliği, API kuralları, göçler, komutlar ve testler için [geliştirici belgesi](docs/gelistirici.md); roller için [roller ve yetkiler](docs/roller.md).

## Hızlı kurulum

Gereksinimler: Node.js 22, Docker ve Docker Compose, Git.

```bash
npm run setup
npm run dev
```

`npm run setup` `.env` dosyasını hazırlar, PostgreSQL'i Docker ile başlatır, bağımlılıkları kurar, migration'ları uygular ve örnek veriyi yükler. Tarayıcıdan `http://localhost:3000` adresine gidin. Yönetici e-postası `admin@didimkiyi.com`'dur; ilk şifre `.env` dosyasındaki `ADMIN_SEED_PASSWORD` değeridir ve ilk girişte değiştirmeniz istenir.

Örnek veri olmadan, gerçek bir mağaza için kurulum ve ortam değişkenleri [kurulum ve işletim](docs/isletim.md) belgesindedir.

## Güvenlik ve veri

- Her firma (kiracı) kendi verisini görür; bu ayrım veritabanındaki satır düzeyi güvenlikle (RLS) de uygulanır.
- Her istekte kullanıcının yetkisi veritabanından okunur; yetkisi olmayan işlem 403 ile reddedilir. Roller ve yetkiler [roller ve yetkiler](docs/roller.md) belgesindedir.
- Fatura farkı kararları (onay ya da ret) kim tarafından ve ne zaman verildiğiyle birlikte denetim kaydına yazılır.
- Gizli değerler (`JWT_SECRET`, veritabanı şifreleri, API anahtarları) kodda tutulmaz; `.env` dosyasında durur ve git'e eklenmez.

## Tutar girişi ve belgeler

- Tutarlar ekranda yazıldığı gibi okunur. Kuruş virgülle ya da noktayla, en çok iki haneyle yazılır (`152,50`); binlik ayraçlı tutar (`1.000`, `1,000`) kaydedilmez, ekran örnekli bir uyarı gösterir.
- Fatura kuralları [ekran kuralları](docs/kurallar.md) belgesindedir; mobil mal kabul kuralları [mobil mal kabul](docs/kilavuz/mobil-mal-kabul.md) sayfasındadır.
- Yazar kasa bağlı kasada cihaza gitmeyen satış, kasa ekranında yetkisi olanın işaretlediği bir kutuyla kaydedilir. Bu kararın mali dayanağı ve hukuki yorumu mali müşavire bağlıdır; [KARARLAR.md](docs/KARARLAR.md) dosyasına bakın.

## Test

- `npm run typecheck`, `npm run lint` ve `npm test` (veritabanı gerekir) yerelde çalıştırılabilir.
- `npm run test:e2e` Playwright ile uçtan uca testleri çalıştırır; uygulama ve veritabanı gerekir.
- Ayrıntı ve CI için [geliştirici belgesi](docs/gelistirici.md) bakılır.

## Bu depo hakkında

- Depo herkese açıktır; gerçek mağaza verisi bu depoya girmez. Örnek veri seed ile ve `scripts/kilavuz-veri.ts` ile eklenir; kılavuzdaki ekran görüntüleri bu veriden çekilir.
- Panel Türkçedir; ekran adları ve düğmeler paneldeki gibi yazılır.
- Geliştirme `development` dalında yürür; değişiklikler ana dala doğrudan birleştirilmez.

## Belgeler

- [Kurulum ve işletim](docs/isletim.md): kurulum, seed'siz mağaza, ortam değişkenleri, güncelleme, yazar kasa ve Nilvera bağlama.
- [Kullanım kılavuzu](docs/kilavuz/README.md): panelde her ekranın kullanımı ve içindekiler.
- [Ekran kuralları](docs/kurallar.md): kasa ve yazar kasa ekranlarının davranış kuralları. Fatura kuralları kılavuzun [Faturalar](docs/kilavuz/faturalar.md) sayfasındadır; stok ve depo kuralları kılavuz sayfalarındadır.
- [Roller ve yetkiler](docs/roller.md): varsayılan roller ve yetki tablosu (koddan üretilir).
- [Geliştirici belgesi](docs/gelistirici.md): proje yapısı, veri güvenliği, API kuralları, veritabanı göçleri, komutlar, testler ve CI.
- [Karar kaydı](docs/KARARLAR.md): verilen ürün ve yön kararları, tarih ve gerekçeleriyle. Yeni bir karar, onu uygulayan ya da kaydeden değişiklikle birlikte oraya yazılır.

## Kararlar

Verilen ürün ve yön kararları, tarih ve gerekçeleriyle [docs/KARARLAR.md](docs/KARARLAR.md) dosyasındadır. Bu README kararların kendisini tutmaz; her karar, ilgili ekran ya da kurulum belgesiyle birlikte o dosyaya yazılır.
