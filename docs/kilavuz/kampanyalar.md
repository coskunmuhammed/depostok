# Kampanyalar

**Adres:** `/campaigns` · **Menüde yok:** Kampanyalar sol menüde listelenmez; ekrana adresiyle ya da Kampanya simülatörü bağlantısıyla gidilir. **Yetki:** `RETAIL_CAMPAIGN_VIEW` (görmek), `RETAIL_CAMPAIGN_MANAGE` (oluşturmak)

Kampanyalar ekranı perakende kampanyalarını tanımlar ve bir sepetin kampanyalarla nasıl fiyatlanacağını simülatörde gösterir.

![Kampanyalar](gorseller/kampanyalar.png)

*Görüntü seed verisiyle çekildi; seed'de kampanya yok, liste sıfırdır.*

## Önemli: kampanya bu sürümde kasada uygulanmaz

Kampanya tanımlamak, kasa satışına indirim olarak yansımaz. Kasa ekranı kampanya hesabını çağırmaz; kampanya yalnız **Kampanya Simülatörü**'nde hesaplanır. Kampanyanın kasada görünmesi için ayrı bir geliştirme gerekir. Bu sayfa kampanya tanımını ve simülatörü anlatır; kasiyer kampanya indirimi beklememelidir.

## Ekranda ne var

- **Kampanya Listesi:** Tanımlı kampanyalar, tipleri ve durumları.
- **Kampanya Simülatörü:** Bir varyant kimliği (UUID) ya da barkod ve adet girilir. Sonuç raporu brüt fiyatı (ara toplam), uygulanan kampanya indirimini ve net ödenecek tutarı gösterir.
- **Yeni Kampanya Oluştur:** Kampanya adı, kampanya kodu, indirim oranı (%), kampanya tipi, öncelik ve çakışma mantığı.

## Adım adım: kampanya oluştur

1. Menü dışı adresi açın: `/campaigns`.
2. **Yeni Kampanya Oluştur**'a basın.
3. **Kampanya Adı** ve **Kampanya Kodu** alanlarını doldurun.
4. **Kampanya Tipi**ni seçin. Tip, indirimin nasıl hesaplanacağını belirler (yüzde indirim, tutar indirimi, X alana Y bedava vb.).
5. **Öncelik** ve **Çakışma Mantığı** ile birden çok kampanyanın birlikte nasıl uygulanacağını belirleyin.
6. Kaydedin ve **Kampanya Listesi**nde kontrol edin.

## Adım adım: simülatör

1. **Kampanya Simülatörü** sekmesine geçin.
2. **Varyant ID veya Barkod** kutusuna ürünün barkodunu ya da varyant kimliğini yazın.
3. **Adet**'i girin ve hesaplayın.
4. Sonuç raporunda brüt, indirim ve net tutarı kontrol edin.

## Sık hatalar

- **Kampanya kasada görünmüyor.** Bu sürümde kasa kampanya uygulamaz. Simülatörde doğru görünüyorsa kampanya tanımı doğrudur; kasa uygulaması ayrı bir iştir.
- **Kampanya ekranı boş.** Kampanya tanımlanmamıştır ya da kullanıcının `RETAIL_CAMPAIGN_VIEW` yetkisi yoktur.
- **Simülatör barkodu tanımıyor.** Barkodun ürün varyantına bağlı olduğunu ve varyantın aktif olduğunu kontrol edin.

## İlgili kararlar

- Kampanya ekranının menüde olmaması ve adresle yazılması: [karar kaydı](../KARARLAR.md) (15 Aralık 2026)
