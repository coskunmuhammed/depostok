# Ürünler

Menü: **Ürünler** · Adres: `/products` · Ekranı açan yetki: `PRODUCT_VIEW`

## Ne işe yarar

Mağazanın ürün kartlarını tutar. Bir ürün bir **ana ürün** kartıdır (SKU, ad, marka, kategori, KDV, fiyatlar, kritik stok seviyesi); her beden ve renk kombinasyonu ise bir **varyant** olur ve kendi barkodu ile stok kaydına sahiptir. Liste ürünün toplam stokunu ve varyant sayısını gösterir. **Detay** ile ürünün beden-renk matrisi, barkodları, stok ve hareket geçmişi açılır.

![Ürün ve varyant yönetimi ekranının seed verisiyle görünümü](ekran/urunler.png)

Çok sayıda ürünü dosyadan almak için [İçe Aktarma](ice-aktarma.md) kullanılır. Bu ekranda ürün düzenleme ve silme düğmesi yoktur; fiyat ve ad değişiklikleri içe aktarmayla yapılır.

## Hangi yetki neyi açar

| İşlem | Yetki |
| --- | --- |
| Listeyi ve **Detay**'ı görmek | `PRODUCT_VIEW` |
| **Yeni Ürün Oluştur** ve **Varyant Üret** | `PRODUCT_CREATE` |
| **Detay** içindeki fiyat bilgisi | `PRICE_VIEW` |
| **Detay** içindeki **Denetim Kayıtları** sekmesi | `AUDIT_LOG_VIEW` |

`PRODUCT_VIEW` altı varsayılan rolün hepsinde vardır. `PRODUCT_CREATE` yalnızca **Yönetici** ve **Mağaza müdürü** rollerindedir; **Depo personeli** ve **Sayım personeli** ürün oluşturamaz. Roller [roller.md](../roller.md) dosyasında listelenir.

## Adım adım kullanım

### Yeni ürün oluşturma

1. **Yeni Ürün Oluştur**'a basın.
2. Formu doldurun: **Ürün adı**, **Stok kodu (SKU)**, **Marka** (boş bırakılırsa *Markasız*), **Kategori** (boş bırakılırsa *Kategorisiz*), **Alış fiyatı (TL)**, **Satış fiyatı (TL)**, **KDV (%)** (varsayılan 20), **Kritik stok seviyesi** (varsayılan 5), **Sezon**.
3. Varyant üretmek için **Bedenler (virgülle)** ve **Renkler (virgülle)** alanlarını doldurun, örneğin `S, M, L` ve `Siyah, Beyaz`.
4. **Kaydet**'e basın. Ürün ve varyantlar birlikte oluşur. Her varyant bir SKU ve bir EAN-13 barkod alır.

Fiyat alanlarına `152,50` gibi yazın; binlik ayırıcılı (`1.234,50`) tutar kabul edilmez. Bin lira `1000` diye yazılır ([tutar girişi kuralları](../kurallar.md#ekranda-tutar-girişi)).

### Mevcut ürüne varyant ekleme

1. Listede ürünün **Detay** düğmesine basın.
2. **Beden-Renk Matrisi** sekmesinde yeni bedenleri ve renkleri girip **Varyant Üret**'e basın.
3. Sistem her yeni kombinasyon için SKU ve barkod üretir.

### Ürünü incelemek

**Detay** çekmecesinde sekmeler şunlardır: **Genel Bilgiler**, **Beden-Renk Matrisi**, **Barkodlar**, **Stok**, **Hareket Geçmişi** ve **Denetim Kayıtları**. Stok sekmesi her varyantın depo ve raf bazındaki adedini gösterir.

## Sık hatalar

- **"'…' stok kodlu ürün bu firmada zaten mevcut."** Aynı SKU ile ikinci ürün açılamaz. Mevcut ürünü bulup **Detay**'dan inceleyin ya da içe aktarmayla güncelleyin.
- **"Varyant üretmek için hem beden hem renk girin."** Varyant için iki alan da dolu olmalıdır.
- **"Alış fiyatı anlaşılmadı." / "Satış fiyatı anlaşılmadı."** Tutarı kontrol edin; virgülden sonra en çok iki hane yazın.
- **"Ürün oluşturuldu, varyantlar üretilemedi."** Ürün kaydı açıldı, varyant adımı başarısız oldu. Ürün zaten kayıtlıdır; aynı formu tekrar göndermek mevcut ürünü kullanır. Ardından **Detay** ile varyantları **Varyant Üret** ile tamamlayın.
- **Varyant sayısı istediğinizden az.** Aynı beden ve renk çifti zaten varsa sistem onu atlar ve uyarı vermez.
- **Silme düğmesi yok.** Bu ekranda ürün silinemez.

## Bilinen sorunlar

- Ekranda ürün düzenleme formu yoktur. Ad, marka, KDV ve fiyat değişikliği yalnızca [İçe Aktarma](ice-aktarma.md) ile yapılır.
- **Detay**'daki **Barkodlar** sekmesi barkod ekleme ya da değiştirme sunmaz; barkod değişikliği şu an arayüzden yapılamaz.

## İlgili kararlar

- Bu ekran için karar kaydında ayrı bir karar yoktur. Fiyat ve tutar girişi kuralları [ekran kuralları](../kurallar.md#ekranda-tutar-girişi) belgesindedir.
