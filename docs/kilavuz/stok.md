# Stok

Menü: **Stok** · Adres: `/stock-control` · Ekranı açan yetki: `STOCK_VIEW`

## Ne işe yarar

**Stok Kontrol Merkezi** her ürün varyantının depo ve raf bazında durumunu gösterir: **Fiziksel** (rafta duran), **Rezerve** (satış ya da sipariş için ayrılmış), **Satılabilir** ve **Karantina** adetleri. Ekranın üstünde akıllı stok uyarıları çıkar: kritik stok ve yeniden sipariş önerileri. Elle stok düzeltmesi, hareket geçmişi ve geri alma da bu ekrandan yapılır.

![Stok Kontrol Merkezi'nin seed verisiyle görünümü](ekran/stok.png)

## Hangi yetki neyi açar

| İşlem | Yetki |
| --- | --- |
| Ekranı ve stok listesini görmek, uyarıları okumak, hareket geçmişini açmak | `STOCK_VIEW` |
| Manuel stok düzeltmesi (artış ya da azalış) | `STOCK_ADJUST` |
| Bir hareketi geri almak | `STOCK_REVERSE` |
| **Mal Kabul Yap** ve **Transfer Et** düğmeleri | Ekranın kendisi `STOCK_VIEW` ister; düğmelerin açtığı ekranlar kendi yetkisini ister ([mal kabul](mal-kabul.md), [transferler](transferler.md)) |

Yetkisi olmayan kullanıcı düzeltme ve geri alma işlemini yapamaz; sunucu isteği `403` ile reddeder. **Geri Al** düğmesi, `STOCK_REVERSE` yetkisi olmayan kullanıcıya da görünebilir; bu bilinen bir durumdur ve düğmeye basmak işlemi yapmaz, yalnızca reddedilir.

## Adım adım kullanım

1. Menüden **Stok**'u açın. Üstte **Akıllı Stok Öneri Motoru Bildirimleri** kutusu varsa her satırda ürün, varyant SKU'su ve öneri yazılıdır.
2. Listeyi daraltmak için **Tüm Durumlar** (Eksi Stok, Normal Stok, Kritik Stok, Stoksuz, Karantinada) ya da **Tüm Depolar** seçicisini kullanın. Arama kutusuna ürün adı, SKU, barkod ya da raf kodu yazıp Enter'a basın.
3. Bir satırda **Manuel Stok Düzeltme** (ayar ikonu) düğmesine basın:
   - **Düzeltme Türü**: *Manuel Stok Artışı (Sayım Fazlası / Giriş)* ya da *Manuel Stok Azalışı (Fire / Kayıp / Hasar)*.
   - **Adet**: en az 1 tam sayı.
   - **Açıklama / Sebep**: en az 5 karakter. Bu metin denetim kaydına yazılır.
   - **Düzeltmeyi Kaydet**'e basın. Stok hemen güncellenir.
4. Bir satırda **Hareket Geçmişi** (saat ikonu) düğmesine basın. Çekmecede o varyantın hareketleri, tarihleri ve kullanıcıları listelenir.
5. Geri alınabilen bir hareketin yanında **Geri Al**'a basın, **Geri alma sebebi** kutusuna en az 5 karakter yazın ve **Hareketi Geri Al**'a basın. Geri alma kendi hareketi olarak yazılır; eski hareket silinmez, **Geri alındı** olarak işaretlenir.
6. Listeyi dışa almak için **CSV Dışa Aktar**'ı kullanın. Dosya listede o an görünen satırları içerir.

## Sık hatalar

- **Geri Al düğmesi görünmüyor.** Satış, satış iadesi, mal kabul, tedarikçi iadesi ve sayım düzeltmesi hareketleri burada geri alınmaz; bunlar kendi belgesinden düzeltilir. Geri alınmış ya da bir geri alma olan hareket için de düğme çıkmaz. Ayrıca düzeltme ya da geri alma için yetkiniz olmalıdır.
- **Kaydetme olmuyor, sebep reddediliyor.** Açıklama ve geri alma sebebi en az 5 karakter olmalıdır.
- **Uyarı kaybolmadı.** Uyarılar ekran açıldığında hesaplanır; zamanlanmış bir iş yoktur. Stok düzeldikten sonra ekranı yeniden açın.
- **Adet/gün ve tükenme süresi beklediğinizden farklı.** Depodan mağazaya taşıma satış hızına sayılmaz; satış, tedarikçi iadesi ve imha sayılır.
- **Filtre sonucu boş.** Filtreler birlikte çalışır. **Tüm Durumlar** ve **Tüm Depolar** seçili olduğunda arama kutusunu temizleyin.

## Akıllı stok uyarıları

- **Kritik stok:** satılabilir stok ürünün kritik seviyesinde ya da altında.
- **Yeniden sipariş:** stok kritik seviyenin üstünde, ama eldeki stok ile açık satın alma siparişlerinin toplamı yeniden sipariş noktasında ya da altında. Nokta, son 30 günün günlük ortalama çıkışı × 7 gün + kritik seviyedir. Önerilen miktar toplamı noktanın bir haftalık çıkış üstüne çıkarır.
- Her uyarı varyant ve tür başına bir kez bildirim olarak da yazılır. Stok düzelip yeniden düşerse bildirim yeniden açılır.

Çıkış hızı, son 30 günün satış, tedarikçi iadesi ve imha hareketlerinden hesaplanır.

## Bilinen sorunlar

- **Geri alma kuralları yalnızca ekranda uygulanır.** Satış, mal kabul ya da sayım düzeltmesi hareketi ekranda geri alınamaz; ama sunucu bu türleri ayırt etmez. `STOCK_REVERSE` yetkisi olan biri bu hareketlerin kimliğiyle geri alma isteği gönderirse işlem kabul edilir. Bu sorun ayrı bir iş olarak takip edilir; düzelene kadar bu hareketleri belgelerinden düzeltin.

## İlgili kararlar

- [Stok bildirimleri](../KARARLAR.md#stok-bildirimleri): uyarı kuralları, öneri miktarı ve depodan mağazaya taşımanın satış hızına sayılmaması.
- [İçe Aktarma](ice-aktarma.md#dosya-biçimleri-ve-kurallar): CSV dışa aktarma kuralları.

## Uyarı hesabının kuralları

Stok uyarıları `GET /api/v1/stock/alerts` çağrıldığında (stok ekranı açıldığında) hesaplanır. Aynı çağrı bildirimleri de yazar; arka planda çalışan bir zamanlayıcı yoktur.

- **Kritik stok:** satılabilir stok ürünün kritik seviyesinde veya altındaysa.
- **Yeniden sipariş:** stok kritik seviyenin üstünde, ama açık satın alma siparişiyle toplamı yeniden sipariş noktasında veya altındaysa. Nokta, günlük ortalama çıkış × 7 gün + kritik seviyedir. Önerilen miktar toplamı noktanın bir haftalık çıkış üstüne çıkarır.
- **Çıkış hızı:** son 30 günün satış, tedarikçi iadesi ve imha hareketleri. Depodan mağazaya taşıma sayılmaz.
- **Bildirim:** uyarı sürdüğü sürece varyant ve uyarı türü başına bir kez yazılır. Stok düzeldikten sonraki ilk hesaplamada anahtar boşaltılır ve yeni düşüş yeniden bildirilir.

Bu davranışlardaki seçimlerin tarihi ve gerekçesi [KARARLAR.md](../KARARLAR.md) dosyasındadır.
