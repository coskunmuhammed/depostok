# Bildirimler

**Menü:** Bildirimler · **Adres:** `/notifications` · [İçindekiler](README.md)

![Bildirim Merkezi ekranı](ekran/bildirimler.png)

## Ne işe yarar

Uygulamanın stok, kasa ve yazar kasa tarafında bulduğu sorunları tek listede toplar: kritik ve düşük stok, yeniden sipariş önerisi, kasa farkı, fiş ya da Z raporu uyuşmazlığı. Her bildirimin yanında **İncele** düğmesi vardır; bildirimin ilgili ekranını açar. Üst bağlantıdan bildirimler okundu olarak işaretlenir.

Bildirimler iki çeşittir: mağaza geneline gider (herkes görür) ve yalnız bir kullanıcıya gider. Liste size ait olanları ve mağaza genelindekileri gösterir.

## Hangi yetki açar

Bildirim merkezi için özel bir yetki gerekmez; giriş yapan her kullanıcı kendi bildirimlerini görür. Bildirimin ilgili ekranını açmak için o ekranın yetkisi gerekir.

## Adım adım kullanım

1. **Tüm Bildirimler** ve **Okunmamış** sekmeleriyle listeyi daraltın. **Okunmamış** sekmesinin yanındaki sayı okunmamış bildirim sayısıdır; **Tüm Bildirimler** sekmesinin yanındaki sayı toplam bildirim sayısıdır.
2. Bir bildirimin **İncele** düğmesine basın. Uygulama ilgili ekrana gider (ör. düşük stokta Stok ekranı).
3. Okuduğunuz bildirimi tek tek işaretlemek için bildirimdeki **Okundu yap** bağlantısına basın.
4. Hepsini bir kerede işaretlemek için sayfanın sağ üstündeki **Tümünü Okundu Yap** düğmesine basın.

### Bildirim düzeyleri

- **Kritik:** stok tükenmiş ya da yazar kasa fişi tutmuyor. Önce bu bildirimlere bakın.
- **Uyarı:** düşük stok, yeniden sipariş önerisi, 100 ₺ üstü kasa farkı ve Z raporu uyuşmazlığı.
- **Bilgi:** 100 ₺ altı kasa farkı gibi işlem gerektirmeyen kayıtlar.

## Hangi bildirimler gelir

Bugünkü kodda bildirim üreten olaylar şunlardır:

- **Kritik stok** ve **düşük stok / stok tükendi** uyarıları (kritik seviye ve son 30 günün çıkış hızına göre)
- **Yeniden sipariş önerisi**
- **Kasa farkı** (gün sonunda fark çıkınca)
- **Fiş ve Z raporu uyuşmazlığı**, **kartın tamamı iade edildi** uyarısı (yazar kasa)

Bildirim sayfasının açıklamasında geçen **fatura uyuşmazlığı**, **fazla mal kabul** ve **sipariş onay** bildirimleri bugünkü kodda üretilmez. Bu olaylar için [Faturalar](faturalar.md) ve [Satın Alma](satin-alma.md) ekranlarını kendiniz kontrol edin.

## Sık hatalar

- **Fatura uyuşmazlığı için bildirim gelmedi.** Bu bildirim bugün üretilmez. Faturalar ekranındaki **İnceleme Bekliyor** ve fark durumlarına bakın.
- **Okundu işaretlemek bildirimi silmez.** Okunan bildirim listede kalır; **Okunmamış** sekmesinden çıkar.
- **Düşük stok bildirimi aynı ürün için tekrar gelmiyor.** Her düşüş için bildirim bir kez üretilir; stok düzelip yeniden düşerse yeni bildirim açılır.

## İlgili kararlar

- 13 Aralık 2026: akıllı stok öneri motoru uyarılarını uygulama içi bildirim olarak da üretir.
- 13 Aralık 2026: yeniden sipariş uyarısı, stok kritik seviyenin üstündeyken, ama eldeki ile açık siparişlerin toplamı yeniden sipariş noktasında ya da altındaysa verilir. Yeniden sipariş noktası, son 30 günün günlük ortalama çıkışı × 7 gün + kritik seviyedir.
- 13 Aralık 2026: stok düzelip yeniden düşerse bildirim yeniden açılır; her yeni düşüş bir kez bildirilir.

Kararların tamamı: [KARARLAR.md](../KARARLAR.md)
