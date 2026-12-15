# Hızlı başlangıç: depo personeli

Bu sayfa depo personelinin ilk vardiyasında yapacağı işleri sırayla anlatır. Her ekranın tam anlatımı ilgili sayfadadır; buradaki bağlantılardan açın.

**Varsayılan rol:** Depo personeli (`WAREHOUSE_STAFF`). Bu rolde ürünleri görme, mal kabul, transfer, sayım okutma ve mobil ekranlar açıktır. Ürün oluşturma, stok düzeltme ve sayım açma ya da onaylama bu rolde yoktur; bunlar için yöneticinize danışın.

## Gelen mal kabulü (masaüstü)

1. Menüden **Mal Kabul** (`/goods-receipts`) ekranını açın ve **Mal Kabul Yap** düğmesine basın.
2. Siparişi seçin, irsaliye bilgisini girin, barkodları okutun.
3. Kabul ayrımında sağlam, hasarlı ve reddedilen adetleri ayırın, raf ve karantinayı seçin.
4. Önizlemeyi kontrol edip **Kesinleştir ve Stoklara Aktar** ile kaydedin.

Ayrıntı: [Mal Kabul](mal-kabul.md).

## Gelen mal kabulü (telefon)

1. Telefonda **Mobil Terminal** ekranından **Mal Kabul** seçin.
2. İrsaliyeyi girin, ürünleri okutun, adetleri yazın.
3. Kesinleştirin. Kayıt tamamlanamazsa **Bekleyen taslaklar** ekranına bakın.

Ayrıntı: [Mobil mal kabul](mobil-mal-kabul.md).

## Raflar arası ve depo transferi

1. **Transferler** (`/transfers`) ekranından bekleyen transferi açın ve sihirbazla kalemleri kontrol edin.
2. Onaylayın; stok hedefe taşınır.
3. Telefonda raf taşıyorsanız **Raf Transferi** ekranında kaynak rafı, ürünü ve hedef rafı okutun.

Ayrıntı: [Transferler](transferler.md), [Mobil raf transferi](mobil-raf-transferi.md).

## Gün içinde stok bakımı

- **Stok** (`/stock-control`) ekranında uyarılara bakın: kritik stok ve yeniden sipariş önerileri oradadır.
- Yanlış bir hareketi geri almanız gerekirse önce yöneticinize sorun; geri alma yetkisi her rolde yoktur.

Ayrıntı: [Stok](stok.md).

## Sık hatalar

- **Mal kabul kaydı kesinleşmiyor:** birim maliyet boş kalmış olabilir ya da okutulan adet siparişten fazladır. Hata satırına bakın.
- **Transfer onayında yetki hatası:** rolünüzde `STOCK_TRANSFER` yoktur; yöneticiye bildirin.
- **Barkod bulunamadı:** ürün henüz oluşturulmamış ya da barkodu boş olabilir. [Ürünler](urunler.md) sayfasına bakın.
