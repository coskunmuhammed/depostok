# Barkod ve Etiket

Menü: **Barkod ve Etiket** · Adres: `/labels` · Ekranı açan yetki: `LABEL_PRINT`

## Ne işe yarar

Ürün varyantı için termal yazıcıda basılacak etiketi hazırlar ve yazdırır. Etiket; marka, ürün adı, SKU, beden ve barkoddan oluşur. Boyut, yazıcı çözünürlüğü (DPI), baskı adedi ve biçim (HTML/SVG ya da ZPL) seçilebilir. Etiket basımı hiçbir kayıt yazmaz; stok ya da ürün değişmez.

![Barkod ve Etiket ekranının seed verisiyle görünümü](ekran/barkod-ve-etiket.png)

## Hangi yetki neyi açar

| İşlem | Yetki |
| --- | --- |
| Ekranı açmak ve etiket basmak | `LABEL_PRINT` (kenar çubuğu bağlantısı bu yetkiye bağlıdır) |

`LABEL_PRINT` sunucuda ayrıca denetlenmez; ekranı yalnızca kenar çubuğu gizler. Varsayılan rollerde **Yönetici**, **Mağaza müdürü**, **Depo personeli** ve **Satış personeli** bu yetkiye sahiptir; **Sayım personeli** sahip değildir.

## Adım adım kullanım

1. Menüden **Barkod ve Etiket**'i açın.
2. **Ürün** ve **Varyant** seçicilerinden etiketi basılacak varyantı seçin. Sayfa açılınca ilk ürün ve ilk varyant seçilidir.
3. **Etiket & Yazıcı Ayarları** bölümünde boyutu seçin: *50x30 mm (Standart)*, *40x20 mm*, *40x30 mm* ya da *50x40 mm*.
4. Çözünürlüğü seçin: *203 DPI* (8 nokta/mm) ya da *300 DPI* (12 nokta/mm). Yazıcınızın özelliğine bakın.
5. **Baskı Adedi**'ni girin (1 ile 500 arası).
6. **Yazıcı Formatı**'nı seçin:
   - **HTML/SVG Tarayıcı Yazdırma**: tarayıcının yazdırma penceresi açılır. Xprinter, TSC ve Zebra yazıcılar için uygundur.
   - **Zebra ZPL II Ham Kod Çıktısı**: ZPL kodu ekranda bir metin kutusunda belirir. Kod bu ekrandan yazıcıya gönderilmez; kopyalanıp yazıcı yazılımına verilir.
7. Kalibrasyon için **Cetvel & Kalibrasyon Çizgilerini Göster** kutusunu işaretleyin.
8. **Yazdır (n Adet)**'e basın.

## Sık hatalar

- **Etiket yanlış ürünün.** Sayfa ilk ürünü ve ilk varyantı seçer. Basmadan önce **Ürün** ve **Varyant** seçicisini kontrol edin.
- **Yazdırma penceresi açılmadı.** Tarayıcı açılır pencereyi engellemiş olabilir; izin verip yeniden basın.
- **Etiketin barkodu bir başka ürününki gibi görünüyor.** Varyantın barkodu yoksa sayfa sabit bir yedek barkod (`868000100102`) basar. Basmadan önce **Varyant**'ın barkodunu **Ürünler** ekranında kontrol edin.
- **Boyut yazıcıya uymuyor.** Seçilen boyut ile etiket rulosunun boyutu aynı olmalıdır; yazıcının kalibrasyonunu çizgi testiyle doğrulayın.

## Bilinen sorunlar

- **Stok ekranındaki «Etiket Bas» düğmesi seçili varyantı açmaz.** Düğme bu ekrana varyant kimliğini taşır, ama sayfa bu kimliği okumaz; her zaman ilk varyant seçilir. Etiketi istediğiniz varyantı seçerek basın.
- **Barkodu olmayan varyant için yedek barkod basılır.** Sayfa barkodu yoksa sabit bir barkod yazar ve uyarı vermez. Her varyantın barkodu olduğundan emin olun.
- **ZPL çıktısı yazıcıya gönderilmez.** Kod yalnızca ekranda gösterilir.

## İlgili kararlar

- Barkod ve etiket için kayıtlı bir karar yoktur. Ürün barkodlarının oluşumu [İçe Aktarma](ice-aktarma.md) ve [Ürünler](urunler.md) sayfalarında anlatılır.
