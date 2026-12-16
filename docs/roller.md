# Roller ve yetkiler

Depostok'ta her kullanıcının bir ya da birden çok rolü vardır; bir rolün yetkileri, o rolü taşıyan herkesin yapabileceklerini belirler. Yetkisi olmayan işlem API isteğinde 403 ile reddedilir.

Yeni kurulan bir mağazada altı varsayılan rol bulunur. Yönetici her yetkiye sahiptir ve bu rolün yetkileri değiştirilemez.

## Rol yetkileri ekranı

- Yönetici, her rolün yetkilerini Kullanıcılar ekranındaki "Rol yetkileri" sayfasından (`/users/roles`) ekleyip çıkarır. Sayfa `USER_MANAGE` yetkisi ister; değişiklik bir sonraki istekte geçerli olur ve denetim kaydına yazılır. `ADMIN` rolü her yetkiye sahiptir ve değiştirilemez. `/setup` ile kurulan mağazada sonraki sürümlerde eklenen yetkiler rollerde işaretsiz görünür; hangi role verileceğine yönetici karar verir. Sunucunun henüz denetlemediği yetkiler listelenmez. Seed ile kurulan örnek mağazada `db:seed` yeniden çalıştırılırsa çıkarılan varsayılan yetkiler geri eklenir.
  - Karar (13 Aralık 2026): rollerin yetkilerini mağaza yöneticisi belirler. Gerekçe: hangi rolün ne yapabileceği mağazaya göre değişir ve sonradan eklenen bir yetkiyi kimseye sorulmadan bir role vermek doğru değildir.

## Varsayılan izinler

- Varsayılan rol izinleri `src/lib/permissions.ts` dosyasındadır. `npm run db:seed` bunları yalnızca seed ile kurulan örnek mağazaya (`DIDIM-001`) işler; o kurulumda güncellemeden sonra seed'i çalıştırın. `/setup` ile kurulan mağazada seed çalıştırmayın: örnek mağazayı, `admin@didimkiyi.com` hesabını ve örnek ürün ile rafları gerçek veritabanına ekler.

## Maliyet görme

- Ürünün alış fiyatı (`purchasePrice`) ve çeşidin maliyet fiyatı (`costPrice`, satış satırındaki kopyası `costPriceSnapshot`) yalnız `ADMIN` rolüne ve `COST_VIEW` (Maliyet görme) yetkisi olan kullanıcıya döner. `COST_VIEW` yeni kurulumda Yönetici (`ADMIN`) ve Mağaza müdürü (`MANAGER`) rollerinde açıktır; Kasiyer, Satış personeli, Depo personeli ve Sayım personeli rollerinde kapalıdır ve bu rollere "Rol yetkileri" sayfasından verilir. Daha önce `/setup` ile kurulmuş mağazada müdür için de bu sayfadan açılır; açılmazsa müdür maliyet görmez.
  - Stok değerleme CSV'si bu kullanıcıya birim maliyet ve toplam stok maliyeti sütunlarını yazmaz. Ürün içe aktarma önizlemesi eski alış fiyatını yazmaz. Raporlar ekranındaki Stok Değerleme alış maliyeti, toplam stok maliyeti ve marj sütunlarını göstermez.
  - İkmal önerisinden sipariş oluşturan bu kullanıcı birim maliyeti kendisi girer. Satın alma siparişi ve tedarikçi iadesi formlarında birim maliyet boş başlar; maliyet yazılmadan form kaydedilmez, çünkü kaydedilen sipariş ve iade düzenlenemez.
  - Mal kabulün ve tedarikçi iadesinin stok hareketi satırları birim fiyat (`unitPrice`) ve satır toplamı (`lineTotal`) olarak malın alındığı fiyatı taşır; stok hareketleri listesi ve ürün ayrıntısının geçmiş sekmesi bu iki alanı bu kullanıcıya göstermez.
  - Ana sayfa özeti (`/api/v1/dashboard/summary` ve ana sayfa) bu kullanıcıya toplam stok maliyetini ve kategori ve marka maliyet dağılımını vermez; ana sayfa maliyet kartının yerinde potansiyel satış değerini gösterir. Perakende analizi (`/api/v1/analytics/retail`) brüt kâr tutarını ve oranını vermez; Raporlar ekranının Performans sekmesi ve perakende paneli brüt marj kartını göstermez.
  - Satın alma siparişi, mal kabul, iade ve faturadaki birim fiyatlar belgenin kendi fiyatıdır ve görünmeye devam eder.
  - Müdürün maliyeti varsayılan olarak görmesi ve maliyet toplamlarının maliyet görmeyene gösterilmemesi kararlarının tarihi ve gerekçesi [KARARLAR.md](KARARLAR.md) dosyasındadır.

## Varsayılan rol tablosu

Bu tablo `src/lib/permissions.ts` ve `src/lib/permission-labels.ts` dosyalarından üretilir. Koddaki bir yetki ya da rol değişirse tabloyu yeniden yazın:

```bash
npx ts-node --compiler-options '{"module":"CommonJS"}' scripts/roller-tablosu-yaz.ts
```

`tests/roller-tablosu.test.ts` tablonun koddan üretilmiş hâliyle aynı olduğunu denetler; tablo elle değiştirilirse ya da kod değişip tablo yazılmazsa test kırılır.

Tabloda bir hücredeki ✓, o rolün varsayılan olarak o yetkiye sahip olduğunu gösterir. «Rol yetkileri ekranında listelenmez» yazan yetkiler **Rol yetkileri** ekranında işaretlenemez; sunucu bunları henüz denetlemez.

`LABEL_PRINT` yetkisi yalnızca menüdeki **Barkod ve Etiket** bağlantısını gösterir ya da gizler; sunucu bu yetkiyi denetlemez.

`REPORT_VIEW` (Raporları görme) yetkisi de yalnızca menüdeki **Raporlar** bağlantısını gösterir ya da gizler; sunucu bu yetkiyi denetlemez, bu yüzden kutusu **Rol yetkileri** ekranında yoktur. Raporlar ekranının verileri kendi yetkileriyle açılır (stok için `STOCK_VIEW`, dışa aktarma için `REPORT_EXPORT`, satış rakamları için `RETAIL_ANALYTICS_VIEW`). Bu kutuyu daha önce bir rolde işaretlemiş mağazada işaret veritabanında kalır ama hiçbir işlemi açmaz.

Denetim kayıtları listesini (`GET /api/audit-logs`) `AUDIT_LOG_VIEW` (Denetim kayıtlarını görme) açar. Yönetici bu kutuyu bir rolden kaldırınca o roldeki kullanıcı bir sonraki istekte listeyi göremez; kutuyu başka bir role verince o roldeki kullanıcı, Raporlar yetkisi olmasa da listeyi görür.

Yeni kullanıcı eklemek (Kullanıcılar ekranındaki **Yeni Kullanıcı Ekle**) `USER_MANAGE` (Kullanıcı, PIN ve rol yetkisi yönetimi) ister. Sunucu `USER_CREATE` yetkisini denetlemez; bu yüzden «Kullanıcı ekleme» kutusu **Rol yetkileri** ekranında yoktur. Bu kutuyu daha önce bir rolde işaretlemiş mağazada işaret veritabanında kalır ama hiçbir işlemi açmaz.

<!-- roller-tablosu:baslangic -->
| Yetki kodu | Bölüm | Yetki | Yönetici | Mağaza müdürü | Kasiyer | Satış personeli | Depo personeli | Sayım personeli |
| --- | --- | --- | :---: | :---: | :---: | :---: | :---: | :---: |
| `USER_VIEW` | Kullanıcılar | Kullanıcıları görme | ✓ | ✓ |  |  |  |  |
| `USER_CREATE` | — | Rol yetkileri ekranında listelenmez | ✓ |  |  |  |  |  |
| `USER_UPDATE` | — | Rol yetkileri ekranında listelenmez | ✓ |  |  |  |  |  |
| `USER_DELETE` | — | Rol yetkileri ekranında listelenmez | ✓ |  |  |  |  |  |
| `USER_MANAGE` | Kullanıcılar | Kullanıcı, PIN ve rol yetkisi yönetimi | ✓ |  |  |  |  |  |
| `PRODUCT_VIEW` | Ürün ve fiyat | Ürünleri görme | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `PRODUCT_CREATE` | Ürün ve fiyat | Ürün ekleme | ✓ | ✓ |  |  |  |  |
| `PRODUCT_UPDATE` | Ürün ve fiyat | Ürün düzenleme | ✓ | ✓ |  |  |  |  |
| `PRODUCT_DELETE` | Ürün ve fiyat | Ürün silme | ✓ |  |  |  |  |  |
| `BARCODE_MANAGE` | Ürün ve fiyat | Barkod yönetimi | ✓ |  |  |  |  |  |
| `PRICE_VIEW` | Ürün ve fiyat | Fiyatları görme | ✓ | ✓ | ✓ | ✓ |  |  |
| `COST_VIEW` | Ürün ve fiyat | Maliyet görme | ✓ | ✓ |  |  |  |  |
| `PRICE_UPDATE` | Ürün ve fiyat | Fiyat değiştirme | ✓ | ✓ |  |  |  |  |
| `STOCK_VIEW` | Stok ve sayım | Stok görme | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `STOCK_RECEIVE` | Stok ve sayım | Mal kabul | ✓ | ✓ |  |  | ✓ |  |
| `STOCK_DISPATCH` | Stok ve sayım | Stok çıkışı | ✓ | ✓ |  |  | ✓ |  |
| `STOCK_TRANSFER` | Stok ve sayım | Depolar arası transfer | ✓ | ✓ |  | ✓ | ✓ |  |
| `STOCK_ADJUST` | Stok ve sayım | Stok düzeltme | ✓ | ✓ |  |  |  |  |
| `STOCK_REVERSE` | Stok ve sayım | Stok hareketini geri alma | ✓ |  |  |  |  |  |
| `COUNT_CREATE` | Stok ve sayım | Sayım açma | ✓ | ✓ |  |  |  |  |
| `COUNT_SCAN` | Stok ve sayım | Sayımda okutma | ✓ | ✓ |  | ✓ | ✓ | ✓ |
| `COUNT_APPROVE` | Stok ve sayım | Sayım onaylama | ✓ | ✓ |  |  |  |  |
| `SUPPLIER_MANAGE` | Satın alma | Tedarikçi yönetimi | ✓ | ✓ |  |  |  |  |
| `PURCHASE_ORDER_MANAGE` | — | Rol yetkileri ekranında listelenmez | ✓ | ✓ |  |  |  |  |
| `PURCHASE_ORDER_VIEW` | Satın alma | Satın alma siparişlerini görme | ✓ |  |  |  |  |  |
| `PURCHASE_ORDER_CREATE` | Satın alma | Sipariş oluşturma | ✓ |  |  |  |  |  |
| `PURCHASE_ORDER_UPDATE` | — | Rol yetkileri ekranında listelenmez | ✓ |  |  |  |  |  |
| `PURCHASE_ORDER_APPROVE` | Satın alma | Sipariş onaylama | ✓ |  |  |  |  |  |
| `PURCHASE_ORDER_CANCEL` | Satın alma | Sipariş iptali | ✓ |  |  |  |  |  |
| `PURCHASE_ORDER_SEND` | — | Rol yetkileri ekranında listelenmez | ✓ |  |  |  |  |  |
| `PURCHASE_RECEIVE` | — | Rol yetkileri ekranında listelenmez | ✓ |  |  |  |  |  |
| `PURCHASE_OVER_RECEIVE` | Satın alma | Siparişten fazla mal kabul | ✓ |  |  |  |  |  |
| `SUPPLIER_RETURN_MANAGE` | Satın alma | Tedarikçiye iade | ✓ |  |  |  |  |  |
| `INVOICE_MATCH_MANAGE` | Satın alma | Fatura eşleştirme | ✓ |  |  |  |  |  |
| `INVOICE_APPROVE` | Satın alma | Fatura farkını onaylama ve reddetme | ✓ | ✓ |  |  |  |  |
| `SALE_CREATE` | Kasa ve satış | Satış kaydı açma | ✓ | ✓ | ✓ | ✓ |  |  |
| `SALE_VIEW` | — | Rol yetkileri ekranında listelenmez | ✓ | ✓ | ✓ | ✓ |  |  |
| `SALE_RETURN` | Kasa ve satış | Satış iadesi (genel) | ✓ | ✓ |  | ✓ |  |  |
| `RETAIL_POS_ACCESS` | Kasa ve satış | Kasa ekranını kullanma | ✓ | ✓ | ✓ | ✓ |  |  |
| `RETAIL_SALE_CREATE` | Kasa ve satış | Kasada satış yapma | ✓ | ✓ | ✓ | ✓ |  |  |
| `RETAIL_SALE_VIEW` | Kasa ve satış | Satış geçmişini görme | ✓ | ✓ | ✓ | ✓ |  |  |
| `RETAIL_SALE_CANCEL` | Kasa ve satış | Satış iptali | ✓ | ✓ |  |  |  |  |
| `RETAIL_SALE_RETURN` | Kasa ve satış | Kasada iade | ✓ | ✓ |  |  |  |  |
| `RETAIL_SALE_WITHOUT_DEVICE` | Kasa ve satış | Yazar kasaya göndermeden satış | ✓ | ✓ |  |  |  |  |
| `RETAIL_DISCOUNT_LINE` | Kasa ve satış | Satır indirimi | ✓ | ✓ |  | ✓ |  |  |
| `RETAIL_DISCOUNT_CART` | Kasa ve satış | Sepet indirimi | ✓ | ✓ |  |  |  |  |
| `RETAIL_PRICE_OVERRIDE` | Kasa ve satış | Satışta fiyat değiştirme | ✓ | ✓ |  |  |  |  |
| `RETAIL_RECEIPT_PRINT` | Kasa ve satış | Fiş yazdırma | ✓ | ✓ | ✓ | ✓ |  |  |
| `RETAIL_RECEIPT_REPRINT` | Kasa ve satış | Fişi yeniden yazdırma | ✓ | ✓ | ✓ | ✓ |  |  |
| `RETAIL_FISCAL_DEVICE_MANAGE` | Kasa ve satış | Yazar kasa tanımlama | ✓ | ✓ |  |  |  |  |
| `RETAIL_EINVOICE_ISSUE` | Kasa ve satış | e-Arşiv faturası kesme | ✓ | ✓ | ✓ | ✓ |  |  |
| `RETAIL_REGISTER_OPEN` | Kasa ve satış | Kasa açma | ✓ | ✓ | ✓ | ✓ |  |  |
| `RETAIL_REGISTER_CLOSE` | Kasa ve satış | Kasa kapatma | ✓ | ✓ | ✓ | ✓ |  |  |
| `RETAIL_REGISTER_VIEW` | Kasa ve satış | Kasaları görme | ✓ | ✓ | ✓ | ✓ |  |  |
| `RETAIL_MANAGER_OVERRIDE` | Kasa ve satış | Yönetici onayı verme (PIN) | ✓ | ✓ |  |  |  |  |
| `RETAIL_CAMPAIGN_VIEW` | Kampanya ve müşteri | Kampanyaları görme | ✓ | ✓ |  |  |  |  |
| `RETAIL_CAMPAIGN_MANAGE` | Kampanya ve müşteri | Kampanya yönetimi | ✓ | ✓ |  |  |  |  |
| `RETAIL_CUSTOMER_VIEW` | Kampanya ve müşteri | Müşterileri görme | ✓ | ✓ | ✓ | ✓ |  |  |
| `RETAIL_CUSTOMER_CREATE` | Kampanya ve müşteri | Müşteri ekleme | ✓ | ✓ | ✓ | ✓ |  |  |
| `RETAIL_CASH_IN` | Kasa ve satış | Kasaya para girişi | ✓ | ✓ |  |  |  |  |
| `RETAIL_CASH_OUT` | Kasa ve satış | Kasadan para çıkışı | ✓ | ✓ |  |  |  |  |
| `RETAIL_CLOSE_REPORT_VIEW` | Kasa ve satış | Gün sonu raporunu görme | ✓ | ✓ |  |  |  |  |
| `RETAIL_FULL_REVERSAL` | — | Rol yetkileri ekranında listelenmez | ✓ |  |  |  |  |  |
| `RETAIL_REPORT_VIEW` | Rapor ve sistem | Mağaza raporları | ✓ | ✓ |  |  |  |  |
| `PRICE_LIST_VIEW` | Ürün ve fiyat | Fiyat listelerini görme | ✓ | ✓ |  |  |  |  |
| `PRICE_LIST_MANAGE` | Ürün ve fiyat | Fiyat listesi yönetimi | ✓ | ✓ |  |  |  |  |
| `PRICE_CHANGE_APPROVE` | — | Rol yetkileri ekranında listelenmez | ✓ |  |  |  |  |  |
| `CUSTOMER_GROUP_MANAGE` | Kampanya ve müşteri | Müşteri grubu yönetimi | ✓ | ✓ |  |  |  |  |
| `LOYALTY_VIEW` | Kampanya ve müşteri | Sadakat puanını görme | ✓ | ✓ | ✓ | ✓ |  |  |
| `LOYALTY_ADJUST` | — | Rol yetkileri ekranında listelenmez | ✓ |  |  |  |  |  |
| `GIFT_CARD_ISSUE` | Kasa ve satış | Hediye kartı satma | ✓ | ✓ |  |  |  |  |
| `GIFT_CARD_REDEEM` | Kasa ve satış | Hediye kartı ile ödeme alma | ✓ | ✓ | ✓ | ✓ |  |  |
| `REPLENISHMENT_VIEW` | Stok ve sayım | Sipariş önerilerini görme | ✓ | ✓ |  |  |  |  |
| `REPLENISHMENT_CREATE` | Stok ve sayım | Sipariş önerisi oluşturma | ✓ | ✓ |  |  |  |  |
| `STOCK_REQUEST_CREATE` | Stok ve sayım | Stok talebi açma | ✓ | ✓ |  |  |  |  |
| `STOCK_REQUEST_APPROVE` | Stok ve sayım | Stok talebi onaylama | ✓ | ✓ |  |  |  |  |
| `RETAIL_ANALYTICS_VIEW` | Rapor ve sistem | Satış analizleri | ✓ | ✓ |  |  |  |  |
| `CAMPAIGN_ANALYTICS_VIEW` | — | Rol yetkileri ekranında listelenmez | ✓ |  |  |  |  |  |
| `POS_TEST_LAB_ACCESS` | Test | Kasa test laboratuvarı | ✓ |  |  |  |  |  |
| `LABEL_PRINT` | — | Rol yetkileri ekranında listelenmez | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| `REPORT_VIEW` | — | Rol yetkileri ekranında listelenmez | ✓ | ✓ |  |  |  |  |
| `REPORT_EXPORT` | Rapor ve sistem | Rapor dışa aktarma | ✓ | ✓ |  |  |  |  |
| `SETTINGS_MANAGE` | Rapor ve sistem | Ayarlar ve tanımlar | ✓ |  |  |  |  |  |
| `AUDIT_LOG_VIEW` | Rapor ve sistem | Denetim kayıtlarını görme | ✓ | ✓ |  |  |  |  |

| Rol | Yetki sayısı |
| --- | ---: |
| Yönetici | 84 |
| Mağaza müdürü | 61 |
| Kasiyer | 19 |
| Satış personeli | 23 |
| Depo personeli | 7 |
| Sayım personeli | 3 |
| Toplam yetki kodu | 84 |
<!-- roller-tablosu:bitis -->
