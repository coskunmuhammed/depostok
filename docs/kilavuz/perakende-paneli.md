# Perakende paneli

**Menü:** yok · **Adres:** `/retail-dashboard` · [İçindekiler](README.md)

**Menüde yok.** Bu sayfaya kenar çubuğunda ya da başka bir ekranda bağlantı yoktur; adresi doğrudan yazarak açılır.

![Perakende Yönetim Paneli ekranı](ekran/perakende-paneli.png)

## Ne işe yarar

Perakende satış performansını tek bakışta gösterir: net satış, brüt kar marjı (yalnız Maliyet görme yetkisi olana), ortalama sepet tutarı, sepet başına adet, iade oranı, indirim oranı, satış oranı ve sadakat müşteri payı. Ayrıca beden dağılımı performansını ve indirim önerilerini listeler.

İndirim önerileri aktif varyantlar için iki kuraldan biriyle çıkar. (1) Son 90 günde tamamlanmış satışı olmayan ve kullanılabilir stoku en az 10 olan varyant, ölü stok sayılır ve **%30 öneri** olarak gösterilir. (2) Bunun dışında, 90 günlük satış oranı %15'in altında ve kullanılabilir stoku en az 20 olan varyant **%20 öneri** alır. Kullanılabilir stok sıfırsa öneri çıkmaz. Öneri fiyatı kendiliğinden değiştirmez; karar sizindir.

**Kullanılabilir stok** satılabilir ve karantina olmayan raflardaki adetlerden ayrılmış (rezerve) adetler düşülerek bulunur. Karantina rafındaki hasarlı ürün buna girmez: indirim önerisi doğurmaz ve satış oranını düşürmez.

## Hangi yetki açar

| Ne yapılır | Yetki | Kimde açık |
| --- | --- | --- |
| Paneli görmek | Satış analizleri (`RETAIL_ANALYTICS_VIEW`) | Yönetici, Mağaza müdürü |
| **Brüt Kar Marjı** kartını görmek | Maliyet görme (`COST_VIEW`) | Yönetici, Mağaza müdürü |

## Adım adım kullanım

1. Tarayıcının adres çubuğuna `/retail-dashboard` yazın ya da yöneticinizden adresi isteyin.
2. Üstteki kartlar son 30 günün özetidir: Maliyet görme yetkisi olana sekiz, olmayana **Brüt Kar Marjı** olmadan yedi kart. **Net satış** iadeler düşüldükten sonraki tutardır. **Satış oranı** son 30 günde satılan adedin, satılan adet ile bütün depolardaki kullanılabilir stokun toplamına oranıdır.
3. **Beden Dağılımı Performansı** alanında bedenlerin satış payını inceleyin.
4. **İndirim Değerlendirme Önerileri** listesinde her ürünün mevcut stoğunu ve satış oranını görün. Liste yalnız okunur; indirimi uygulamak için fiyat listesini ayrıca değiştirin.

## Sık hatalar

- **Kartların hepsi sıfır.** Son 30 günde kasadan satış yapılmamıştır. Satış yapıldıkça rakamlar güncellenir.
- **Sayfa açılmıyor ya da yetki hatası veriyor.** Analiz yetkisi yalnızca yönetici ve müdürde açıktır. Kasiyer ve personel bu sayfayı göremez.
- **Öneri çıkmıyor.** Kullanılabilir stok sıfırsa öneri çıkmaz. Ürünün bütün stoku karantina rafındaysa kullanılabilir stoku sıfırdır. Ölü stok için son 90 günde satış olmamalı ve stok en az 10 olmalıdır; %20 önerisi için satış oranı %15'in altında, stok en az 20 olmalıdır.

## İlgili kararlar

- Karar (15 Aralık 2026): Maliyet görme yetkisi olmayan kullanıcıya stok maliyeti toplamları, maliyet dağılımı ve brüt kâr gösterilmez; ana sayfada yerine potansiyel satış değeri görünür. Gerekçe: bu rakamlar alış fiyatından hesaplanır ve maliyeti ele verebilir. Bedeli: Maliyet görme yetkisi verilmemiş müdür ana sayfadaki stok maliyeti kartını görmez.
- Kararların tamamı: [KARARLAR.md](../KARARLAR.md)
