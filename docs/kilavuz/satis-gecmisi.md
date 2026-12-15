# Satış Geçmişi

**Menü:** Satış Geçmişi · **Adres:** `/sales` · **Yetki:** `RETAIL_SALE_VIEW`

Satış Geçmişi, perakende satışların ve iade hareketlerinin listesidir. Her satırda satış numarası, tarih, kasa, kasiyer, ürün kalemi, tutar, ödeme şekli ve durum yazar. Satış detayını, denetim kayıtlarını ve fişi buradan açarsınız.

![Satış Geçmişi](gorseller/satis-gecmisi.png)

*Görüntü seed verisiyle çekildi; seed'de satış olmadığı için liste boş görünür.*

## Durumlar

| Durum | Anlamı |
| --- | --- |
| Tamamlandı | Satış ödendi ve kaydedildi. |
| Bekletiliyor | Satış F8 ile bekletildi, henüz ödenmedi. |
| Fiş Bekliyor | Yazar kasa bağlı kasada satış, cihazdan fiş alınana kadar bu durumda kalır. |
| İptal Edildi | Satış iptal edildi. |
| Tamamen İade | Satışın tamamı iade alındı. |
| Kısmi İade | Satışın bir kısmı iade alındı. |

## Adım adım

1. Menüden **Satış Geçmişi**'ni açın.
2. Aramak için **Satış No…** kutusuna satış numarasını yazın (örn. `SAL-20261215-000001`).
3. **Tüm Ödeme Yöntemleri** listesinden nakit, kredi kartı, havale, hediye kartı ya da sadakat puanını seçin.
4. Yalnız yazar kasasız satışları görmek için **Yazar kasasız** kutusunu işaretleyin.
5. **Filtrele**'ye basın.
6. Satırın göz düğmesi **Satış Detayları ve Denetim Kayıtları** penceresini açar. Bu pencerede satılan ürünler, ödeme kayıtları ve o satışla ilgili denetim kayıtları yer alır.
7. Yazıcı düğmesi fişi önizleyip yazdırmak için açar. Yazar kasa ve e-Arşiv satışlarında ve **Fiş Bekliyor** durumundaki satışlarda bu düğme çıkmaz.

## Sık hatalar

- **Satış listede yok.** Filtrede ödeme yöntemi ya da «Yazar kasasız» kutusu seçili olabilir. Filtreleri sıfırlayın.
- **Bekletilen satış tamamlanmış görünmüyor.** Bekletilen satış ödenene kadar «Bekletiliyor» kalır. Kasada **F9** ile geri alıp tamamlayın.
- **Fiş Bekliyor durumu uzun sürüyor.** Yazar kasa bağlantısını kontrol edin ([yazar kasa](yazar-kasa.md)).
- **Satış detayında fiyat değişmiş görünüyor.** Detay, satış anındaki ürün bilgilerini ve fiyatları gösterir. Güncel fiyat değişmiş olabilir.

## İlgili kararlar

- Yazar kasasız satışların gösterimi: [ekran kuralları](../kurallar.md#yazar-kasaya-göndermeden-kaydetme), [karar kaydı](../KARARLAR.md) (15 Aralık 2026)
- İade ve fiş kuralları: [ekran kuralları](../kurallar.md#kasa-müşteri-ve-gün-sonu)
