# Mobil mal kabul

Menü: **Mobil Terminal** → **Mal Kabul** · Adres: `/mobile/receive` · Kayıt için yetki: `STOCK_RECEIVE`

## Ne işe yarar

Tedarikçinin irsaliyesini telefondan kaydeder. Ürünler barkodla okutulur, her kalem için sağlam, hasarlı ve reddedilen adet girilir ve kayıt iki adımda yazılır: önce taslak oluşturulur, hemen ardından stoğa aktarılır. Siparişli kabulde kalemin birim maliyeti siparişten gelir; siparişsiz kabulde irsaliyedeki birim fiyat yazılır.

![Mobil mal kabul ekranı](ekran/mobil-mal-kabul.png)

Ayrıntılı masaüstü akışı için [mal kabul](mal-kabul.md) sayfasına bakın.

## Hangi yetki neyi açar

| İşlem | Yetki |
| --- | --- |
| Kaydı kesinleştirmek | `STOCK_RECEIVE` |
| Ürün barkodunu okutup adını ve SKU'sunu görmek | `PRODUCT_VIEW` |
| Birim maliyeti ürün kartından doldurmak | `COST_VIEW` |
| Siparişten fazla adet kabul etmek | `PURCHASE_OVER_RECEIVE` |
| Tedarikçi listesini yüklemek | `SUPPLIER_MANAGE` |
| Siparişli kabul için onaylı sipariş listesini görmek | `PURCHASE_ORDER_VIEW` |

`COST_VIEW` yoksa birim maliyet kutusu boş gelir ve siz irsaliyedeki birim fiyatı yazarsınız. Varsayılan rollerde `COST_VIEW` **Yönetici** ve **Mağaza müdürü** rollerindedir. Tedarikçi listesi `SUPPLIER_MANAGE` ile, onaylı sipariş listesi `PURCHASE_ORDER_VIEW` ile yüklenir. `SUPPLIER_MANAGE` **Yönetici** ve **Mağaza müdürü** rollerindedir; `PURCHASE_ORDER_VIEW` yalnız **Yönetici** rolündedir. Bu yüzden Depo personeli telefonda tedarikçi seçemez ve kabulü bu ekranda tamamlayamaz. **Mağaza müdürü** yalnız siparişsiz kabul yapabilir; siparişli kabul yalnız **Yönetici** tarafından yapılır. Bu sorun ayrı bir iş olarak takip edilir.

## Adım adım kullanım

1. **Satın Alma Siparişi (Opsiyonel)** alanında siparişi seçin ya da boş bırakın. Listede yalnızca onaylı siparişler görünür.
2. **Tedarikçi Firma** ve **Depo** seçin.
3. **İrsaliye Belge Numarası**'nı yazın.
4. **Barkod** alanına ürün barkodunu okutun ya da yazıp **Ekle**'ye basın. Aynı barkod tekrar okutulursa o kalemin adedi artar.
5. Her kalem için **Kabul** (sağlam), **Hasarlı** ve **Red** adetlerini kontrol edin. Sağlam adetler deponun ilk normal rafına, hasarlı adetler deponun karantina rafına girer. Depoda karantina rafı yoksa hasarlı adetler de normal rafa girer; karantina rafı [Ayarlar](ayarlar.md#karantina-rafı-eklemek) ekranından eklenir.
6. Siparişsiz kabulde **Birim Maliyet**'i yazın: `152,50` gibi, en çok iki ondalıkla. Binlik ayraçlı (`1.234,50`) değer kabul edilmez.
7. **İrsaliye Mal Kabulünü Kesinleştir**'e basın. Başarılıysa *'Mal kabul başarıyla kesinleştirildi! (Kabul No: …)'* mesajı çıkar.

## Sık hatalar

- **"Lütfen tedarikçi, depo, irsaliye numarası ve en az 1 mal kabul kalemi giriniz."** Dört alandan biri eksik ya da hiç kalem okutulmamış.
- **"Birim maliyeti eksik ya da hatalı kalem var…"** Siparişsiz kalemde birim maliyet boş ya da biçimi yanlış. `152,50` yazın. `1.000` gibi binlik ayraçlı değer reddedilir; bin lira için `1000` yazın.
- **"Ürünün kayıtlı alış fiyatı yok."** Ürünün maliyeti kayıtlı değil; irsaliyedeki birim fiyatı yazın.
- **"Maliyeti görme yetkiniz yok."** Birim maliyeti sizin yazmanız gerekir.
- **Kabul sonrası aynı irsaliyeyi tekrar göndermek.** Aynı tedarikçi ve irsaliye numarası ikinci kez kaydedilmez. Kayıt zaten yazılmış olabilir; listeden kontrol edin.
- **Sipariş listede yok.** Yalnızca onaylı siparişler görünür. Kısmen teslim alınmış siparişler bu ekranda görünmez; onları [masaüstü mal kabul](mal-kabul.md) ekranından kabul edin.
- **Okutulan adet siparişten fazla.** Telefonda okutma sayısını sınırlayan bir kontrol yoktur. Fazla kabul için `PURCHASE_OVER_RECEIVE` yetkisi gerekir; yetkiniz yoksa sunucu kaydı reddeder.

## Bilinen sorunlar

- Kayıt tamamlanamazsa taslak sunucuda kalır ve ekran hatayı gösterir. Taslağı masaüstü **Mal Kabul** listesinde **Taslak** durumunda bulup **Kesinleştir** ile tamamlayın. Aynı irsaliyeyi yeniden göndermek, tedarikçi ve irsaliye numarasının tekilliği nedeniyle reddedilir.
