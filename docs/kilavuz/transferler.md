# Transferler

Menü: **Transferler** · Adres: `/transfers` · Ekranı açan yetki: `STOCK_TRANSFER`

## Ne işe yarar

Depolar ve raflar arasında stok taşır. Sihirbaz kaynak ve hedef depoyu seçtirir, ürünleri barkodla ekletir, miktarları kaynak stokla kontrol eder ve hedef rafı seçtirir. Onaylanınca stok kaynak raftan hedef rafa geçer ve bir transfer kaydı oluşur. Liste, son 100 transfer hareketini gösterir; her satırda **Transfer Detayı** açılabilir.

![Transferler ekranının seed verisiyle görünümü](ekran/transferler.png)

Transferin türü depoların türünden belirlenir: depodan mağazaya, mağazadan depoya ya da raflar arası transfer. Liste bu üç türü gösterir.

## Hangi yetki neyi açar

| İşlem | Yetki |
| --- | --- |
| Transfer listesini ve detayını görmek, sihirbazı açmak | `STOCK_TRANSFER` |
| Transferi onaylayıp stoğu taşımak | `STOCK_TRANSFER` |

Varsayılan rollerde `STOCK_TRANSFER` **Yönetici**, **Mağaza müdürü**, **Depo personeli** ve **Satış personeli** rollerindedir. **Sayım personeli** transfer yapamaz: ekran açılır, ama onay sunucuda `403` ile reddedilir.

## Adım adım kullanım

1. Menüden **Transferler**'i açın ve **Yeni Transfer Oluştur**'a basın. Stok ekranındaki **Transfer Et** düğmesi de aynı sihirbazı açar.
2. **Kaynak Depo**'yu seçin. Kaynak olarak yalnızca miktarı (rezerve düşülmüş) pozitif olan ürünler gösterilir.
3. **Hedef Depo**'yu seçin.
4. **Ürün Seçimi**: ürün barkodunu okutun ya da yazıp Enter'a basın. Her okutma ürünü bir artırır; kaynakta yoksa *'… barkodu kaynak depodaki stokta bulunamadı.'* uyarısı çıkar. **Ekle** düğmesi de aynı işi yapar.
5. **Miktar Kontrolü**: her kalemin miktarını girin. Miktar 1 ile kaynakta kullanılabilir adet arasında olmalıdır.
6. **Raf Seçimi**: hedef rafı seçin. Kaynak rafla hedef raf aynı olamaz.
7. **Özet & Onay**: kalemleri ve rafları kontrol edip **Transferi Başlat**'a basın.

Onayda transfer hemen yazılır; taslak adımı yoktur. Liste yenilenir ve yeni kayıt en üstte görünür. Satıra tıklayınca **Transfer Detayı** çekmecesi açılır: hareket türü, kaynak, hedef ve kalemler.

Transfer kaydını düzeltmek için bir düzenleme ya da iptal düğmesi yoktur. Yanlış bir transferi, stok ekranındaki hareket geçmişinden geri alın ([stok](stok.md#adım-adım-kullanım) sayfasındaki 5. adıma bakın) ya da ters yönde yeni bir transfer açın.

## Sık hatalar

- **"Yetersiz stok!"** Kaynak rafta yazdığınız miktar kadar kullanılabilir stok yok. Rezerve adetler de düşülür; stok ekranında kaynak rafın satılabilir adedine bakın.
- **"Kaynak raf ile hedef raf aynı olamaz."** Aynı rafı iki yana seçtiniz. Hedef rafı değiştirin.
- **"Hedef rafı seçin."** Onay için hedef raf zorunludur; bütün kalemler aynı hedef rafa gider.
- **Ürün listede yok.** Kaynak depoda kullanılabilir stoğu olmayan ürün sihirbazda çıkmaz; barkodu doğru okutup okutmadığınızı ve kaynak depoyu kontrol edin.

## Bilinen sorunlar

- Kaynak ve hedef depo aynı seçilebilir; bu durumda sihirbaz engel koymaz. Hedef depoyu kontrol edin.
- Sihirbaz bir taslak kaydetmez; yarım kalan bir transfer sayfadan çıkınca kaybolur.

## İlgili kararlar

- [Stok bildirimleri](../KARARLAR.md#stok-bildirimleri): depodan mağazaya taşımanın satış hızına sayılmaması.
- [El terminali raf transferi](mobil-raf-transferi.md) aynı kuralları telefondan uygular.
