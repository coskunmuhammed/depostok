# Satın Alma Siparişleri

**Menü:** Satın Alma · **Adres:** `/purchase-orders` · [İçindekiler](README.md)

![Satın Alma Siparişleri ekranı](ekran/satin-alma.png)

## Ne işe yarar

Tedarikçiye verilecek satın alma siparişlerini tutar. Sipariş **Taslak** olarak açılır, yönetici onaylayınca **Onaylandı** olur ve mal kabulde teslim alınan miktar kadar **Kısmen Alındı** ya da **Teslim Alındı** durumuna geçer. Faturalar ve mal kabul bu siparişe bağlanır; böylece fatura siparişle karşılaştırılabilir.

Ekranda bir **gönderim** adımı yoktur. Uygulamada siparişi tedarikçiye ileten bir düğme ya da **Gönderildi** durumu bulunmaz: sipariş onaylandıktan sonra **Onaylandı** olarak kalır ve tedarikçiye nasıl iletildiği uygulama dışında takip edilir. Bu, kodda da böyledir; **Gönderildi** durumunu hiçbir işlem yazmaz.

## Hangi yetki açar

| Ne yapılır | Yetki | Kimde açık |
| --- | --- | --- |
| Menüde **Satın Alma**'yı görmek, listeyi açmak | Satın alma siparişlerini görme (`PURCHASE_ORDER_VIEW`) | Yönetici |
| Yeni sipariş açmak | Sipariş oluşturma (`PURCHASE_ORDER_CREATE`) | Yönetici |
| Taslağı onaylamak | Sipariş onaylama (`PURCHASE_ORDER_APPROVE`) | Yönetici |
| Siparişi iptal etmek | Sipariş iptali (`PURCHASE_ORDER_CANCEL`) | Yönetici |
| Siparişten fazla mal kabul etmek | Siparişten fazla mal kabul (`PURCHASE_OVER_RECEIVE`) | Yönetici |

Mağaza müdürü menüde **Satın Alma** bağlantısını görebilir, ama ekran işlem yapmasına izin vermez. **Bilinen durum:** Menü yalnız Genel Bakış ekranında yetkiye göre süzülür; diğer ekranlarda bağlantı herkese görünür. Yetkisi olmayan kullanıcı ekranı açınca «Bu işlem için '…' yetkisi gereklidir.» iletisini görür. Ayrıntı için [Rol yetkileri](kullanicilar-ve-roller.md) sayfasına bakın.

## Adım adım kullanım

### Sipariş açmak

1. Sayfanın sağ üstündeki **Yeni Sipariş Oluştur** düğmesine basın. Sihirbaz altı adımdır: **Tedarikçi**, **Depo**, **Ürün Ekleme**, **Miktar & Maliyet**, **Vergi & İskonto**, **Özet & Onay**.
2. Tedarikçi listesi boşsa sihirbaz [Tedarikçiler](tedarikciler.md) sayfasına bağlantı verir. Önce tedarikçiyi ekleyin.
3. **Miktar & Maliyet** adımında her ürünün miktarını ve birim maliyetini girin. Maliyet görme (`COST_VIEW`) yetkisi olan kullanıcıda birim maliyet ürünün kayıtlı maliyetiyle dolu gelir; yetkisi olmayanda kutu boş gelir ve tutarı siz yazarsınız. Maliyet yazılmadan sipariş kaydedilmez, çünkü kaydedilen sipariş düzenlenemez.
4. **Özet & Onay** adımında **Siparişi Kaydet**'e basın. Sipariş **Taslak** olarak listeye düşer. Bu adımda sipariş henüz onaylı değildir ve mal kabul edilemez.

### Siparişi onaylamak

1. Durumu **Taslak** olan siparişin satırında **Onayla** düğmesine basın.
2. Onaylanan sipariş **Onaylandı** olur; onaylayan kişi ve zaman siparişte ve denetim kaydında tutulur.
3. Onaylanmış siparişten mal kabul yapılır; mal kabul ekranı stok ve depo kılavuzunda anlatılır.

### Siparişi iptal etmek

Sipariş satırında iptal düğmesi yoktur; iptal işlemi bugün yalnızca uygulamanın programlama arayüzünden yapılabilir (`POST /api/v1/purchase-orders/{id}/cancel`). Ekrandan iptal gerekiyorsa yöneticiye bildirin.

### Ayrıntıya bakmak

Satırın sonundaki göz simgesi bugün yalnızca **Sipariş detayı** yazan bir uyarı kutusu açar; ayrıntı paneli yoktur. Sipariş kalemleri bu ekranda gösterilmez. [Raporlar](raporlar.md) sayfasındaki Satın Alma sekmesi sipariş toplamlarını verir, kalem ayrıntısını vermez.

## Sık hatalar

- **«Birim maliyet anlaşılmadı: …»** Birim maliyet boş ya da biçimi yanlış. Tutarı rakamla, kuruşu virgülle yazın (`152,50`); binlik ayırıcı kullanmayın.
- **«Yalnızca Taslak veya Onay Bekliyor durumundaki siparişler onaylanabilir.»** Sipariş zaten onaylanmıştır ya da kapanmıştır. Durum sütununa bakın.
- **«Teslimat alınmış (kısmi kabul yapılmış) siparişler iptal edilemez.»** Mal kabul yapılmış siparişi iptal etmek yerine tedarikçi iadesi ya da kalan miktar için yeni işlem gerekir.
- **«Satın alma siparişi en az 1 kalem ürün içermelidir.»** Sihirbazda en az bir ürün ve miktar girin.
- **«Geçersiz depo veya depo farklı tenanta ait.»** Depo seçimi bu mağazaya ait değil; **Depo** adımında doğru depoyu seçin.
- **«Sipariş miktarı pozitif bir sayı olmalıdır.»** Miktar sıfır ya da negatif girilemez.
- **Mal kabulde «Fazla teslimat engellendi».** Teslim alınan miktar siparişin kalanını aşıyor. Fazla kabul için **Siparişten fazla mal kabul** yetkisi gerekir; bu yetki yalnız yöneticide açıktır.

## İlgili kararlar

- Karar (15 Aralık 2026): Maliyet görme yetkisi (`COST_VIEW`) yeni kurulan mağazada yöneticinin yanında mağaza müdüründe de açık başlar; kasiyer, satış personeli, depo personeli ve sayım personeli görmez. Gerekçe: müdürün satın alma, iade ve ikmal formları alış fiyatıyla dolar ve stok değerlemesini maliyetle görür. Bedeli: maliyeti yöneticinin yanında müdür de görür.
- Gönderim adımı ve sipariş iptali düğmesi sorusu [Bekleyen kararlar](../KARARLAR.md#bekleyen-kararlar) bölümündedir. Fatura ve fark onayı kararları için [Faturalar](faturalar.md) sayfasına bakın.
- Kararların tamamı: [KARARLAR.md](../KARARLAR.md)
