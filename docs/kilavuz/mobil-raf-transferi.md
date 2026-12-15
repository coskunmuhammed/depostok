# Mobil raf transferi

Menü: **Mobil Terminal** → **Transfer** · Adres: `/mobile/transfer` · Yetki: `STOCK_TRANSFER`

## Ne işe yarar

Bir ürünü bir raftan başka bir rafa, telefonla taşır. Kaynak rafın barkodu, ürünün barkodu ve adet, hedef rafın barkodu sırayla okutulur. Onaylanınca stok kaynak raftan hedef rafa geçer ve ekran hareket numarasını gösterir. Hedef raf aynı depoda olabilir ya da başka depoda; hareketin türü depoların türünden kendiliğinden belirlenir (depodan mağazaya, mağazadan depoya ya da raflar arası).

![Mobil raf transferi ekranı](ekran/mobil-raf-transferi.png)

## Hangi yetki neyi açar

| İşlem | Yetki |
| --- | --- |
| Transferi onaylayıp stoğu taşımak | `STOCK_TRANSFER` |

Varsayılan rollerde **Yönetici**, **Mağaza müdürü**, **Depo personeli** ve **Satış personeli** bu yetkiye sahiptir. **Sayım personeli** transfer yapamaz: ekran açılır, ama onay sunucuda `403` ile reddedilir ve stok taşınmaz.

## Adım adım kullanım

1. **Adım 1: Kaynak raf barkodunu okutun.** Raf kodunu (örneğin `A-02-01`) okutun ya da yazın. Raf kodu büyük-küçük harf farkı gözetmeden bulunur.
2. **Adım 2: Ürün barkodu ve miktar.** Ürünün barkodunu ya da varyant SKU'sunu okutun. **Transfer Adedi**'ni girin; en az 1 olmalıdır.
3. **Adım 3: Hedef raf barkodunu okutun.** Hedef raf kodunu (örneğin `B-01-04`) okutun ya da yazın.
4. **Transferi Onayla & Bitir**'e basın. Başarılıysa **TRANSFER TAMAMLANDI!** ekranı ve hareket numarası görünür.
5. Yeni bir transfer için **Yeni Transfer Başlat**'a basın.

Onay tek istektir: transfer hemen yazılır, taslak yoktur. Aynı onay tekrar gönderilirse stok bir kez taşınır.

## Sık hatalar

- **"Lütfen kaynak raf kodunu girin veya okutun."** Adım 1 boş geçildi.
- **"Miktar 1 veya daha büyük olmalıdır."** Adet alanı boş ya da sıfır.
- **"Kaynak raf ile hedef raf aynı olamaz."** Adım 3'te kaynak rafla aynı rafı okuttunuz. Doğru rafı okutun.
- **"'…' raf kodu birden çok depoda var (…). Rafın barkodunu okutun."** Aynı raf kodu iki depoda var. Kodu yazmak yerine rafın üstündeki barkodu okutun.
- **"Yetersiz stok!"** Kaynak rafta yazdığınız adet kadar kullanılabilir stok yok. Adedi kontrol edin.
- **Ürün bulunamadı.** Barkodu ya da SKU'yu doğru okuttuğunuzdan emin olun; [Mobil ürün sorgu](mobil-urun-sorgu.md) ekranında ürünü arayabilirsiniz.

## Bilinen sorunlar

- Kaynak ve hedef depo aynı olabilir; ekran bunu engellemez. Yalnızca aynı rafa taşıma engellenir.
- Onayda hareket türü depoların türüne göre seçilir. Bekleyen transfer taslağı (ikmal ekranından) bu ekranda görünmez.
