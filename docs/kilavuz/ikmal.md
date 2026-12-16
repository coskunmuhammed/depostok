# İkmal

Menü: **menüde yok** · Adres: `/replenishment` · Ekranı görmek için yetki: `REPLENISHMENT_VIEW`; taslak ve sipariş oluşturmak için: `REPLENISHMENT_CREATE`

Bu ekran kenar çubuğunda ve üst menülerde bağlantısı olmayan bir ekrandır. Adresini tarayıcıya yazarak açılır. Ekranın kendi düzeni de panelin diğer sayfalarından farklıdır: kenar çubuğu yoktur.

![İkmal ekranının seed verisiyle görünümü](ekran/ikmal.png)

## Ne işe yarar

Mağaza deposunda stok azaldığında ana depodan ne kadar transfer edilmesi gerektiğini önerir. Mağaza için tanımlı hedef stok (varsayılan 30) ile mağazanın kullanılabilir stoku ve yoldaki transferler arasındaki farka göre hesaplanır. Öneri yalnızca mağaza stoku yeniden sipariş noktasında (varsayılan 10) ya da altındaysa oluşur ve ana depoda kullanılabilir stokla sınırlanır. Mağaza ve ana depo stoku yalnızca satılabilir raflardan sayılır: karantina rafındaki hasarlı ürün **Mağaza Stok** ve **Ana Depo Stok** sütunlarına girmez. Bu yüzden mağazadaki hasarlı adet ikmal önerisini bastırmaz, ana depodaki hasarlı adet de transfer edilecek stok sayılmaz. Son 30 günün satış hızı yalnızca tükenme süresine girer. Seçilen satırlardan iki şey üretilebilir: ana depodan mağazaya bir **transfer taslağı** ya da bir **satın alma siparişi taslağı**.

Her satırda şu durumlardan biri görünür:

| Durum | Anlamı |
| --- | --- |
| Mağazada Tükendi | Mağaza deposunda stok sıfır |
| İkmal Gerekli | Mağaza stoku yeniden sipariş noktasında ya da altında |
| Ana Depoda Yok | İkmal gerekiyor ama ana depoda da yeterli stok yok |
| Yeterli | Öneri yok |

## Hangi yetki neyi açar

| İşlem | Yetki |
| --- | --- |
| Öneri listesini görmek | `REPLENISHMENT_VIEW` |
| Transfer taslağı oluşturmak | `REPLENISHMENT_CREATE` |
| Satın alma siparişi taslağı oluşturmak (form) | `PURCHASE_ORDER_VIEW` ve `PURCHASE_ORDER_CREATE` |

Varsayılan rollerde `REPLENISHMENT_VIEW` ve `REPLENISHMENT_CREATE` **Yönetici** ve **Mağaza müdürü** rolündedir. Satın alma siparişi formu ek olarak `PURCHASE_ORDER_VIEW` ve `PURCHASE_ORDER_CREATE` ister; bu yetkiler varsayılan olarak yalnızca **Yönetici** rolündedir, bu yüzden **Mağaza müdürü** sipariş taslağını kaydedemez. Bu sorun ayrı bir iş olarak takip edilir. **Depo personeli** ve **Sayım personeli** bu ekranı kullanamaz.

## Adım adım kullanım

1. Tarayıcının adres çubuğuna `/replenishment` yazıp açın.
2. Şube seçicisinden şubeyi seçin. Liste o şubenin mağaza deposuna göre yenilenir.
3. Satırların **Durum** ve öneri miktarına bakın. Öneri, ana depoda kullanılabilir stokla sınırlanır.
4. Transfer önerilecek satırları işaretleyin (**Seç** kutusu, satırdaki SKU'ya göre adlandırılmıştır).
5. Ya **Seçilenlerden Transfer Taslağı Oluştur (n)** ya da **Satın Alma Siparişi Oluştur**'a basın.
   - Transfer taslağı için ekran bir **Evrak No** gösterir; taslak stok hareketi olarak kaydedilir.
   - Satın alma siparişi için açılan formda **Tedarikçi Firma** ve **Teslim Edilecek Depo** seçilir, her satırda **Sipariş Miktarı** girilir ve **Sipariş Taslağını Kaydet**'e basılır. Yukarıdaki yetki notu geçerlidir. Maliyet görme (`COST_VIEW`) yetkisi olmayan kullanıcıda her satırda boş bir **Birim maliyet** kutusu da çıkar; birim maliyeti siz yazarsınız (`152,50` gibi) ve sipariş bu fiyatla kaydedilir. Yetkisi olanda kutu çıkmaz ve sipariş ürünün kayıtlı maliyetiyle kaydedilir.

Transfer taslağı kaydedilirken stok değişmez: kayıt `Bekliyor` durumunda bir stok hareketi olarak yazılır. Bu ekranda taslağı stoğa geçiren bir düğme yoktur.

## Sık hatalar

- **"Birim maliyet girin: <SKU>"** Maliyet görme yetkiniz olmadığı için o satırın birim maliyetini yazmanız gerekir.
- **Ekranı menüde bulamıyorum.** Bu ekranın menü bağlantısı yoktur; adresini doğrudan açın.
- **"Lütfen ana depoda stoğu olan en az bir ürün seçiniz."** Seçilen satırların ana depoda kullanılabilir stoku yok; önce ana depoya mal girin. Ana depo karantina rafındaki hasarlı ürün bu stoka sayılmaz.
- **"Transfer için bir ana depo ve şubeye bağlı bir mağaza deposu gereklidir."** Seçilen şubede mağaza deposu tanımlı değil ya da ana depo yok. Depo tanımlarını kontrol edin.
- **Yetki hatası.** Ekran açılıyor ama düğmeler çalışmıyorsa rolünüzde `REPLENISHMENT_CREATE` yoktur. Sipariş formunda hata alıyorsanız `PURCHASE_ORDER_CREATE` yetkinizi kontrol edin.

## Bilinen sorunlar

- **Ana depo tanımlı değilse öneri mağaza deposunu kendisi kaynak sayar.** Bu durumda öneri, mağazanın kendi stokuna göre hesaplanır ve yanıltıcı olabilir. Ana depoyu tanımlamadan bu ekranı kullanmayın.
- **Ana depo birden çok olduğunda kaynak rastgele seçilir.** Birden fazla ana depo tanımlıysa öneri hangisinden gösterileceğini seçmez. Bu sorun ayrı bir iş olarak takip edilir.
- **Bekleyen taslak öneriyi azaltır.** `Bekliyor` durumundaki taslak transfer, o mağaza için hesaplanan ikmal miktarından düşülür. Taslağı stoğa geçirecek bir adım olmadığı için bu taslaklar öneriyi uzun süre gölgeleyebilir.

## İlgili kararlar

- Karar (15 Aralık 2026): Maliyet görme yetkisi (`COST_VIEW`) yeni kurulan mağazada yöneticinin yanında mağaza müdüründe de açık başlar; kasiyer, satış personeli, depo personeli ve sayım personeli görmez. Gerekçe: müdürün satın alma, iade ve ikmal formları alış fiyatıyla dolar ve stok değerlemesini maliyetle görür. Bedeli: maliyeti yöneticinin yanında müdür de görür.
- [Stok bildirimleri](../KARARLAR.md#stok-bildirimleri): yeniden sipariş uyarısının formülü (son 30 günün günlük çıkışı × 7 gün + kritik seviye). Bu formül ikmal önerisinin hesabında kullanılmaz.
- [Depodan mağazaya taşıma](../KARARLAR.md#stok-bildirimleri): taşınan ürünün satış hızına sayılmaması.
