# Fiyat Listeleri

**Menü:** Fiyat Listeleri · **Adres:** `/price-lists` · **Yetki:** `PRICE_LIST_VIEW` (görmek), `PRICE_LIST_MANAGE` (liste oluşturmak, toplu güncellemek)

Fiyat Listeleri ekranı müşteri grubuna özel fiyatları ve toplu fiyat güncellemelerini yönetir. Liste, bir müşteri grubuna bağlıysa o gruptaki müşteri kasada seçildiğinde uygulanır.

![Fiyat Listeleri](gorseller/fiyat-listeleri.png)

*Görüntü seed verisiyle çekildi; seed'de fiyat listesi yok.*

## Ne zaman uygulanır

Kasa, yalnız bir müşteri grubuna bağlı ve etkin fiyat listesini uygular. Tarihi dışında, pasif ya da TL dışında olan liste uygulanmaz. Bir ürün için birden çok liste varsa önceliği yüksek olan, öncelik eşitse en yeni liste geçerlidir. **Tüm müşteriler** kapsamlı listeler bu sürümde kasada uygulanmaz ([kurallar](../kurallar.md#kasa-müşteri-ve-gün-sonu)).

## Adım adım: liste oluştur

1. Menüden **Fiyat Listeleri**'ni açın.
2. **Yeni Fiyat Listesi**'ne basın.
3. Listenin adını ve kapsamını seçin: bir müşteri grubu ya da **Tüm müşteriler**.
4. **Varyant seçin** listesinden ürün varyantını seçin ve **Fiyat ₺** kutusuna tutarı yazın. Her satır için bir fiyat girilir; yanlış satırı **Satırı sil** ile kaldırın.
5. **Listeyi Kaydet**'e basın.

Fiyat kutuları metin kutusudur. `152,50` yazılır; `1.000` gibi binlik ayırıcılı yazı kaydedilmez, `1000` yazılır ([ekran kuralları](../kurallar.md#ekranda-tutar-girişi)).

## Adım adım: toplu fiyat güncelleme

1. **Toplu Fiyat Güncelleme**'yi açın.
2. Değişimi girin ve önizlemeyi kontrol edin.
3. Onaylayın.

Toplu güncelleme ürünlerin kendi satış fiyatını değiştirir; müşteri grubu listesinden bağımsızdır.

## Sık hatalar

- **Liste kasada uygulanmıyor.** Liste bir müşteri grubuna bağlı değilse, tarihi geçmişse ya da pasifse uygulanmaz.
- **«Bu listede ürün yok».** Listeye hiç satır eklenmemiştir. Varyant ekleyip kaydedin.
- **Kutu kırmızı çerçeveli.** Tutarı `1000` biçiminde yazın.
- **Toplu güncelleme sonrası eski fiyat görünüyor.** Kasada müşteri seçimini yenileyin; sepet yeniden fiyatlanır.

## İlgili kararlar

- Fiyat listesi uygulama kuralları ve toplu güncelleme: [ekran kuralları](../kurallar.md#kasa-müşteri-ve-gün-sonu), [karar kaydı](../KARARLAR.md)
- Tutar girişi (15 Aralık 2026): [ekran kuralları](../kurallar.md#ekranda-tutar-girişi)
