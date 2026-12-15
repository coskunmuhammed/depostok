# Kullanım kılavuzu: içindekiler

Bu klasör depostok panelinin kullanım kılavuzudur. Her sayfa, bir ekranın ne işe yaradığını, hangi yetkiyi istediğini, adım adım nasıl kullanıldığını, sık yapılan hataları ve ilgili kararları anlatır. Ekran adları panelde göründüğü gibi yazılır.

Aşağıdaki tablolar her ekranın adresini ve menüdeki yerini verir. Satın alma ve yönetim ekranlarının sayfaları tabloda bağlantılıdır. Mağaza müdürü için kısa bir yol haritası [müdür hızlı başlangıcında](mudur-hizli-baslangic.md) yazılıdır. Kasa ve stok ekranlarının sayfaları kendi bölümleriyle eklenir; bağlantı yoksa sayfa henüz yazılmamıştır. Ekran kuralları [kurallar](../kurallar.md) belgesinde durur; fatura kuralları [Faturalar](faturalar.md) sayfasındadır.

Menüde olmayan ekranlar adresleriyle ve «menüde yok» notuyla yazılır.

## Kasa ve satış

| Ekran | Adres | Menü |
| --- | --- | --- |
| Kasa (POS Terminali) | `/pos` | Evet |
| Kasa Paneli | `/pos/dashboard` | Evet |
| Yazar Kasa | `/fiscal` | Evet |
| Satış Geçmişi | `/sales` | Evet |
| Gün Sonu Raporu | `/pos/z-report` | Evet |
| Müşteriler | `/customers` | Evet |
| Fiyat Listeleri | `/price-lists` | Evet |
| Hediye Kartları | `/gift-cards` | Evet |
| Kampanyalar | `/campaigns` | Menüde yok |
| [Perakende paneli](perakende-paneli.md) | `/retail-dashboard` | Menüde yok |

## Stok ve depo

| Ekran | Adres | Menü |
| --- | --- | --- |
| [Ürünler](urunler.md) | `/products` | Evet |
| [İçe Aktarma](ice-aktarma.md) | `/import` | Evet |
| [Barkod ve Etiket](barkod-ve-etiket.md) | `/labels` | Evet |
| [Stok](stok.md) | `/stock-control` | Evet |
| [Mal Kabul](mal-kabul.md) | `/goods-receipts` | Evet |
| [Transferler](transferler.md) | `/transfers` | Evet |
| [Sayım](sayim.md) | `/counts` | Evet |
| [İkmal](ikmal.md) | `/replenishment` | Menüde yok |
| [Mobil Terminal](mobil-terminal.md) | `/mobile` | Evet |
| [Mobil mal kabul](mobil-mal-kabul.md) | `/mobile/receive` | Mobil Terminal'den |
| [Mobil raf transferi](mobil-raf-transferi.md) | `/mobile/transfer` | Mobil Terminal'den |
| [Mobil sayım](mobil-sayim.md) | `/mobile/count` | Mobil Terminal'den |
| [Mobil bekleyen taslaklar](mobil-bekleyen-taslaklar.md) | `/mobile/drafts` | Mobil Terminal'den |
| [Mobil ürün sorgu](mobil-urun-sorgu.md) | `/mobile/lookup` | Mobil Terminal'den |

## Hızlı başlangıç

| Kişi | Sayfa |
| --- | --- |
| Depo personeli | [Hızlı başlangıç: depo personeli](hizli-baslangic-depo.md) |
| Sayım personeli | [Hızlı başlangıç: sayım personeli](hizli-baslangic-sayim.md) |

## Satın alma ve yönetim

| Ekran | Adres | Menü | Sayfa |
| --- | --- | --- | --- |
| Genel Bakış | `/` | Evet | [Genel Bakış](genel-bakis.md) |
| Satın Alma | `/purchase-orders` | Evet | [Satın Alma](satin-alma.md) |
| Tedarikçiler | `/suppliers` | Evet | [Tedarikçiler](tedarikciler.md) |
| Tedarikçi İadeleri | `/supplier-returns` | Evet | [Tedarikçi İadeleri](tedarikci-iadeleri.md) |
| Faturalar | `/invoices` | Evet | [Faturalar](faturalar.md) |
| Raporlar | `/reports` | Evet | [Raporlar](raporlar.md) |
| Bildirimler | `/notifications` | Evet | [Bildirimler](bildirimler.md) |
| Kullanıcılar ve Rol yetkileri | `/users`, `/users/roles` | Evet | [Kullanıcılar ve Rol yetkileri](kullanicilar-ve-roller.md) |
| Ayarlar | `/settings` | Evet | [Ayarlar](ayarlar.md) |
| Denetim Kayıtları | `/audit-logs` | Menüde yok (ana sayfadan açılır) | [Denetim Kayıtları](denetim-kayitlari.md) |
| Kasa Test Lab | `/pos/test-lab` | Menüde yok | Yok |

## Ekran görüntüleri

Ekran görüntüleri seed verisiyle çekilir; gerçek mağaza verisi kullanılmaz. Önce `scripts/kilavuz-veri.ts` ile örnek satın alma verisi eklenir. Betik yerel bir çalışan uygulama ve seed edilmiş veritabanı ister; ayrıntı [geliştirici belgesinde](../gelistirici.md#komutlar) yazılıdır. Görüntüler `docs/kilavuz/ekran` klasörüne yazılır. Klasörün tamamı depoya eklenmez; yalnızca bir kılavuz sayfasının kullandığı görüntüler `git add -f` ile sayfayla birlikte eklenir.
