# Hızlı başlangıç: depo personeli

Bu sayfa depo personelinin ilk vardiyasında yapacağı işleri sırayla anlatır. Her ekranın tam anlatımı ilgili sayfadadır; buradaki bağlantılardan açın.

**Varsayılan rol:** Depo personeli (`WAREHOUSE_STAFF`). Bu rolde ürünleri görme, transfer, sayım okutma ve mobil raf işleri açıktır. Mal kabul ekranı açılır ama sipariş ve tedarikçi yükleme yetkisi bu rolde yoktur; bu yüzden bu rolle mal kabul tamamlanamaz (aşağıdaki uyarıya bakın). Ürün oluşturma ve stok düzeltme bu rolde yoktur; bunlar için yöneticinize danışın. Sayım açma ve onaylama düğmeleri bu rolde görünebilir, ama istekler sunucuda `403` ile reddedilir.

> **Önce bilin:** Depo personeli bu rolle hiçbir mal kabulü tamamlayamaz. Masaüstünde sipariş (`PURCHASE_ORDER_VIEW`), telefonda tedarikçi listesi (`SUPPLIER_MANAGE`) bu rolde yoktur; sipariş ve tedarikçi listeleri yüklenmezse kayıt yapılamaz. Mağaza müdürü yalnız telefonda siparişsiz kabul yapabilir; siparişli kabul yalnız Yönetici'dedir. Bu sorun ayrı bir iş olarak takip edilir. Ayrıntı: [Mal Kabul](mal-kabul.md#bilinen-sorunlar), [Mobil mal kabul](mobil-mal-kabul.md#bilinen-sorunlar).

## Gelen mal kabulü (masaüstü)

1. Menüden **Mal Kabul** (`/goods-receipts`) ekranını açın ve **Yeni Mal Kabul Başlat** düğmesine basın.
2. Siparişi seçin, irsaliye bilgisini girin, barkodları okutun.
3. Kabul ayrımında sağlam, hasarlı ve reddedilen adetleri ayırın, raf ve karantinayı seçin.
4. Önizlemeyi kontrol edip **Kesinleştir ve Stoklara Aktar** ile kaydedin.

Ayrıntı: [Mal Kabul](mal-kabul.md).

## Gelen mal kabulü (telefon)

1. Telefonda **Mobil Terminal** ekranından **Mal Kabul** seçin.
2. İrsaliyeyi girin, ürünleri okutun, adetleri yazın.
3. Kesinleştirin. Kayıt tamamlanamazsa kayıt masaüstü **Mal Kabul** listesinde **Taslak** olarak durur; oradan **Kesinleştir** ile tamamlayın. Aynı irsaliyeyi yeniden göndermeyin.

Ayrıntı: [Mobil mal kabul](mobil-mal-kabul.md).

## Depo transferi

1. **Transferler** (`/transfers`) ekranında **Yeni Transfer Oluştur** ile sihirbazı açın ve kalemleri kontrol edin.
2. Sihirbazın son adımı transferi hemen yazar; ayrı bir onay adımı yoktur. Stok hedefe o anda taşınır.
3. Telefonda raf taşıyorsanız **Mobil Terminal** üzerinden **Transfer** kartını açın ve kaynak rafı, ürünü ve hedef rafı okutun.

Ayrıntı: [Transferler](transferler.md), [Mobil raf transferi](mobil-raf-transferi.md).

## Gün içinde stok bakımı

- **Stok** (`/stock-control`) ekranında uyarılara bakın: kritik stok ve yeniden sipariş önerileri oradadır.
- Yanlış bir hareketi geri almanız gerekirse önce yöneticinize sorun; geri alma yetkisi her rolde yoktur.

Ayrıntı: [Stok](stok.md).

## Sık hatalar

- **Mal kabul kaydı kesinleşmiyor:** birim maliyet boş kalmış olabilir ya da okutulan adet siparişten fazladır. Hata satırına bakın.
- **Transfer yapılamıyor, yetki hatası:** rolünüzde `STOCK_TRANSFER` yoksa transfer yapamazsınız. Bu durumda yöneticinizden rolünüze bu yetkiyi vermesini isteyin.
- **Barkod bulunamadı:** ürün henüz oluşturulmamış ya da barkodu boş olabilir. [Ürünler](urunler.md) sayfasına bakın.
