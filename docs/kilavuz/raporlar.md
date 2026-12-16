# Raporlar

**Menü:** Raporlar · **Adres:** `/reports` · [İçindekiler](README.md)

![Raporlama ve Stok Değerleme Merkezi ekranı](ekran/raporlar.png)

## Ne işe yarar

Stok değerini, stok hareketlerini, satın alma siparişlerini ve son 30 günün satış performansını tek ekranda gösterir. Her tablo ekrandan **CSV** olarak indirilebilir; stok değerlemesi tek düğmeyle indirilir.

Sekmeler:

- **Stok & Değerleme Raporları:** ürün, varyant, miktar, alış maliyeti ve potansiyel satış değeri. Üstte stok değerlemesi özeti. Alış maliyeti, stok maliyeti ve marj yalnız Maliyet görme (`COST_VIEW`) yetkisi olana görünür.
- **Stok Hareket Raporları (son 100):** en son 100 stok hareketi.
- **Satın Alma Raporları:** satın alma siparişlerinin listesi.
- **Performans & Analiz:** son 30 günün net satışı, satış adedi, satılan ürün, ortalama sepet, brüt marj (yalnız `COST_VIEW` ile), iade oranı ve beden dağılımı.

## Hangi yetki açar

| Ne yapılır | Yetki | Kimde açık |
| --- | --- | --- |
| Stok & Değerleme ve Stok Hareket sekmeleri | Stok görme (`STOCK_VIEW`) | Altı varsayılan rolün tamamı |
| Alış maliyeti, stok maliyeti, marj ve brüt marj | Maliyet görme (`COST_VIEW`) | Yönetici, Mağaza müdürü |
| **Stok Değerleme CSV İndir** (sunucudan üretilen dosya) | Rapor dışa aktarma (`REPORT_EXPORT`) | Yönetici, Mağaza müdürü |
| Tablonun **CSV Dışa Aktar** düğmesi | Ayrı yetki denetimi yok; dosya tarayıcıda üretilir | Ekranı açabilen herkes |
| **Satın Alma Raporları** sekmesi | Satın alma siparişlerini görme (`PURCHASE_ORDER_VIEW`) | Yönetici |
| Performans sekmesindeki satış rakamları | Satış analizleri (`RETAIL_ANALYTICS_VIEW`) | Yönetici, Mağaza müdürü |

Raporlar bağlantısı menüde yetkiye göre tanımlıdır, ama menü yalnız Genel Bakış ekranında süzülür; diğer ekranlarda bağlantı herkese görünür. Bkz. [Kullanıcılar ve Rol yetkileri](kullanicilar-ve-roller.md).

## Adım adım kullanım

### Stok değerlemesini indirmek

1. **Stok & Değerleme Raporları** sekmesinde sayfanın sağ üstündeki **Stok Değerleme CSV İndir** düğmesine basın.
2. Dosya `stok-degerleme-` ve tarih ile (ör. `stok-degerleme-2026-12-15.csv`) indirilir. Dosyada her varyant ve raf için ürün adı, SKU, beden, renk, depo, raf kodu, miktar, rezerve miktar, birim maliyet ve toplam stok maliyeti bulunur; birim maliyet ve toplam stok maliyeti sütunları yalnız `COST_VIEW` yetkisi olana yazılır. En çok 5.000 satır yazılır.

### Bir tabloyu CSV olarak indirmek

1. İstediğiniz sekmeye gidin ve gerekiyorsa tablonun üstündeki arama kutusuyla satırları daraltın. Bu indirme için ayrı bir yetki istenmez.
2. Tablonun **CSV Dışa Aktar** düğmesine basın. Dosyaya o an listelenen satırlar yazılır.

Biçim ayrıntısı (noktalı virgül, Türkçe karakter, sayı ve barkod biçimi) [ekran kuralları](../kurallar.md#tablolardan-csv-dışa-aktarma) bölümündedir.

### Yazdırmak

**Yazdır / PDF** düğmesi tarayıcının yazdırma penceresini açar. PDF'yi oradan kaydedebilirsiniz.

### Performansa bakmak

**Performans & Analiz** sekmesi son 30 gündeki satış rakamlarını gösterir. Bu dönemde satış yoksa rakamlar sıfır ve «Son 30 günde satış yok» durumu görünür.

## Sık hatalar

- **Satın Alma Raporları sekmesi veri alamıyor.** Bu sekmenin verisi satın alma siparişlerinden gelir ve yalnız satın alma görme yetkisi olanlara açıktır. Müdürde sunucu bu isteği 403 ile reddeder.
- **CSV indirilmedi.** Tabloda listelenen satır yoktur; dosyaya yazılacak bir şey kalmaz. Filtreyi gevşetin.
- **Stok değerlemesi 5.000 satırda kesilmiş görünüyor.** Stok değerlemesi CSV'si en çok 5.000 satır yazar; bu sınır koddadır ve daha büyük döküm gerekiyorsa yöneticiye bildirin.

### Maliyet görünmüyor

Maliyet görme (`COST_VIEW`) yetkisi olmayan kullanıcıda **Stok & Değerleme** sekmesi alış maliyeti, toplam stok maliyeti ve marj sütunlarını göstermez; özet yalnız potansiyel satış değerini ve bunun nedenini söyleyen satırı gösterir. **Performans & Analiz** sekmesinde **Brüt Marj** kartı yoktur. Sunucu bu kullanıcıya maliyet alanlarını göndermediği için tablonun **CSV Dışa Aktar** dosyasında da maliyet sütunu olmaz. Bu bir hata değildir; yetkiyi yönetici Rol yetkileri ekranından verir.

## İlgili kararlar

- Karar (15 Aralık 2026): Maliyet görme yetkisi olmayan kullanıcıya stok maliyeti toplamları, maliyet dağılımı ve brüt kâr gösterilmez; ana sayfada yerine potansiyel satış değeri görünür. Gerekçe: bu rakamlar alış fiyatından hesaplanır ve maliyeti ele verebilir. Bedeli: Maliyet görme yetkisi verilmemiş müdür ana sayfadaki stok maliyeti kartını görmez.
- Karar (15 Aralık 2026): Maliyet görme yetkisi (`COST_VIEW`) yeni kurulan mağazada yöneticinin yanında mağaza müdüründe de açık başlar; kasiyer, satış personeli, depo personeli ve sayım personeli görmez. Gerekçe: müdürün satın alma, iade ve ikmal formları alış fiyatıyla dolar ve stok değerlemesini maliyetle görür. Bedeli: maliyeti yöneticinin yanında müdür de görür.
- Tabloların CSV biçimi ve kuralları [ekran kuralları](../kurallar.md#tablolardan-csv-dışa-aktarma) belgesindedir.

Kararların tamamı: [KARARLAR.md](../KARARLAR.md)
