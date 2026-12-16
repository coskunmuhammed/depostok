# Mobil ürün sorgu

Menü: **Mobil Terminal** → **Ürün Sorgula** (ve **Raf Sorgula**) · Adres: `/mobile/lookup` · Yetki: `PRODUCT_VIEW`

## Ne işe yarar

Bir barkodu okutup ürünü bulur: adı, SKU'su, toplam stoku ve her depo ile rafındaki adedi gösterir. Ekrandan hiçbir şey değişmez. Bir ürünün hangi depo ve rafta ne kadar olduğunu gösterir; bir rafın içeriğini raf bazında listeleyen bir görünüm yoktur.

![Mobil ürün sorgu ekranı](ekran/mobil-urun-sorgu.png)

## Hangi yetki neyi açar

| Bilgi | Yetki |
| --- | --- |
| Ürün, SKU, toplam stok, depo ve raf adetleri | `PRODUCT_VIEW` |
| Satış fiyatı | `PRICE_VIEW` |
| Birim maliyet | `COST_VIEW` |

Varsayılan rollerde `PRODUCT_VIEW` tüm rollerde vardır. `PRICE_VIEW` **Yönetici**, **Mağaza müdürü**, **Satış personeli** ve **Kasiyer** rollerindedir. `COST_VIEW` **Yönetici** ve **Mağaza müdürü** rollerindedir. Yetkisi olmayan bilgi ekranda gösterilmez.

## Adım adım kullanım

1. **Mobil Terminal**'den **Ürün Sorgula**'yı açın.
2. **Barkod girin veya okutun...** alanına barkodu okutun ya da yazın.
3. **Sorgula**'ya basın ya da Enter'a basın.
4. Sonuçta ürün adı, SKU, **Toplam Stok** ve **Depo & Raf Lokasyonları** listesi görünür. Her raf ayrı bir satırdır.

## Sık hatalar

- **"'…' barkodlu ürün bulunamadı veya silinmiş."** Barkod hiçbir çeşide ait değil ya da ürün silinmiş. Barkodu kontrol edin.
- **"barcode parametresi gereklidir."** Barkod alanı boş gönderildi. Bir değer girin.
- **Fiyat ya da maliyet görünmüyor.** Bu bilgiler rolünüze bağlıdır (yukarıdaki tablo). Yetkiniz yoksa boş kalır; bu bir hata değildir.
- **Raf kodunu yazınca sonuç gelmiyor.** Bu ekran raf kodu aramaz, yalnızca ürün barkodu kabul eder; raf kodu bulunamadı yanıtı döndürür. Bir rafın içeriğini bu ekranda göremezsiniz.

## Bilinen sorunlar

- **Raf Sorgula** kartı bu ekranı açar; ayrı bir raf sorgu ekranı yoktur. Kart, raf kodunu almaz ve sonuç yine barkod sorgusu olur.
