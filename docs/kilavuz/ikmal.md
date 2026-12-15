# İkmal

Menü: **menüde yok** · Adres: `/replenishment` · Ekranı görmek için yetki: `REPLENISHMENT_VIEW`; taslak ve sipariş oluşturmak için: `REPLENISHMENT_CREATE`

Bu ekran kenar çubuğunda ve üst menülerde bağlantısı olmayan bir ekrandır. Adresini tarayıcıya yazarak açılır. Ekranın kendi düzeni de panelin diğer sayfalarından farklıdır: kenar çubuğu yoktur.

![İkmal ekranının seed verisiyle görünümü](ekran/ikmal.png)

## Ne işe yarar

Mağaza deposunda stok azaldığında ana depodan ne kadar transfer edilmesi gerektiğini önerir. Öneri, son 30 günün satış hızına ve mağaza için tanımlı hedef stok seviyesine göre hesaplanır. Seçilen satırlardan iki şey üretilebilir: ana depodan mağazaya bir **transfer taslağı** ya da bir **satın alma siparişi taslağı**.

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
| Transfer taslağı ve satın alma siparişi taslağı oluşturmak | `REPLENISHMENT_CREATE` |

Varsayılan rollerde iki yetki de **Yönetici** ve **Mağaza müdürü** rolündedir. **Depo personeli** ve **Sayım personeli** bu ekranı kullanamaz.

## Adım adım kullanım

1. Tarayıcının adres çubuğuna `/replenishment` yazıp açın.
2. Şube seçicisinden şubeyi seçin. Liste o şubenin mağaza deposuna göre yenilenir.
3. Satırların **Durum** ve öneri miktarına bakın. Öneri, ana depoda kullanılabilir stokla sınırlanır.
4. Transfer önerilecek satırları işaretleyin (**Seç** kutusu, satırdaki SKU'ya göre adlandırılmıştır).
5. Ya **Seçilenlerden Transfer Taslağı Oluştur (n)** ya da **Satın Alma Siparişi Oluştur**'a basın.
   - Transfer taslağı için ekran bir **Evrak No** gösterir; taslak stok hareketi olarak kaydedilir.
   - Satın alma siparişi için açılan formda **Tedarikçi Firma** ve **Teslim Edilecek Depo** seçilir, her satırda **Sipariş Miktarı** girilir ve **Sipariş Taslağını Kaydet**'e basılır.

Transfer taslağı kaydedilirken stok değişmez: kayıt `Bekliyor` durumunda bir stok hareketi olarak yazılır. Bu ekranda taslağı stoğa geçiren bir düğme yoktur.

## Sık hatalar

- **Ekranı menüde bulamıyorum.** Bu ekranın menü bağlantısı yoktur; adresini doğrudan açın.
- **"Lütfen ana depoda stoğu olan en az bir ürün seçiniz."** Seçilen satırların ana depoda kullanılabilir stoku yok; önce ana depoya mal girin.
- **"Transfer için bir ana depo ve şubeye bağlı bir mağaza deposu gereklidir."** Seçilen şubede mağaza deposu tanımlı değil ya da ana depo yok. Depo tanımlarını kontrol edin.
- **Yetki hatası.** Ekran açılıyor ama düğmeler çalışmıyorsa rolünüzde `REPLENISHMENT_CREATE` yoktur.

## Bilinen sorunlar

- **Ana depo tanımlı değilse öneri mağaza deposunu kendisi kaynak sayar.** Bu durumda öneri, mağazanın kendi stokuna göre hesaplanır ve yanıltıcı olabilir. Ana depoyu tanımlamadan bu ekranı kullanmayın.
- **Bekleyen taslak öneriyi azaltır.** `Bekliyor` durumundaki taslak transfer, o mağaza için hesaplanan ikmal miktarından düşülür. Taslağı stoğa geçirecek bir adım olmadığı için bu taslaklar öneriyi uzun süre gölgeleyebilir.

## İlgili kararlar

- [Stok bildirimleri](../KARARLAR.md#stok-bildirimleri): yeniden sipariş uyarısının formülü (son 30 günün günlük çıkışı × 7 gün + kritik seviye) ve önerilen miktar. İkmal öneri motoru aynı mantığı mağaza bazında kullanır.
- [Depodan mağazaya taşıma](../KARARLAR.md#stok-bildirimleri): taşınan ürünün satış hızına sayılmaması.
