# İçe Aktarma

Menü: **İçe Aktarma** · Adres: `/import` · Ekranı açan yetki: `PRODUCT_CREATE`

## Ne işe yarar

Ürünleri ve açılış stoğunu bir Excel ya da CSV dosyasından toplu olarak yükler. Her iş iki sekmededir:

- **Ürünler**: ürün kodu, ad, beden, renk, fiyat ve barkod bilgilerini yükler. Aynı ürün kodu zaten varsa kayıt güncellenir, ikinci kez oluşturulmaz.
- **Açılış stoğu**: sayım listesi dosyasındaki adetleri raflara yazar. Yalnızca hiç hareketi ve stoğu olmayan raf-ürün çiftlerine yazılır.

![İçe aktarma ekranının seed verisiyle görünümü](ekran/ice-aktarma.png)

Dosya önce **önizlenir**. Önizlemede hiçbir kayıt yazılmaz; hatalı satır varsa **İçe Aktar** hiç görünmez ve dosyadaki hiçbir satır kaydedilmez.

## Hangi yetki neyi açar

| İşlem | Yetki |
| --- | --- |
| **Ürünler** sekmesinde şablon indirmek, önizlemek ve içe aktarmak | `PRODUCT_CREATE` |
| Mevcut ürünleri güncelleyen içe aktarma (yalnızca ADMIN dışındaki kullanıcılar için) | `PRODUCT_UPDATE` ve `PRICE_UPDATE` |
| **Açılış stoğu** sekmesinde şablon indirmek, önizlemek ve içe aktarmak | `STOCK_ADJUST` |

Varsayılan rollerde `PRODUCT_CREATE` **Yönetici** ve **Mağaza müdürü** rollerindedir. `PRODUCT_UPDATE` ve `PRICE_UPDATE` **Yönetici** ve **Mağaza müdürü** rollerindedir. `STOCK_ADJUST` **Yönetici** ve **Mağaza müdürü** rollerindedir; **Depo personeli** açılış stoğu yükleyemez.

Önemli: ürün dosyası mevcut ürünlerin adını, markasını, kategorisini, KDV'sini ve fiyatlarını değiştirebilir. Bu nedenle `PRODUCT_UPDATE` ve `PRICE_UPDATE` olmayan kullanıcı yalnızca yeni ürün ekleyebilecek olsa bile önizlemesi reddedilir.

## Adım adım kullanım

### Ürün dosyası

1. **Ürünler** sekmesinde **Boş şablon** satırındaki **Excel (.xlsx)** ya da **CSV** bağlantısından şablonu indirin. Başlık satırını değiştirmeyin.
2. Her satıra bir çeşit yazın: **Ürün Kodu**, **Ürün Adı**, **Beden**, **Renk**, **Alış Fiyatı**, **Satış Fiyatı** zorunludur; **Marka**, **Kategori**, **Barkod**, **KDV %** isteğe bağlıdır.
3. Dosyayı seçin (`.xlsx` ya da UTF-8 / Windows-1254 kodlu `.csv`). En çok 5 MB ve 5000 satır.
4. **Önizle**'ye basın. Hata yoksa özet, kaç ürünün eklenip kaç ürünün güncelleneceğini gösterir.
5. Önizleme temizse **İçe Aktar**'a basın.

Barkod boş bırakılırsa her çeşit için mağaza içi bir EAN-13 üretilir.

### Açılış stoğu dosyası

1. **Açılış stoğu** sekmesinde **Sayım listesi** satırındaki **Excel (.xlsx)** ya da **CSV** bağlantısından listeyi indirin. Liste, kayıtlı ürün çeşitlerini hazır getirir. Tek raf varsa **Depo Kodu** ve **Raf Kodu** da dolu gelir.
2. Her satırda **Ürün Kodu** ya da **Barkod**, **Beden**, **Renk**, **Depo Kodu**, **Raf Kodu** ve **Adet** yazın. Adet boşsa satır atlanır.
3. Dosyayı seçip **Önizle**'ye basın, sonra **İçe Aktar**'ı seçin.

Açılış stoğu bir rafa, o rafta hiç hareket ve stok yokken yazılır. Aynı raf için aynı adet ikinci kez yüklenirse satır zaten girilmiş sayılır ve değişmez; farklı bir adet ise hata olur.

## Sık hatalar

- **"Hatalı satırlar var; hiçbir kayıt yazılmadı."** Önizlemedeki hatalı satırları düzeltip dosyayı yeniden yükleyin. Kısmi yükleme yoktur.
- **"Eksik sütun: …"** Başlık satırı değiştirilmiş. Şablonu yeniden indirip başlıkları olduğu gibi kullanın.
- **"Barkod bilimsel sayıya dönüşmüş."** Excel barkodu `8,69E+12` gibi yazmış. Sütunu **Metin** yapıp barkodu yeniden yazın.
- **"13 haneli barkodun kontrol basamağı hatalı (EAN-13)."** Barkodun son hanesi tutmuyor. Barkodu tedarikçiden doğrulayın ya da boş bırakın.
- **"Bu barkod başka bir ürün çeşidinde kayıtlı."** Aynı barkod iki çeşitte olamaz.
- **"Bu ürün kodu silinmiş bir ürüne ait."** Silinmiş ürün yeniden yüklenemez.
- **"Açılış stoğu daha önce … adet girildi. Farkı sayım veya stok düzeltmeyle girin."** Açılış stoğu bir kez girilir; sonraki farklar sayım ya da [stok düzeltme](stok.md) ile yapılır.
- **"Raf bulunamadı: …"** Dosyadaki raf kodu bu depoda yok. Raf kodunu kontrol edin.
- **Fiyatlar beklediğiniz gibi değişmedi ya da beklenmedik biçimde değişti.** Ürün dosyası, aynı kodlu mevcut ürünlerin adını, markasını, kategorisini, KDV'sini ve fiyatlarını dosyadaki değerle günceller. Yüklemeden önce dosyadaki değerleri kontrol edin.

## İlgili kararlar

- [Ekran kuralları: dosyadan içe aktarma](#dosya-biçimleri-ve-kurallar): sütun, barkod ve biçim kuralları.
- [Ekran kuralları: tablolardan CSV dışa aktarma](#dosya-biçimleri-ve-kurallar): CSV dosyalarının Excel'de nasıl açıldığı.

## Dosya biçimleri ve kurallar

### Dosyadan içe aktarma

**İçe Aktarma** ekranı (`/import`) Excel (`.xlsx`) ve CSV (UTF-8 ya da Windows-1254; `;`, `,` veya sekme ayraçlı) okur. Dosya önce önizlenir; hatalı satır varsa hiçbir kayıt yazılmaz.

- **Ürünler:** bir satır bir çeşittir (ürün kodu, beden, renk). Aynı dosyayı yeniden yüklemek çift kayıt açmaz; değişen ad, marka, kategori, KDV ve fiyatlar güncellenir. Boş barkoda mağaza içi bir EAN-13 verilir. Ürün oluşturma, ürün güncelleme ve fiyat güncelleme yetkileri gerekir.
- **Açılış stoğu:** indirilen sayım listesine adetler yazılıp yüklenir. Yalnızca hareketi ve stoğu olmayan raf-ürün çiftine yazılır; sonrası sayım veya stok düzeltmeyle yapılır. Stok düzeltme yetkisi gerekir.

### Tablolardan CSV dışa aktarma

Tabloların **CSV Dışa Aktar** düğmesi tabloda o an listelenen satırları, **Stok Değerleme CSV İndir** ise stok değerlemesini, Türkçe ayarlı bir bilgisayardaki Excel'in çift tıklayınca sütunlara ayırdığı biçimde yazar (`src/lib/csv.ts`):

- Hücreler noktalı virgülle (`;`) ayrılır; dosya UTF-8 (BOM'lu) olduğu için Türkçe harfler doğru görünür.
- Ondalıklar virgülle yazılır (`499,9`), Excel bunları sayı olarak okur.
- Sıfırla başlayan ya da 12 ve daha çok haneli rakam dizileri (barkod, telefon) `="0012345678905"` olarak yazılır. Excel bunları yazıldığı gibi metin gösterir; `8,69732E+12` yapmaz, baştaki sıfırı silmez. LibreOffice'te açarken **Formülleri değerlendir** (Evaluate formulas) işaretlenmezse bu hücreler `="…"` olarak görünür.
- `=`, `+`, `-`, `@`, sekme ya da satır sonu ile başlayan metnin başına kesme işareti (`'`) eklenir; Excel bu metni formül olarak çalıştırmaz, kesme işareti hücrede görünür. Metnin içinde virgül, noktalı virgül ya da satır sonundan hemen sonra gelen `=`, `+`, `-` ve `@` önüne de kesme işareti konur: dosyayı başka bir ayraçla okuyan bir program metni orada bölse bile yeni hücre formül olmaz.
- Sayılar ve tek başına `-` kesme işareti almaz. Tırnak işaretleri ikilenir, metin kendi hücresinde kalır.

Ayracı virgül olan (ör. İngilizce ayarlı) bir Excel dosyayı tek sütunda açar; orada dosya **Veri** sekmesinden metin/CSV olarak alınır ve ayraç olarak `;` seçilir.

İçe aktarma şablonlarının CSV'si de `;` ayraçlıdır ve aynı kaçışla yazılır, ama barkodları `="…"` ile sarmaz. Barkodların metin kalması için şablonun Excel (`.xlsx`) sürümü vardır. İçe aktarma, metnin başında `=`, `+`, `-` ve `@` önündeki kesme işaretini yeniden siler.
