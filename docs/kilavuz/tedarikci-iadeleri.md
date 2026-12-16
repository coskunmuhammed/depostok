# Tedarikçi İadeleri

**Menü:** Tedarikçi İadeleri · **Adres:** `/supplier-returns` · [İçindekiler](README.md)

![Tedarikçi İade Yönetimi ekranı](ekran/tedarikci-iadeleri.png)

## Ne işe yarar

Hasarlı, kusurlu ya da yanlış gelen ürünleri tedarikçiye geri göndermeyi kayda geçirir. Bir iade önce **Taslak** olarak açılır. Taslak, **İadeyi Tamamla** ile kapanınca ürün adetleri stoktan düşer ve iade **Tamamlandı** olur. Stok, iade tamamlanana kadar değişmez.

## Hangi yetki açar

| Ne yapılır | Yetki | Kimde açık |
| --- | --- | --- |
| Listeyi görmek, yeni iade taslağı açmak, iadeyi tamamlamak | Tedarikçiye iade (`SUPPLIER_RETURN_MANAGE`) | Yönetici |

Mağaza müdürü de menüde **Tedarikçi İadeleri** bağlantısını görebilir; ancak bu ekranda işlem yapamaz ve ekran «Bu işlem için 'SUPPLIER_RETURN_MANAGE' yetkisi gereklidir.» iletisini gösterir. **Bilinen durum:** Menü yalnız Genel Bakış ekranında yetkiye göre süzülür; diğer ekranlarda tüm menü görünür.

## Adım adım kullanım

### İade taslağı açmak

1. **Yeni İade Kaydı Oluştur** düğmesine basın. Sihirbaz üç adımdır: **Tedarikçi & Depo**, **Ürünler**, **Özet**.
2. **Tedarikçi & Depo** adımında **Tedarikçi Firma**, **Çıkış Deposu** ve **İade Gerekçesi** alanlarını doldurun. Üçü de zorunludur.
3. **Ürünler** adımında **Stoktan ürün ekle** listesinden kalemi seçin. Liste yalnız çıkış deposunda stoğu olan satırları getirir; her satır bir raf ve o raftaki stok adedini gösterir. Her kalem için **İade Miktarı** (üst sınır, rafın stok adedi) ve **Birim Maliyet (₺)** girin. Maliyet görme (`COST_VIEW`) yetkisi olan kullanıcıda birim maliyet ürünün maliyetiyle dolu gelir; olmayanda boş gelir ve tutarı siz yazarsınız. Maliyet yazılmadan iade kaydedilmez, çünkü kaydedilen iade düzenlenemez. Kalemi kaldırmak için kalemin yanındaki çöp kutusu simgesi kullanılır. Gerekçe satır başına değil, iadenin tamamı için tek alanda yazılır.
4. **Özet**'te **İade Taslağını Kaydet**'e basın. İade **Taslak** olarak listeye düşer ve henüz stok değişmez.

### İadeyi tamamlamak

1. Taslak satırındaki **İadeyi Tamamla** düğmesine basın.
2. Uygulama kalemleri kaynak raflarından düşer ve iadeyi **Tamamlandı** olarak işaretler. Tamamlanan iade bu ekranda değiştirilemez.

### İade iptal etmek

Bu ekranda iadeyi iptal eden bir düğme yoktur. Taslak yanlış açıldıysa tamamlamayın ve yöneticiye bildirin.

## Sık hatalar

- **«Tedarikçi, depo, iade gerekçesi ve en az bir ürün gereklidir.»** Üç alandan biri boş ya da Ürünler adımında kalem yok.
- **«İade miktarı 1 ile N arasında olmalıdır: ürün».** Miktar 1'den küçük ya da rafın stok adedinden büyük girilmiş. N, o rafta olan adettir.
- **«Birim maliyet anlaşılmadı: ürün.»** Birim maliyet okunamadı. Tutarı rakamla yazın, kuruşu virgülle ayırın; binlik ayırıcı kullanmayın (`152,50`).
- **«Geçersiz tedarikçi.»** Seçilen tedarikçi bu mağazaya ait değil ya da kaydı yok.
- **«Yalnızca Taslak durumundaki iadeler tamamlanabilir.»** İade zaten tamamlanmış ya da iptal edilmiş. Durum parantez içinde yazılır.
- **«İade kaleminde kaynak raf lokasyonu eksik.»** Tamamlama sırasında bir kalemin rafı boş bulundu. Taslağı açıp rafı girin.

## İlgili kararlar

- 13 Aralık 2026: satış hızı hesabında tedarikçi iadesi ve imha satış gibi çıkış sayılır; depodan mağazaya taşıma sayılmaz. Stok ekranındaki adet/gün ve tükenme süresi buna göre hesaplanır.

Kararların tamamı: [KARARLAR.md](../KARARLAR.md)
