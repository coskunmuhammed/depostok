# Faturalar

**Menü:** Faturalar · **Adres:** `/invoices` · [İçindekiler](README.md)

Menüdeki ad **Faturalar**; sayfanın kendi başlığı **Fatura Eşleştirme**'dir.

![Faturalar ekranı](ekran/faturalar.png)

## Ne işe yarar

Tedarikçinin gönderdiği faturayı sipariş ve mal kabulle karşılaştırır. Fatura sipariş ve teslim alınanla uyuşuyorsa **Eşleşti** olur. Uyuşmazsa **Fiyat Farkı**, **Miktar Farkı**, **KDV Farkı** ya da **Birden Fazla Fark** görünür ve bir yetkili farkı onaylayarak ya da reddederek kapatır. Yanlış girilen fatura düzeltilebilir ya da iptal edilebilir.

Bu sayfada iki ayrı yetki vardır: faturayı girmek, eşleştirmek, düzeltmek ve iptal etmek fatura eşleştirme yetkisi ister; farkı onaylamak ya da reddetmek ayrıca fark onaylama yetkisi ister.

## Hangi yetki açar

| Ne yapılır | Yetki | Kimde açık |
| --- | --- | --- |
| Menüde **Faturalar**'ı görmek, listeyi açmak | Fatura eşleştirme (`INVOICE_MATCH_MANAGE`) ya da fark onaylama (`INVOICE_APPROVE`) | Yönetici; Mağaza müdürü (yalnız fark onaylama) |
| Yeni fatura kaydetmek, **Yeniden Eşleştir**, **Faturayı düzelt**, **İptal et** | Fatura eşleştirme (`INVOICE_MATCH_MANAGE`) | Yönetici |
| **Farkı onayla**, **Reddet** | Fatura farkını onaylama ve reddetme (`INVOICE_APPROVE`) | Yönetici, Mağaza müdürü |

Müdür, fatura girmez; ama girilmiş bir faturanın farkını onaylayabilir ya da reddedebilir. Rol tablosu için [Rol yetkileri](kullanicilar-ve-roller.md) sayfasına bakın.

## Adım adım kullanım

### Fatura kaydetmek

1. **Yeni Fatura Kaydet** düğmesine basın. Sihirbaz dört adımdır: **Mal Kabul**, **Fatura Bilgisi**, **Kalemler**, **Özet**.
2. **Mal Kabul** adımında faturanın geldiği mal kabulü seçin. Kalemler bu mal kabulden dolar.
3. **Fatura Bilgisi** adımında tedarikçi fatura numarasını, fatura tarihini girin.
4. **Kalemler** adımında miktar, birim fiyat ve KDV oranını faturaya göre girin. Satır iskontosu gerekiyorsa **İskonto ekle** düğmesine basın ([kurallar](#fatura-eşleştirme-kuralları) bölümüne bakın).
5. **Özet**'te **Kaydet ve Eşleştir**'e basın. Uygulama faturayı siparişle ve mal kabulle karşılaştırır ve durumunu yazar.

Seçilen mal kabulün reddedilmiş ya da iptal edilmiş bir faturası varsa sihirbaz bunu gösterir; yeni fatura onun yerine geçer.

### Listeyi okumak

Liste fatura numarasını, tedarikçiyi, fatura tarihini, toplam tutarı ve eşleştirme durumunu gösterir. Durum **İnceleme Bekliyor** olan faturanın satırında **Yeniden Eşleştir** düğmesi çıkar; buna basınca uygulama beklenen değerleri yeniden hesaplar.

### Farkı onaylamak ya da reddetmek

1. Durumu fark gösteren faturaya tıklayın. Ayrıntı panelinde toplam fark, KDV farkı ve her kalemin faturadaki ile beklenen değeri yan yana durur.
2. **Gerekçe (zorunlu)** kutusuna neden onayladığınızı ya da reddettiğinizi yazın. Gerekçe olmadan düğmeler pasiftir.
3. **Farkı onayla** ya da **Reddet**'e basın.
4. Karar kaydedilir ve değiştirilemez; kararı veren kişi, zaman ve gerekçe denetim kaydına yazılır. Onaylanan fark stok maliyetine yansımaz.

### Yanlış faturayı düzeltmek ya da iptal etmek

Durumu **İnceleme Bekliyor** ya da fark olan faturanın panelinde iki düğme görünür:

- **Faturayı düzelt:** sihirbaz kayıtlı değerlerle açılır. Kaydedince fatura yeniden eşleştirilir.
- **İptal et:** gerekçe ister. Fatura **İptal Edildi** olur; aynı numara için yeni kayıt açılabilir.

Eşleşmiş, onaylanmış, reddedilmiş ya da iptal edilmiş faturada bu düğmeler yoktur.

## Sık hatalar

- **«Gerekçe zorunludur.»** Onay, ret ve iptalde gerekçe kutusu boş bırakılmıştır.
- **«Fatura siz bakarken değişti. Sayfayı yenileyip güncel farkı inceleyin.»** Fatura siz açıkken düzeltildi ya da yeniden eşleştirildi. Sayfayı yenileyin ve farkı yeniden okuyun.
- **«Yalnızca fark çıkmış fatura onaylanabilir veya reddedilebilir.»** Fatura zaten eşleşmiş ya da kapatılmıştır.
- **«Aynı tedarikçi için 'X' numaralı fatura kaydı zaten mevcut.»** Aynı numara bu tedarikçi için iptal edilmemiş bir faturada var. Numarayı kontrol edin.
- **«Yalnızca reddedilmiş veya iptal edilmiş faturanın yerine yeni fatura girilebilir.»** Mal kabulün açık bir faturası zaten var.
- **«Onaylanmış bir fatura yeniden eşleştirilemez».** Onaylanan ya da reddedilen fatura yeniden eşleştirilmez; karar korunur.
- **«Düzeltme, faturanın kalemlerinin tamamını içermelidir.»** Düzeltmede her kalem yeniden girilmelidir; kalem eklemek ve çıkarmak düzeltmeyle yapılamaz.
- Fark kararı bölümü yalnız fark onaylama yetkisi olanlara görünür. Bu yetkisi olmayan kullanıcı ayrıntı panelinde karar bölümünü görmez.

## İlgili kararlar

- 13 Aralık 2026: fark kararı için önce plan hazırlanır; plan 14 Aralık 2026'da onaylanmıştır.
- 13 Aralık 2026: eşleştirme saklanan satır tutarlarını kullanır.
- 14 Aralık 2026: satır iskontosu alanı ve **İskonto ekle** düğmesi.
- 14 Aralık 2026: çözüm üç parçada yapılır: fark gösterimi, gerekçeli onay ya da ret, düzeltme ya da iptal.
- 14 Aralık 2026: fark Yönetici ve Müdür tarafından onaylanır ve reddedilir.
- 14 Aralık 2026: faturayı giren kişi kendi faturasının farkını onaylayabilir; adı kayda geçer.
- 14 Aralık 2026: gerekçe onayda ve retde zorunludur.
- 14 Aralık 2026: tedarikçi düzeltme gönderirse yeni fatura eski faturanın yerine geçer.

Kararların tamamı: [KARARLAR.md](../KARARLAR.md)

## Kurallar

Bu bölüm [ekran kuralları](../kurallar.md) belgesinden taşındı; aşağıdakiler bu ekranın davranış kurallarıdır.

### Fatura eşleştirme kuralları


**Faturalar** ekranındaki fatura kayıt sihirbazı (`/invoices`, **Yeni Fatura Kaydet**) kalemleri seçilen mal kabulden doldurur: fatura miktarı, birim fiyat, satır iskontosu (₺) ve KDV oranı. Satır iskontosu siparişin satır iskontosundan gelir; mal kabul siparişin bir kısmını kapsıyorsa kabul edilen miktara düşen payı yazılır (100 ₺ iskontolu 10 adetlik satırın 5 adedi için 50 ₺). Değerler faturada yazana göre değiştirilir; kaydedince eşleştirme faturayı sipariş ve mal kabulle karşılaştırır.

İskontosu olmayan satırda iskonto kutusu kapalıdır; yerinde **İskonto ekle** düğmesi durur ve basınca kutu açılır, imleç kutuya geçer. Siparişten iskonto gelen satırda kutu baştan açıktır.

- Karar (14 Aralık 2026): iskonto siparişten gelir ama değiştirilebilir. Gerekçe: iskontolu siparişin ekrandan girilen faturası hep fiyat farkı veriyordu ve tedarikçinin faturası siparişten farklı olabilir.
- Karar (14 Aralık 2026): satır iskontosu sürekli açık bir kutu değil, basınca açılan bir düğmedir; siparişten iskonto gelen satırda kutu açık gelir. Gerekçe: iskonto her satırda boş bir kutu olarak durmasın, gerektiğinde girilsin; siparişten gelen iskonto ise gizlenmesin.

**Faturalar** ekranında (`/invoices`) bir faturaya tıklayınca ayrıntı paneli açılır: toplam fark ve KDV farkı, her kalemde faturadaki ve beklenen miktar, birim fiyat, iskonto, KDV oranı ve satır toplamı, farklı hücreler ve farkın türü. Faturadaki miktar beklenenden farklıysa iskonto hücresi, o miktar için anlaşılan iskontoyu da yazar ve buna göre işaretlenir. Daha eski bir eşleştirme kaydında beklenen iskonto görünmez.

Fark çıkan fatura aynı panelden kapatılır: gerekçe yazılır ve **Farkı onayla** ya da **Reddet** denir. Panel faturayı gireni, karar vereni, zamanı ve gerekçeyi gösterir; karar denetim kaydına da yazılır ve değiştirilemez. Onaylanan ve reddedilen fatura ana sayfadaki fatura hatası sayısından düşer (sayı en geç 15 saniye içinde güncellenir).

- Karar vermek `INVOICE_APPROVE` yetkisi ister (ekranda "Fatura farkını onaylama ve reddetme"); Yönetici ve Müdür rolünde açık başlar. Faturayı giren kişi kendi faturasının farkını da onaylayabilir. **Faturalar** ekranını bu yetki ya da fatura eşleştirme yetkisi (`INVOICE_MATCH_MANAGE`) açar; fatura girmek ve eşleştirmek yalnızca ikincisiyle olur.
- Gerekçe hem onayda hem retde zorunludur.
- **Yeniden Eşleştir** yalnızca henüz eşleştirilmemiş (**İnceleme Bekliyor**) faturada görünür.
- Reddetme yalnızca depostok'taki kaydı kapatır; tedarikçiye ya da e-Fatura sistemine bir şey göndermez. Onaylanan fark stok maliyetine yansımaz.

#### Yanlış girilen faturayı düzeltme ve iptal

Eşleşmemiş (İnceleme Bekliyor) ya da fark çıkmış faturanın ayrıntı panelinde, fatura eşleştirme yetkisi (`INVOICE_MATCH_MANAGE`) olan kullanıcı iki şey yapabilir:

- **Faturayı düzelt:** sihirbaz kayıtlı değerlerle açılır (fatura no, tarih, miktar, birim fiyat, satır iskontosu, KDV oranı). Kaydedince toplamlar yeniden hesaplanır ve fatura aynı işlemde yeniden eşleştirilir; eski ve yeni değerler denetim kaydına yazılır. Tedarikçi ve mal kabul değiştirilemez, kalem eklenip çıkarılamaz.
- **İptal et:** gerekçe ister. Fatura **İptal Edildi** durumuna geçer, ana sayfadaki fatura hata sayacından düşer ve aynı tedarikçi için aynı numara yeniden girilebilir.

Eşleşmiş, onaylanmış, reddedilmiş ve iptal edilmiş faturada bu düğmeler yoktur. Yeni fatura girerken seçilen mal kabulün reddedilmiş ya da iptal edilmiş faturası varsa sihirbaz bunu gösterir ve yeni faturayı onun yerine geçen fatura olarak bağlar; mal kabulün başka bir faturası varsa uyarır.

Bu seçimlerin tarihi ve gerekçesi [KARARLAR.md](../KARARLAR.md) dosyasındadır.
