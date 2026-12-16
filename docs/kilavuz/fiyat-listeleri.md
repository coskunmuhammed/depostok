# Fiyat Listeleri

**Menü:** Fiyat Listeleri · **Adres:** `/price-lists` · **Yetki:** `PRICE_LIST_VIEW` (görmek), `PRICE_LIST_MANAGE` (liste oluşturmak, toplu güncellemek)

Fiyat Listeleri ekranı müşteri grubuna özel fiyatları ve toplu fiyat güncellemelerini yönetir. Liste, bir müşteri grubuna bağlıysa o gruptaki müşteri kasada seçildiğinde uygulanır.

![Fiyat Listeleri](gorseller/fiyat-listeleri.png)

*Görüntü seed verisiyle çekildi; seed'de fiyat listesi yok.*

## Ne zaman uygulanır

Kasa, yalnız bir müşteri grubuna bağlı ve etkin fiyat listesini uygular. Tarihi dışında, pasif ya da TL dışında olan liste uygulanmaz. Bir ürün için birden çok liste varsa önceliği yüksek olan, öncelik eşitse en yeni liste geçerlidir. **Tüm müşteriler** kapsamlı listeler bu sürümde kasada uygulanmaz ([kurallar](../kurallar.md#kasa-müşteri-ve-gün-sonu)).

## Adım adım: liste oluştur

1. Menüden **Fiyat Listeleri**'ni açın.
2. **Yeni Liste**'ye basın.
3. **Liste kodu** (zorunlu) ve **Liste adı** alanlarını doldurun. **Müşteri grubu (isteğe bağlı)** listesinden bir grup seçin ya da **Tüm müşteriler** olarak bırakın.
4. **Varyant seçin** listesinden ürün varyantını seçin ve **Fiyat ₺** kutusuna tutarı yazın. Her satır için bir fiyat girilir; yanlış satırı **Satırı sil** ile kaldırın.
5. **Listeyi Kaydet**'e basın.

Fiyat kutuları metin kutusudur. `152,50` yazılır; `1.000` gibi binlik ayırıcılı yazı kaydedilmez, `1000` yazılır ([ekran kuralları](../kurallar.md#ekranda-tutar-girişi)).

## Adım adım: toplu fiyat güncelleme

1. **Toplu Güncelle**'ye basın. Açılan **Toplu Fiyat Güncelleme** penceresinde işlemi seçin.
2. **Değer** kutusunu doldurun ve zorunlu **Gerekçe** alanına sebebi yazın.
3. **Önizle**'ye basın ve sonucu kontrol edin.
4. **Fiyatları Güncelle**'ye basın.

Toplu güncelleme **tüm aktif varyantların** satış fiyatını değiştirir ve yeni fiyatlar kasada hemen geçerli olur. Müşteri grubu listesinden bağımsızdır; yanlış girilen değer ancak yeniden bir güncellemeyle düzeltilir.

## Sık hatalar

- **Liste kasada uygulanmıyor.** Liste bir müşteri grubuna bağlı değilse, tarihi geçmişse ya da pasifse uygulanmaz.
- **«Bu listede ürün yok».** Listeye hiç satır eklenmemiştir. Varyant ekleyip kaydedin.
- **Kutu kırmızı çerçeveli.** Tutarı `1000` biçiminde yazın.
- **Toplu güncelleme yanlış fiyat yazdı.** Güncelleme tüm aktif varyantları etkiler. Önizlemeyi dikkatle kontrol edin, sonra güncelleyin.

## İlgili kararlar

- Fiyat listesi uygulama kuralları ve toplu güncelleme: [ekran kuralları](../kurallar.md#kasa-müşteri-ve-gün-sonu), [karar kaydı](../KARARLAR.md)
- Tutar girişi (15 Aralık 2026): [ekran kuralları](../kurallar.md#ekranda-tutar-girişi)
