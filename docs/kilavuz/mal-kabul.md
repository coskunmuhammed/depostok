# Mal Kabul

Menü: **Mal Kabul** · Adres: `/goods-receipts` · Ekranı açan yetki: `STOCK_RECEIVE`

## Ne işe yarar

Tedarikçiden gelen irsaliyeyi depoya kaydeder. Sihirbaz, onaylı bir satın alma siparişini seçer, irsaliyedeki her ürünü barkodla okutur, sağlam, hasarlı ve reddedilen adetleri ayırır ve sağlam ürünleri bir rafa, hasarlıları karantina rafına yerleştirir. Kesinleşince stok artar, irsaliye kaydı **Tamamlandı** durumuna geçer ve siparişin teslim durumu (**Teslim Alındı** ya da kısmi) satın alma siparişinde görünür. Telefondan aynı işin kısa hâli için [el terminali mal kabul](mobil-mal-kabul.md) ekranı vardır.

![Mal Kabul ekranının seed verisiyle görünümü](ekran/mal-kabul.png)

## Hangi yetki neyi açar

| İşlem | Yetki |
| --- | --- |
| Mal kabul listesini görmek ve sihirbazı açmak | `STOCK_RECEIVE` |
| İrsaliyeyi kaydetmek ve stoğa aktarmak (**Kesinleştir**) | `STOCK_RECEIVE` |
| Siparişin kalanından fazla teslimat kabul etmek | `PURCHASE_OVER_RECEIVE` |

> **Eksik yetki:** sihirbaz siparişleri `PURCHASE_ORDER_VIEW` ile yükler; bu yetki varsayılan olarak yalnızca **Yönetici** rolündedir. Bu yüzden **Depo personeli** ve **Mağaza müdürü** sihirbazda sipariş göremez ve masaüstünden kabul yapamaz. Bu sorun ayrı bir iş olarak takip edilir.

Varsayılan rollerde `STOCK_RECEIVE` **Yönetici**, **Mağaza müdürü** ve **Depo personeli** rollerindedir. `PURCHASE_OVER_RECEIVE` varsayılan olarak yalnızca **Yönetici** rolündedir; **Mağaza müdürü** ve **Depo personeli** siparişin kalanından fazlasını kabul edemez. Roller ve yetkiler [roller.md](../roller.md) dosyasında listelenir.

## Adım adım kullanım

Liste ekranında **Yeni Mal Kabul Başlat**'a basın. Sihirbaz altı adımdan oluşur ve üstteki adım çubuğundan geri dönülebilir.

1. **Sipariş Seç**: **Satın Alma Siparişi** listesinden siparişi seçin. Listede yalnızca onaylı ve henüz teslim alınmamış kalemi olan siparişler görünür. Siparişte depo yoksa **Teslim Alan Depo** alanı bu adımda çıkar; onu da seçin.
2. **İrsaliye Bilgisi**: **Tedarikçi İrsaliye Numarası** alanını doldurun. İrsaliye numarası aynı tedarikçi için daha önce kullanılmışsa kaydedilmez.
3. **Barkod Okut**: ürün barkodunu okutun ya da yazıp Enter'a basın. Her okutma sipariş satırının **Sağlam** adedini bir artırır. Ürün siparişte yoksa *'… bu siparişteki bir ürünle eşleşmiyor.'* uyarısı çıkar. **Sipariş kalanının tümünü kabul et** düğmesi her satırı kalan adede çeker.
4. **Kabul Ayrımı**: her satır için **Sağlam Kabul**, **Hasarlı Kabul** ve **Reddedilen** adetlerini girin. Reddedilen adet stoğa girmez.
5. **Raf & Karantina**: **Sağlam Ürün Yerleştirilecek Raf** listesinden sağlam ürünlerin yerleşeceği rafı seçin; bu liste karantina raflarını göstermez. Hasarlı adet varsa **Hasarlı Ürün Karantina Lokasyonu** listesinden karantina rafını seçin. Bu liste yalnız deponun karantina raflarını gösterir; depoda tek karantina rafı varsa o seçili gelir.
6. **Önizleme**: irsaliye özetini kontrol edin ve **Kesinleştir ve Stoklara Aktar**'a basın.

Kesinleşince liste yenilenir ve kayıt listeye düşer. Kayıt **Durum** sütununda **Tamamlandı** olarak görünür; siparişin teslim durumu (**Teslim Alındı** ya da kısmi) satın alma siparişinde izlenir.

**Kesinleştir** düğmesi listede yalnızca taslak durumundaki kayıtta çıkar; bu kayıt, stoğa aktarılamamış bir irsaliyedir (aşağıya bakın).

## Taslak mal kabul

Sihirbaz ayrı bir **Taslak Kaydet** düğmesi sunmaz. Kayıt iki adımda yazılır: önce taslak oluşturulur, hemen ardından stoğa aktarılır. Stoğa aktarma başarısız olursa taslak kalır ve ekranda şu uyarı çıkar: *'İrsaliye taslak olarak kaydedildi ama stoklara aktarılamadı'*. Bu durumda:

1. Listede aynı kaydı bulun. Durumu **Taslak** olur.
2. Ekranda yazan hatayı okuyup nedenini giderin.
3. **Kesinleştir**'e basın. Aynı irsaliye numarası ikinci kez girilmez.

Taslak kayıtta stok değişmez.

## Sık hatalar

- **Siparişe ait ürün listede yok.** Yalnızca onaylı ve kalanı olan siparişler görünür. Sipariş onaylanmamışsa önce satın alma ekranında onaylayın.
- **Kaydetme olmuyor: "Sağlam ürünlerin yerleştirileceği rafı seçin."** Raf seçilmeden kayıt yapılmaz; hasarlı adet olsa bile sağlam raf gerekir.
- **"Hasarlı ürünler için karantina lokasyonu seçin."** Hasarlı adet girildiyse karantina rafı zorunludur. Karantina listesi boşsa depoda karantina rafı yoktur; ekran bunu yazar. [Ayarlar](ayarlar.md#karantina-rafı-eklemek) ekranından depoya türü **Karantina (satılamaz)** olan bir raf ekleyin.
- **"Fazla teslimat engellendi."** Kabul edilen miktar siparişin kalanını aşıyor. Fazla kabul için `PURCHASE_OVER_RECEIVE` yetkisi gerekir; yetkisi olmayan kullanıcı adedi düzeltmelidir.
- **"Aynı tedarikçi için … numaralı irsaliye kaydı zaten mevcut."** İrsaliye numarası daha önce kullanılmış. Taslak varsa onu kesinleştirin; yoksa numarayı doğrulayın.
- **Liste boş.** Sihirbaz yalnızca onaylı siparişleri gösterir. Siparişi olmayan bir mal için **Mal kabul bekleyen onaylı sipariş yok.** mesajı çıkar.
- **Reddedilen adet stokta görünmüyor.** Bu doğrudur: reddedilen adet stoğa girmez; irsaliye yine de kaydedilir.
- **Kesinleştir düğmesi çalışmıyor.** Kayıt zaten stoğa aktarılmış olabilir. Önce durumuna bakın; yalnızca taslak durumundaki kayıt kesinleştirilebilir.

## Bilinen sorunlar

- **Karantina rafı olmayan depoda hasarlı adet normal rafa girebilir.** Listedeki **Kesinleştir** düğmesi karantina rafı göndermez; hasarlı adet deponun karantina rafına girer. Depoda karantina rafı yoksa hasarlı adet sağlam rafa girer. Bu sorun ayrı bir iş olarak takip edilir.
- **Stok ekranındaki «Mal Kabul Yap» düğmesi sihirbazı açmaz**; yalnızca bu listeyi açar. Sihirbaz için **Yeni Mal Kabul Başlat**'ı kullanın.
- **Listedeki göz simgesi** kayıt ayrıntısı açmaz; yalnızca irsaliye numarasını gösteren bir uyarı çıkarır. Ayrıntı için kaydın durumunu ve stok hareketlerini [stok](stok.md) ekranından izleyin.

## İlgili kararlar

- [Fatura eşleştirme ve uyuşmazlık](../KARARLAR.md#fatura-eşleştirme-ve-uyuşmazlık): mal kabulün faturayla eşleşmesi.
- [Fatura eşleştirme](../kurallar.md#fatura-eşleştirme): iskonto ve fiyat alanlarının mal kabulden gelişi.
