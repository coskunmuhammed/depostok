# Kullanım kılavuzu: içindekiler

Bu klasör depostok panelinin kullanım kılavuzudur. Her sayfa, bir ekranın ne işe yaradığını, hangi yetkiyi istediğini, adım adım nasıl kullanıldığını, sık yapılan hataları ve ilgili kararları anlatır. Ekran adları panelde göründüğü gibi yazılır.

Aşağıdaki tablolar her ekranın adresini ve menüdeki yerini verir. Kasa ve satış, stok ve depo ile satın alma ve yönetim ekranlarının sayfaları ilgili satırda bağlantılıdır. Mağaza müdürü için kısa bir yol haritası [müdür hızlı başlangıcında](mudur-hizli-baslangic.md) yazılıdır. Ekran kuralları [kurallar](../kurallar.md) belgesinde durur; fatura kuralları [Faturalar](faturalar.md) sayfasındadır. Kararlar [karar kaydında](../KARARLAR.md) tarihleriyle yazılıdır.

Menüde olmayan ekranlar adresleriyle ve «menüde yok» notuyla yazılır. Sayfalardaki «Bilinen sorunlar» bölümü, kodda doğrulanan ama düzeltilmemiş sorunları listeler; düzeltilince ilgili madde kaldırılır.

Stok ve depo ekranlarının sayfaları bu sürümde henüz yazılmadı; aşağıdaki tabloda bağlantı yoktur. Kasa ve satış ile satın alma ve yönetim ekranlarının sayfaları yazılmıştır.

Yeni kullanıcı için: [kasiyer hızlı başlangıcı](kasiyer-hizli-baslangic.md) tek sayfalık özettir.

## Kasa ve satış

| Ekran | Adres | Menü | Sayfa |
| --- | --- | --- | --- |
| Kasa (POS Terminali) | `/pos` | Evet | [Kasa](kasa.md) |
| Kasa Paneli | `/pos/dashboard` | Evet | [Kasa Paneli](kasa-paneli.md) |
| Yazar Kasa | `/fiscal` | Evet | [Yazar Kasa](yazar-kasa.md) |
| Satış Geçmişi | `/sales` | Evet | [Satış Geçmişi](satis-gecmisi.md) |
| Gün Sonu Raporu | `/pos/z-report` | Evet | [Gün Sonu Raporu](gun-sonu-raporu.md) |
| Müşteriler | `/customers` | Evet | [Müşteriler](musteriler.md) |
| Fiyat Listeleri | `/price-lists` | Evet | [Fiyat Listeleri](fiyat-listeleri.md) |
| Hediye Kartları | `/gift-cards` | Evet | [Hediye Kartları](hediye-kartlari.md) |
| Kampanyalar | `/campaigns` | Menüde yok | [Kampanyalar](kampanyalar.md) |
| Perakende paneli | `/retail-dashboard` | Menüde yok | [Perakende paneli](perakende-paneli.md) |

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

Ekran görüntüleri seed verisiyle çekilir; gerçek mağaza verisi kullanılmaz. Önce `scripts/kilavuz-veri.ts` ile örnek satın alma verisi eklenir. Bu yüzden görüntülerin çoğu boş durumu gösterir: betik açık bir kasa ya da satış ekranı çekmez. Açık oturumlu görüntüler için betiğin kapsamı bu sürümde genişletilmedi; kılavuzun üç parçası birleşince bütün görüntüler örnek veriyle dolu ekranlarla yeniden çekilir ve bu, basılı el kitabından önce yapılır. Betik yerel bir çalışan uygulama ve seed edilmiş veritabanı ister; ayrıntı [geliştirici belgesinde](../gelistirici.md#komutlar) yazılıdır. Betik görüntüleri `docs/kilavuz/ekran` klasörüne yazar; git bu klasörü yok sayar (`.gitignore`). Satın alma ve yönetim sayfalarının görüntüleri bu klasörden `git add -f` ile tek tek eklenir. Kasa ve satış sayfalarının görüntüleri `docs/kilavuz/gorseller` klasöründe durur ve sayfalarla birlikte eklenir.
