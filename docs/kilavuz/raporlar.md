# Raporlar

**Menü:** Raporlar · **Adres:** `/reports` · [İçindekiler](README.md)

![Raporlama ve Stok Değerleme Merkezi ekranı](ekran/raporlar.png)

## Ne işe yarar

Stok değerini, stok hareketlerini, satın alma siparişlerini ve son 30 günün satış performansını tek ekranda gösterir. Her tablo ekrandan **CSV** olarak indirilebilir; stok değerlemesi tek düğmeyle indirilir.

Sekmeler:

- **Stok & Değerleme Raporları:** ürün, varyant, miktar, alış maliyeti ve potansiyel satış değeri. Üstte stok değerlemesi özeti.
- **Stok Hareket Raporları (son 100):** en son 100 stok hareketi.
- **Satın Alma Raporları:** satın alma siparişlerinin listesi.
- **Performans & Analiz:** son 30 günün net satışı, satış adedi, satılan ürün, ortalama sepet, brüt marj, iade oranı ve beden dağılımı.

## Hangi yetki açar

| Ne yapılır | Yetki | Kimde açık |
| --- | --- | --- |
| Raporlar ekranını ve sekmeleri görmek | Raporları görme (`REPORT_VIEW`) | Yönetici, Mağaza müdürü |
| CSV indirmek (tablo ve stok değerlemesi) | Rapor dışa aktarma (`REPORT_EXPORT`) | Yönetici, Mağaza müdürü |
| **Satın Alma Raporları** sekmesi | Satın alma siparişlerini görme (`PURCHASE_ORDER_VIEW`) | Yönetici |
| Performans sekmesindeki satış rakamları | Satış analizleri (`RETAIL_ANALYTICS_VIEW`) | Yönetici, Mağaza müdürü |

## Adım adım kullanım

### Stok değerlemesini indirmek

1. **Stok & Değerleme Raporları** sekmesinde sayfanın sağ üstündeki **Stok Değerleme CSV İndir** düğmesine basın.
2. Dosya `stok-degerleme-` ve tarih ile (ör. `stok-degerleme-2026-12-15.csv`) indirilir. Dosyada her varyant ve raf için ürün adı, SKU, beden, renk, depo, raf kodu, miktar, rezerve miktar, birim maliyet ve toplam stok maliyeti bulunur. En çok 5.000 satır yazılır.

### Bir tabloyu CSV olarak indirmek

1. İstediğiniz sekmeye gidin ve gerekiyorsa tablonun üstündeki arama kutusuyla satırları daraltın.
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

### Bilinen durum: alış maliyeti

Maliyet görme yetkisi (`COST_VIEW`) yalnızca Yönetici'de açıktır. Ancak bugünkü kodda Raporlar ekranındaki **Alış Maliyeti** ve **Toplam Stok Maliyeti** sütunları ile stok değerlemesi CSV'si, Raporları görme yetkisi olan her kullanıcıya (Mağaza müdürü dahil) gösterilir. Bu, kayıtlı rol tablosuyla çelişir ve bir yetki açığıdır. Düzeltilene kadar maliyet içeren rapor ya da CSV dosyasını müdürle paylaşmadan önce yönetici kararı alın.

## İlgili kararlar

- Tabloların CSV biçimi ve kuralları [ekran kuralları](../kurallar.md#tablolardan-csv-dışa-aktarma) belgesindedir.

Kararların tamamı: [KARARLAR.md](../KARARLAR.md)
