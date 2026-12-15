# Tedarikçi İadeleri

**Menü:** Tedarikçi İadeleri · **Adres:** `/supplier-returns` · [İçindekiler](README.md)

![Tedarikçi İade Yönetimi ekranı](ekran/tedarikci-iadeleri.png)

## Ne işe yarar

Hasarlı, kusurlu ya da yanlış gelen ürünleri tedarikçiye geri göndermeyi kayda geçirir. Bir iade önce **Taslak** olarak açılır. Taslak, **İadeyi Tamamla** ile kapanınca ürün adetleri stoktan düşer ve iade **Tamamlandı** olur. Stok, iade tamamlanana kadar değişmez.

## Hangi yetki açar

| Ne yapılır | Yetki | Kimde açık |
| --- | --- | --- |
| Listeyi görmek, yeni iade taslağı açmak, iadeyi tamamlamak | Tedarikçiye iade (`SUPPLIER_RETURN_MANAGE`) | Yönetici |

Mağaza müdüründe **Tedarikçi İadeleri** menüde görünmez.

## Adım adım kullanım

### İade taslağı açmak

1. **Yeni İade Kaydı Oluştur** düğmesine basın. Sihirbaz üç adımdır: **Tedarikçi & Depo**, **Ürünler**, **Özet**.
2. **Tedarikçi & Depo** adımında tedarikçiyi ve iadenin çıkacağı depoyu seçin. Mal kabul ya da sipariş bağlantısı isteğe bağlıdır; biliyorsanız seçin.
3. **Ürünler** adımında her kalem için ürünü, **kaynak raf lokasyonunu**, miktarı ve iade nedenini girin. Kaynak raf zorunludur; stok bu raftan düşecektir.
4. **Özet**'te **İade Taslağını Kaydet**'e basın. İade **Taslak** olarak listeye düşer ve henüz stok değişmez.

### İadeyi tamamlamak

1. Taslak satırındaki **İadeyi Tamamla** düğmesine basın.
2. Uygulama kalemleri kaynak raflarından düşer ve iadeyi **Tamamlandı** olarak işaretler. Tamamlanan iade bu ekranda değiştirilemez.

### İade iptal etmek

Bu ekranda iadeyi iptal eden bir düğme yoktur. Taslak yanlış açıldıysa tamamlamayın ve yöneticiye bildirin.

## Sık hatalar

- **«İade yapılacak kaynak raf lokasyonu zorunludur.»** Kalemlerden birinde kaynak raf seçilmemiş. Her kalemin rafını seçin.
- **«İade miktarı pozitif integer olmalıdır.»** Miktar sıfır, negatif ya da ondalıklı girilmiş. Adet tam sayı olmalıdır.
- **«Tedarikçi iadesi en az 1 kalem ürün içermelidir.»** Ürünler adımında kalem eklenmemiş.
- **«Geçersiz tedarikçi.»** Seçilen tedarikçi bu mağazaya ait değil ya da kaydı yok.
- **«Yalnızca Taslak durumundaki iadeler tamamlanabilir.»** İade zaten tamamlanmış ya da iptal edilmiş.
- **«İade kaleminde kaynak raf lokasyonu eksik.»** Tamamlama sırasında bir kalemin rafı boş bulundu. Taslağı açıp rafı girin.

## İlgili kararlar

- 13 Aralık 2026: satış hızı hesabında tedarikçi iadesi ve imha satış gibi çıkış sayılır; depodan mağazaya taşıma sayılmaz. Stok ekranındaki adet/gün ve tükenme süresi buna göre hesaplanır.

Kararların tamamı: [KARARLAR.md](../KARARLAR.md)
