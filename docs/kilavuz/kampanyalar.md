# Kampanyalar

**Adres:** `/campaigns` · **Menüde yok:** Kampanyalar sol menüde listelenmez; ekrana yalnız adresiyle gidilir. **Yetki:** `RETAIL_CAMPAIGN_VIEW` (görmek), `RETAIL_CAMPAIGN_MANAGE` (oluşturmak)

Kampanyalar ekranı perakende kampanyalarını tanımlar ve bir sepetin kampanyalarla nasıl fiyatlanacağını simülatörde gösterir.

![Kampanyalar](gorseller/kampanyalar.png)

*Görüntü örnek veriyle çekildi; listede örnek kampanya «Yaz Sezonu İndirimi» (KLV-YAZ-10) var.*

## Önemli: kampanya bu sürümde kasada uygulanmaz

Kampanya tanımlamak, kasa satışına indirim olarak yansımaz. Kasa ekranı kampanya hesabını çağırmaz; kampanya yalnız **Kampanya Simülatörü**'nde hesaplanır. Kampanyanın kasada görünmesi için ayrı bir geliştirme gerekir. Bu sayfa kampanya tanımını ve simülatörü anlatır; kasiyer kampanya indirimi beklememelidir.

## Ekranda ne var

- **Kampanya Listesi:** Tanımlı kampanyalar, tipleri ve durumları.
- **Kampanya Simülatörü:** Bir varyant kimliği (UUID) ve adet girilir. Barkod kabul edilmez. Sonuç raporu brüt fiyatı (ara toplam), uygulanan kampanya indirimini ve net ödenecek tutarı gösterir.
- **Yeni Kampanya Oluştur:** Pencerede yalnız **Kampanya Adı**, **Kampanya Kodu** ve **İndirim Oranı (%)** alanları vardır. Kampanya tipi, öncelik ve çakışma seçimi bu sürümde yoktur.

## Adım adım: kampanya oluştur

1. Menü dışı adresi açın: `/campaigns`.
2. **Yeni Kampanya Oluştur**'a basın.
3. **Kampanya Adı** ve **Kampanya Kodu** alanlarını doldurun.
4. **İndirim Oranı (%)** kutusuna oranı yazın.
5. **Oluştur ve Kaydet**'e basın ve **Kampanya Listesi**nde kontrol edin.

## Adım adım: simülatör

1. Sayfadaki **Kampanya Simülatörü** sekmesine geçin.
2. **Varyant ID veya Barkod** kutusuna ürün varyantının kimliğini (UUID) yazın. Kutu barkodu kabul etmez.
3. **Adet**'i girin ve hesaplayın.
4. Sonuç raporunda brüt, indirim ve net tutarı kontrol edin.

## Sık hatalar

- **Kampanya kasada görünmüyor.** Bu sürümde kasa kampanya uygulamaz. Simülatörde doğru görünüyorsa kampanya tanımı doğrudur; kasa uygulaması ayrı bir iştir.
- **Kampanya ekranı boş.** Kampanya tanımlanmamıştır ya da kullanıcının `RETAIL_CAMPAIGN_VIEW` yetkisi yoktur.
- **Simülatör barkodu kabul etmiyor.** Simülatör yalnız varyant kimliğini (UUID) kabul eder. Barkoddan varyant kimliğini bulup yazın.

## İlgili kararlar

- Kampanya ekranının menüde olmaması ve adresle yazılması: [karar kaydı](../KARARLAR.md) (15 Aralık 2026)
