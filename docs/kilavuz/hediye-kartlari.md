# Hediye Kartları

**Menü:** Hediye Kartları · **Adres:** `/gift-cards` · **Yetki:** `GIFT_CARD_ISSUE` (kart oluşturmak ve menüyü görmek); kasada kart harcamak için `GIFT_CARD_REDEEM`

Hediye Kartları ekranı, müşteriye verilecek kartları oluşturur ve her kartın bakiyesini ve hareketlerini gösterir. Kart kasada `GC-…` koduyla okutulur ya da yazılır ve bakiyesi satışta düşer.

![Hediye Kartları](gorseller/hediye-kartlari.png)

*Görüntü seed verisiyle çekildi; seed'de hediye kartı yok, liste boş.*

## Adım adım: kart ver

1. Menüden **Hediye Kartları**'nı açın.
2. **Yeni Hediye Kartı**'na basın.
3. Kartın sahibi için müşteriyi arayın: **Ad, soyad, telefon veya müşteri kodu** kutusuna yazın ve listeden seçin.
4. Kartın tutarını yazın. Tutar `500` ya da `152,50` biçiminde yazılır.
5. **Kartı Oluştur**'a basın ve kartın kodunu müşteriye verin.

## Adım adım: kasada kullan

1. Satışı tamamlamak için **F12** ile ödeme penceresini açın.
2. **Hediye kartı kodu (GC-…)** kutusuna kodu yazın ya da okutun ve **Kartı Sorgula**'ya basın.
3. Kart aktifse bakiyesi görünür ve **Karttan çekilecek** kutusu, bakiye ile ödenecek tutardan küçük olanla dolar. Kutudaki tutarı değiştirebilirsiniz.
4. Satışı onaylayın.

Kart aktif değilse ya da kod bulunamazsa ekranda «Hediye kartı kullanılabilir durumda değil» ya da «Hediye kartı bulunamadı» yazar ve satış tamamlanmaz.

## Yazar kasalı kasada

Hediye kartıyla ödeme, yazar kasalı kasada da alınır. Hediye kartı ve puan cihaza nakit dışı ödeme olarak gönderilir ([karar kaydı](../KARARLAR.md), 14 Aralık 2026). Bu ödemelerin fişte nasıl yazılacağı mali müşavir onayı ve gerçek cihaz denemesi bekler.

## Sık hatalar

- **Kart kodu bulunamıyor.** Kodu büyük harfle ve tire ile yazın (`GC-…`). Kopyalarken boşluk bırakmayın.
- **Kart çekilmiyor.** Kart pasif ya da bakiyesi yetersizdir. Kart durumunu bu ekranda kontrol edin.
- **Kart oluşturulamıyor.** Kullanıcının `GIFT_CARD_ISSUE` yetkisi yoktur.
- **Tutar kırmızı çerçeveli.** Binlik ayırıcılı yazılmıştır; `1000` yazın.

## İlgili kararlar

- Hediye kartı ve puanla ödeme (14 Aralık 2026): [karar kaydı](../KARARLAR.md)
- Ödeme kutuları ve tutar kuralları: [ekran kuralları](../kurallar.md#ekranda-tutar-girişi)
