# Mobil mal kabul

Menü: **Mobil Terminal** → **Mal Kabul** · Adres: `/mobile/receive` · Kayıt için yetki: `STOCK_RECEIVE`

## Ne işe yarar

Tedarikçinin irsaliyesini telefondan kaydeder. Ürünler barkodla okutulur, her kalem için sağlam, hasarlı ve reddedilen adet girilir ve kayıt tek adımda hem oluşturulur hem stoğa aktarılır. Siparişli kabulde kalemin birim maliyeti siparişten gelir; siparişsiz kabulde irsaliyedeki birim fiyat yazılır.

![Mobil mal kabul ekranı](ekran/mobil-mal-kabul.png)

Masaüstü sihirbazındaki gibi bir taslak adımı yoktur: **İrsaliye Mal Kabulünü Kesinleştir**'e basılınca kayıt yazılır ve stok artar. Ayrıntılı masaüstü akışı için [mal kabul](mal-kabul.md) sayfasına bakın.

## Hangi yetki neyi açar

| İşlem | Yetki |
| --- | --- |
| Kaydı kesinleştirmek | `STOCK_RECEIVE` |
| Ürün barkodunu okutup adını ve SKU'sunu görmek | `PRODUCT_VIEW` |
| Birim maliyeti ürün kartından doldurmak | `COST_VIEW` |
| Siparişten fazla adet kabul etmek | `PURCHASE_OVER_RECEIVE` |

`COST_VIEW` yoksa birim maliyet kutusu boş gelir ve siz irsaliyedeki birim fiyatı yazarsınız. Varsayılan rollerde `COST_VIEW` yalnızca **Yönetici** rolündedir.

## Adım adım kullanım

1. **Satın Alma Siparişi (Opsiyonel)** alanında siparişi seçin ya da boş bırakın. Listede yalnızca onaylı siparişler görünür.
2. **Tedarikçi Firma** ve **Depo** seçin.
3. **İrsaliye Belge Numarası**'nı yazın.
4. **Barkod** alanına ürün barkodunu okutun ya da yazıp **Ekle**'ye basın. Aynı barkod tekrar okutulursa o kalemin adedi artar.
5. Her kalem için **Kabul** (sağlam), **Hasarlı** ve **Red** adetlerini kontrol edin.
6. Siparişsiz kabulde **Birim Maliyet**'i yazın: `152,50` gibi, en çok iki ondalıkla. Binlik ayraçlı (`1.234,50`) değer kabul edilmez.
7. **İrsaliye Mal Kabulünü Kesinleştir**'e basın. Başarılıysa *'Mal kabul başarıyla kesinleştirildi! (Kabul No: …)'* mesajı çıkar.

## Sık hatalar

- **"Lütfen tedarikçi, depo, irsaliye numarası ve en az 1 mal kabul kalemi giriniz."** Dört alandan biri eksik ya da hiç kalem okutulmamış.
- **"Birim maliyeti eksik ya da hatalı kalem var…"** Siparişsiz kalemde birim maliyet boş ya da biçimi yanlış. `152,50` yazın; `1.000` ise bin değil bir lira okunur, `1000` yazın.
- **"Ürünün kayıtlı alış fiyatı yok."** Ürünün maliyeti kayıtlı değil; irsaliyedeki birim fiyatı yazın.
- **"Maliyeti görme yetkiniz yok."** Birim maliyeti sizin yazmanız gerekir.
- **Kabul sonrası aynı irsaliyeyi tekrar göndermek.** Aynı tedarikçi ve irsaliye numarası ikinci kez kaydedilmez. Kayıt zaten yazılmış olabilir; listeden kontrol edin.
- **Sipariş listede yok.** Yalnızca onaylı siparişler görünür. Kısmen teslim alınmış siparişler bu ekranda görünmez; onları [masaüstü mal kabul](mal-kabul.md) ekranından kabul edin.
- **Okutulan adet siparişten fazla.** Telefonda okutma sayısını sınırlayan bir kontrol yoktur. Fazla kabul için `PURCHASE_OVER_RECEIVE` yetkisi gerekir; yetkiniz yoksa sunucu kaydı reddeder.

## Bilinen sorunlar

- Kayıt tamamlanamazsa taslak sunucuda kalır ve ekran hatayı gösterir. Yeniden göndermeden önce Bekleyen taslaklar ekranına bakın; aynı irsaliye iki kez işlenirse stok iki kez artar.

## Kurallar

**Mobil Mal Kabul** ekranı (`/mobile/receive`) irsaliyeyi telefondan kaydeder. Siparişsiz kabulde tedarikçi, depo ve irsaliye numarası seçilir, ürünler barkodla okutulur; aynı barkod yeniden okutulunca o kalemin adedi artar.

- Okutulan kalem ürünün adını, çeşidin SKU'sunu ve birim maliyetini gösterir. Maliyet görme yetkisi (`COST_VIEW`) olan kullanıcıda birim maliyet çeşidin maliyet fiyatıyla, o yoksa ürünün alış fiyatıyla dolar ve değiştirilebilir.
- Bu yetkisi olmayan kullanıcıda ve kayıtlı maliyeti olmayan üründe kutu boş gelir; birim maliyet irsaliyeden yazılır. Birim maliyeti boş kalem varken kabul kesinleşmez; boş maliyetin yerine 0 yazılmaz.
- Birim maliyet virgülle ya da noktayla, en çok iki ondalıkla yazılır (`152,50`). Binlik ayraçlı (`1.234,50`) ya da başka biçimde yazılan değer kabul edilmez ve kalem hatalı sayılır.
- Siparişten gelen kalemin birim maliyeti siparişteki fiyattır ve ekranda değiştirilmez.
