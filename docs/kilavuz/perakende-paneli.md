# Perakende paneli

**Menü:** yok · **Adres:** `/retail-dashboard` · [İçindekiler](README.md)

**Menüde yok.** Bu sayfaya kenar çubuğunda ya da başka bir ekranda bağlantı yoktur; adresi doğrudan yazarak açılır.

![Perakende Yönetim Paneli ekranı](ekran/perakende-paneli.png)

## Ne işe yarar

Perakende satış performansını tek bakışta gösterir: net satış, brüt kar marjı, ortalama sepet tutarı, sepet başına adet, iade oranı, indirim oranı, satış oranı ve sadakat müşteri payı. Ayrıca beden dağılımı performansını ve indirim önerilerini listeler.

İndirim önerileri şu kurala göre çıkar: 90 gündür hareket görmeyen ve 10 adetten fazla stoku olan ürün, ölü stok sayılır ve **%30 öneri** olarak gösterilir. Öneri fiyatı kendiliğinden değiştirmez; karar sizindir.

## Hangi yetki açar

| Ne yapılır | Yetki | Kimde açık |
| --- | --- | --- |
| Paneli görmek | Satış analizleri (`RETAIL_ANALYTICS_VIEW`) | Yönetici, Mağaza müdürü |

## Adım adım kullanım

1. Tarayıcının adres çubuğuna `/retail-dashboard` yazın ya da yöneticinizden adresi isteyin.
2. Üstteki sekiz kart son 30 günün özetidir. **Net satış** iadeler düşüldükten sonraki tutardır.
3. **Beden Dağılımı Performansı** alanında bedenlerin satış payını inceleyin.
4. **İndirim Değerlendirme Önerileri** listesinde her ürünün mevcut stoğunu ve satış oranını görün. Liste yalnız okunur; indirimi uygulamak için fiyat listesini ayrıca değiştirin.

## Sık hatalar

- **Kartların hepsi sıfır.** Son 30 günde kasadan satış yapılmamıştır. Satış yapıldıkça rakamlar güncellenir.
- **Sayfa açılmıyor ya da yetki hatası veriyor.** Analiz yetkisi yalnızca yönetici ve müdürde açıktır. Kasiyer ve personel bu sayfayı göremez.
- **Öneri çıkmıyor.** Öneri için ürünün stoğu 10 adetten fazla ve son 90 günde hareketi olmamalıdır.

## İlgili kararlar

- Bu sayfa için kayıtlı ayrı bir karar yoktur.
- Kararların tamamı: [KARARLAR.md](../KARARLAR.md)
