# Genel Bakış

**Menü:** Genel Bakış · **Adres:** `/` · [İçindekiler](README.md)

![Genel Bakış ekranı](ekran/genel-bakis.png)

## Ne işe yarar

Genel Bakış, mağazanın gün içindeki durumunu tek ekranda gösterir: fiziksel stok, stok maliyeti (Maliyet görme yetkisi olmayana potansiyel satış değeri), satılabilir ve karantina stoku, kritik stok, stoksuz ürünler, bugün gelen ve çıkan mallar, Taslak ve Onaylandı durumundaki satın alma siparişleri ve fatura uyuşmazlıkları. Her uyarı kartındaki bağlantı, ilgili ekrana götürür. Sayfanın altında **Operasyon Aktivite Akışı** canlı stok hareketlerini listeler.

Ekranın başlığı **Operasyon Komuta Merkezi**dir. Ekran, oturum açan her kullanıcıya açıktır; kartların hiçbiri ayrı bir yetki istemez; yalnız stok maliyeti kartı ve kategori maliyet dağılımı Maliyet görme (`COST_VIEW`) yetkisine bağlıdır. Kartın bağlantısı gittiği ekranın yetkisini ister: örneğin **Onayla** bağlantısı Satın Alma ekranına gider; orada yetki yoksa ekran yetki iletisi gösterir.

## Hangi yetki açar

| Ne yapılır | Yetki | Kimde açık |
| --- | --- | --- |
| Genel Bakış ekranını görmek | Yok | Oturum açan tüm kullanıcılar |
| **Toplam Stok Maliyeti** kartını ve kategori bazlı maliyet dağılımını görmek | Maliyet görme (`COST_VIEW`) | Yönetici, Mağaza müdürü |
| Kartların bağlandığı ekranlara gitmek | O ekranın yetkisi (ör. Satın Alma için `PURCHASE_ORDER_VIEW`) | Yetkiye göre |
| Denetim kayıtlarına gitmek (**Tümü**) | Denetim kayıtlarını görme (`AUDIT_LOG_VIEW`) | Yönetici, Mağaza müdürü |

## Ekran bölümleri

**Üst kartlar:** Toplam Fiziksel Stok, Toplam Stok Maliyeti, Satılabilir Stok ve Karantina Stok. Maliyet görme yetkisi olmayan kullanıcıda **Toplam Stok Maliyeti** kartının yerinde **Potansiyel Satış Değeri** (stok × satış fiyatı) görünür; **Kategori Bazlı Stok Değeri Dağılımı** panelinde maliyetin yalnız bu yetkisi olana göründüğünü söyleyen satır yer alır. Satılabilir ve karantina kartları Stok Kontrol Merkezi'nde ilgili duruma süzülmüş listeye gider.

**Uyarı kartları:**

| Kart | Ne gösterir | Bağlantı |
| --- | --- | --- |
| Kritik stok | Kritik seviyedeki ürün sayısı | **İncele** → Stok Kontrol Merkezi, kritik süzgeci |
| Stoksuz varyant | Stoğu sıfır olan varyant sayısı | **Görüntüle** → Ürünler, stoksuz süzgeci |
| Bugün gelen | Bugün gelen mal | **Mal Kabul** → Mal Kabul |
| Bugün çıkan | Bugün çıkan mal | **Hareketler** → Raporlar |
| Bekleyen sipariş | Taslak ve Onaylandı durumundaki satın alma siparişlerinin sayısı | **Onayla** → Satın Alma |
| Fatura hatası | Fatura hatası sayısı | **Eşleştir** → Faturalar |

**Alt bölüm:** **Operasyon Aktivite Akışı** ve sağ üstündeki **Tümü** bağlantısı, denetim kayıtlarını açar.

**Düğmeler:** **Stok Kontrol Merkezi** stok ekranına, **Raporlar** rapor ekranına götürür.

## Adım adım kullanım

1. Uygulamayı açtığınızda Genel Bakış ekranı gelir.
2. Üst kartlardan stok durumuna bakın.
3. Uyarı kartlarında sayı sıfırdan büyükse **İncele**, **Görüntüle**, **Onayla**, **Eşleştir** gibi bağlantıya basın. Sayfa açılırken sizin yetkinize bakılır.
4. Gün içinde yapılan son işlemleri görmek için **Operasyon Aktivite Akışı** kartını okuyun. Tüm kayıtlar için **Tümü**'ye basın.

## Sık hatalar

- **Toplam Stok Maliyeti yerine Potansiyel Satış Değeri görünüyor.** Hesabınızda Maliyet görme yetkisi yoktur; bu bir hata değildir. Yetkiyi yönetici Rol yetkileri ekranından verir.
- **Uyarı bağlantısına basınca yetki iletisi çıkıyor.** Hesabınızda o ekranın yetkisi yoktur. Ekranın yetkisi için [Roller ve yetkiler](../roller.md) belgesine bakın ya da yöneticinizden isteyin.

## İlgili kararlar

- Karar (15 Aralık 2026): Maliyet görme yetkisi olmayan kullanıcıya stok maliyeti toplamları, maliyet dağılımı ve brüt kâr gösterilmez; ana sayfada yerine potansiyel satış değeri görünür. Gerekçe: bu rakamlar alış fiyatından hesaplanır ve maliyeti ele verebilir. Bedeli: Maliyet görme yetkisi verilmemiş müdür ana sayfadaki stok maliyeti kartını görmez.
- Kartların ve uyarıların ne zaman üretildiği ve hangi yetkiye bağlandığı için [Roller ve yetkiler](../roller.md) ve [Ekran kuralları](../kurallar.md) belgelerine bakın.
- Kararların kaydı [KARARLAR.md](../KARARLAR.md) dosyasındadır.
