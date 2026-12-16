# Kasa (POS terminali)

**Menü:** Kasa (POS Terminali) · **Adres:** `/pos` · **Menüyü açan yetki:** `RETAIL_POS_ACCESS`

Kasa ekranı satışın yapıldığı yerdir. Kasiyer ürünü barkodla ya da arayarak sepete ekler, gerekirse müşteri seçer, yetkisi varsa indirim girer, ödemeyi alır ve satışı tamamlar. Satış bekletilebilir, bekleyen satış geri alınabilir, satış iadesi alınabilir. Kasa oturumu açık değilse satış tamamlanamaz.

![Kasa ekranı, oturum açık ve üç örnek ürün sepette](gorseller/kasa.png)

*Görüntü seed verisiyle çekildi: kasa oturumu açık (açılış nakdi 500 ₺), sepette üç örnek ürün, satış tamamlanmamış. Sepet, ödeme ve iade adımları aşağıda yazılı.*

## Hangi yetki neyi açar

Yetkiler Rol yetkileri ekranından verilir. Rollerin tam listesi [roller.md](../roller.md) dosyasındadır.

| Yetki | Kasada ne açar |
| --- | --- |
| `RETAIL_POS_ACCESS` | Kasa ekranını açar. |
| `RETAIL_REGISTER_OPEN` | Kasa oturumu açar. |
| `RETAIL_REGISTER_CLOSE` | Kasa oturumunu kapatır ve sayım yapar. |
| `RETAIL_SALE_CREATE` | Satışı tamamlar ve bekletir. |
| `RETAIL_DISCOUNT_LINE` | Satır indirimi girer. |
| `RETAIL_DISCOUNT_CART` | Sepet indirimi girer. |
| `RETAIL_PRICE_OVERRIDE` | Satış fiyatını elle değiştirir. |
| `RETAIL_CUSTOMER_VIEW`, `RETAIL_CUSTOMER_CREATE` | F7 ile müşteri arar; yeni müşteri ekler. |
| `GIFT_CARD_REDEEM` | Hediye kartı ve puanla ödeme alır. |
| `RETAIL_CASH_IN`, `RETAIL_CASH_OUT` | Kasa nakit girişi ve çıkışı yapar. |
| `RETAIL_SALE_RETURN` | Satış iadesi alır. |
| `RETAIL_MANAGER_OVERRIDE` | Yönetici onayı verir. |
| `RETAIL_SALE_WITHOUT_DEVICE` | Yazar kasa bağlı kasada «Yazar kasaya göndermeden kaydet» kutusunu gösterir. |

## Kısayollar

Kısayollar ekranın altındaki çubukta da yazılıdır.

| Tuş | İşi |
| --- | --- |
| F2 | Hızlı ürün arama penceresini açar. |
| F4 | Seçili satırın miktarını sorar. |
| F6 | Sepet indirimini tutar olarak sorar. |
| F7 | Müşteri seçme penceresini açar. |
| F8 | Sepeti bekletir. |
| F9 | Bekleyen satışlar listesini açar. |
| F10, F12 | Ödeme penceresini açar. |
| Esc | Ürün arama, müşteri, bekleyen satışlar, ödeme ve kasa giriş/çıkış pencerelerini kapatır. Satış İadesi, Kasa Aç ve Kasa Kapat pencerelerini kapatmaz ([bilinen sorunlar](#bilinen-sorunlar)). Pencere açık değilse ve sepette ürün varsa, sepeti temizlemek isteyip istemediğinizi sorar. |

F10 ve F12 aynı işi yapar. Kasa oturumu kapalıyken ödeme penceresi açılmaz; ekranda «Satış yapabilmek için önce kasayı açmalısınız» uyarısı çıkar.

## Kasa oturumunu aç

1. Sağ üstte **Kasa Aç** düğmesine basın. Oturum kapalıyken düğme bu adla görünür.
2. Açılan pencerede **Açılış Nakit Parası (₺)** kutusuna kasadaki açılış parasını yazın, ya da 0, 250, 500, 1000 ve 2000 ₺ düğmelerinden birini seçin. İsteğe bağlı bir not da yazabilirsiniz.
3. **Kasa Oturumunu Başlat**'a basın. Oturum açılınca üst çubukta **OTURUM AÇIK** görünür ve satış başlar.

Tutar `500` ya da `152,50` biçiminde yazılır. `1.000` gibi binlik ayırıcılı yazı kaydedilmez; bin lira `1000` diye yazılır ([ekran kuralları](../kurallar.md#ekranda-tutar-girişi)).

## Ürün ekle

1. Barkodu okutun. Barkod kutusu okuyucuyu bekler; okutulan kod Enter ile sepete girer. Kodu elle de yazıp Enter'a basabilirsiniz.
2. Barkodu bilmiyorsanız **Ürün Ara (F2)** düğmesine ya da F2 tuşuna basın. **HIZLI ÜRÜN ARAMA** penceresine ürün adını, SKU'yu ya da bedeni yazın.
3. Barkod ya da F2 ile eklenen ürün stoğa bakılmadan sepete girer. Stok yetmiyorsa uyarı satış tamamlanırken çıkar: **Onayla ve Satışı Tamamla** «Yetersiz stok! Mevcut kullanılabilir: …» mesajıyla satışı reddeder. Ürünü sepetten çıkarın ya da adedini düşürün.

## Miktar ve indirim

- **Miktar:** Sepette değiştirmek istediğiniz satıra tıklayın; satır vurgulanır. Sonra **F4** yeni miktarı sorar. Satır seçili değilse F4 bir şey yapmaz.
- **Sepet indirimi:** **F6**'ya basın, indirim tutarını ₺ olarak yazın. Tutar **Toplam İndirim** satırında görünür.
- **Satır indirimi:** Satırın **İNDİRİM** kutusuna tutarı yazın. Kutu okunamayan bir tutar taşıyorsa kırmızı çerçevelenir ve satış tamamlanmaz.
- İndirim yetki ister: satır indirimi için `RETAIL_DISCOUNT_LINE`, sepet indirimi için `RETAIL_DISCOUNT_CART`. Yetkisi olmayan kullanıcı indirimi ekranda girebilir, ama satış **Onayla ve Satışı Tamamla** ile tamamlanırken reddedilir: «Satır indirimi uygulama yetkiniz bulunmamaktadır.» ya da «Sepet indirimi uygulama yetkiniz bulunmamaktadır.» uyarısı çıkar. Bu durumda indirimi kaldırın (F6'ya 0 yazın; satırın **İNDİRİM** kutusunu boşaltın) ya da satışı müdürün kendi girişiyle tamamlamasını isteyin.
- Yönetici onayı yalnız kasiyerin yüzde 10'luk indirim sınırını aşan indirimi açar; yetkisi olmayan bir indirimi açmaz ([yönetici onayı](../kurallar.md#yönetici-onayı)).

## Müşteri seç (F7)

1. F7'ye ya da **Müşteri Seç (F7)** düğmesine basın.
2. **MÜŞTERİ SEÇ** penceresinde ad, telefon ya da müşteri kodunu yazıp Enter'a basın ve listeden seçin.
3. Müşteri kayıtlı değilse **YENİ MÜŞTERİ** ile ekleyip **Kaydet ve Seç**'e basın. Bu için `RETAIL_CUSTOMER_CREATE` gerekir.

Müşteri seçilince, müşterinin grubuna bağlı fiyat listesi uygulanır ve sepet yeniden fiyatlanır ([fiyat listeleri](fiyat-listeleri.md)). Müşteri kaldırılınca da sepet yeniden fiyatlanır.

## Satışı beklet (F8) ve bekleyenler (F9)

- **F8** sepeti bekletir. Satış **Bekletiliyor** olarak kaydedilir, sepet temizlenir ve satış [Satış Geçmişi](satis-gecmisi.md)'nde görünür.
- **F9** bekleyen satışların listesini açar. Her satırın sağındaki düğme o satışı sepete geri yükler.
- Bekletilen satış müşteriyi saklamaz. Geri yüklenince fiyatlar o an seçili müşteriye göre yeniden hesaplanır ([kurallar](../kurallar.md#kasa-müşteri-ve-gün-sonu)).

## Ödeme al (F12)

1. Ödeme yöntemini seçin: **Nakit**, **Kredi Kartı**, **Havale / EFT** ya da **Karma Ödeme**.
2. F12 ya da **SATIŞI TAMAMLA (F12)** ile **ÖDEME AL VE SATIŞI TAMAMLA** penceresini açın. Pencerede ödenecek tutar yazılıdır.
3. **Nakit:** **ALINAN NAKİT TUTAR** kutusuna alınan parayı yazın ya da **Tam Tutar**'a basın. Para üstü pencerede gösterilir.
4. **Hediye kartı:** **Hediye kartı kodu (GC-…)** kutusuna kodu yazıp **Kartı Sorgula**'ya basın. Kart aktif değilse satış tamamlanmaz. Kartın bakiyesi kadar tutar düşülür. Müşteri seçiliyse müşterinin puanı da kullanılabilir.
5. **Kredi kartı:** Tahsilatı harici POS cihazından yapın, sonra onaylayın.
6. **Karma ödeme:** Nakit ve kart tutarlarını ayrı kutulara yazın. Pencere, ödenecek tutardan kalanı gösterir.
7. **Onayla ve Satışı Tamamla**'ya basın. Stok aynı işlemde düşer. **SATIŞ TAMAMLANDI** penceresi satış numarasını ve fişi gösterir. **Satış Bilgi Fişi Yazdır (80mm)** ile fiş basılır; **Kapat & Yeni Satış** ile yeni satışa geçilir.

Esc ödeme penceresini kapatır. Satış tamamlanmaz, sepet kalır.

Yazar kasa bağlı kasada ödeme ve fiş akışı başkadır ([yazar kasa](yazar-kasa.md)).

## Satış iadesi

1. Alt çubukta **Satış İadesi**'ne basın.
2. **SATIŞ İADE MODÜLÜ** penceresinde satış numarasını yazın (örn. `SAL-…`) ve **Satış Bul**'a basın.
3. İade edilecek her satır için **İade Adedi** kutusuna adedi yazın.
4. Ürün hasarlıysa satırdaki **Hasarlı (Karantinaya)** kutusunu işaretleyin. Hasarlı ürün, satışın deposundaki karantina rafına girer ve satılabilir stoğa yazılmaz. O depoda karantina rafı yoksa iade alınmaz: işlem depo adını anan bir hatayla durur ve stok yazılmaz. Ürün sağlamsa «Hasarlı» işaretini kaldırıp iadeyi tamamlayın.

   Depoda karantina rafı yoksa, `SETTINGS_MANAGE` yetkisi olan bir kullanıcı (yönetici) önce rafı ekler:

   1. **Ayarlar** > **Şube, Depo ve Kasa** sekmesinde **Raflar** bölümüne gidin.
   2. **Yeni raf** formunda **Depo** olarak satışın deposunu seçin; **Bölge**, **Koridor**, **Raf** ve **Kat** alanlarını doldurun (örn. `K`, `01`, `01`, `01`).
   3. **Raf türü** olarak **Karantina (satılamaz)** seçin ve **Raf Ekle**'ye basın. Raf listede «Karantina (satılamaz)» işaretiyle görünür.
   4. İade penceresine dönüp iadeyi yeniden deneyin.

   Örnek veriyle ya da `/setup` ile kurulan mağazanın deposunda karantina rafı yoktur. Ayrıntı: [karantina rafı eklemek](ayarlar.md#karantina-rafı-eklemek) ve [karantina rafı kuralı](../kurallar.md#karantina-rafı).
5. Pencerenin ortasındaki iade dökümünü kontrol edin. Alıcı VKN'li bir işletmeyse çıkan **Alıcının iade faturası numarası** kutusuna fatura numarasını yazın.
6. **İadeyi Tamamla ve Stok Artır**'a basın. İade kaydedilir ve iade edilen adetler stoğa eklenir.

İade tutarı, satışın ödendiği yollara göre dağıtılır: nakit kasadan, kart ve havale karta ya da hesaba, hediye kartı kartına, puan müşterinin hesabına geri döner ([kurallar](../kurallar.md#kasa-müşteri-ve-gün-sonu)). Yazar kasalı kasada iade fişi yoktur; gider pusulası ya da alıcının iade faturası kullanılır ([yazar kasa kuralları](../kurallar.md#yazar-kasa-ökc)).

Bu pencere Esc ile kapanmaz; sağ üstteki × düğmesini kullanın ([bilinen sorunlar](#bilinen-sorunlar)).

## Kasa nakit girişi ve çıkışı

Oturum açıkken üst çubukta **Kasa Giriş / Çıkış** görünür.

1. **Nakit Girişi** ya da **Nakit Çıkışı**'nı seçin.
2. **Tutar (₺)** ve **Açıklama / Sebep** alanlarını doldurun.
3. **Hareketi Kaydet**'e basın.

Pencerede bu oturumdaki hareketler listelenir. Hareket, gün sonu raporunda **Nakit girişleri** ve **Nakit çıkışları** satırlarına girer. Esc pencereyi kapatır. Yetki `RETAIL_CASH_IN` ve `RETAIL_CASH_OUT`tur; yeni kurulumda yönetici ve mağaza müdüründe açıktır ([kurallar](../kurallar.md#kasa-müşteri-ve-gün-sonu)).

## Kasa oturumunu kapat

1. Üst çubukta **Kasa Kapat**'a basın.
2. **KASA OTURUMUNU KAPAT VE MUTABAKAT YAP** penceresi açılır: açılış nakdi, beklenen nakit, sayılan nakit ve canlı kasa farkı görünür.
3. Çekmecedeki parayı sayın ve **Sayın Kasa Nakit Tutarı (₺)** kutusuna yazın. **Tam Tutar**, +500 ₺ ve +1000 ₺ düğmeleri kutuyu doldurur ya da artırır.
4. Canlı kasa farkı, Ayarlar'daki **Kasa farkında yönetici onayı eşiği (₺)** tutarını aşarsa yönetici e-postası ve şifresi istenir; ayar girilmemişse eşik 250 ₺'dir. Onay penceresinde **Onay Açıklaması / Sebep (Zorunlu)** alanı doldurulmadan işlem tamamlanmaz.
5. **Oturumu Kapat ve Mutabakat Yap**'a basın. Oturum kapanınca [Gün Sonu Raporu](gun-sonu-raporu.md)'nda görünür.

Sayım kutusunda okunamayan bir tutar varsa kasa kapanmaz ([ekran kuralları](../kurallar.md#ekranda-tutar-girişi)).

Yazar kasada fiş bekleyen bir satış varsa kasa kapanmaz; uygulama «Yazar kasada fiş bekleyen satış varken kasa kapatılamaz. Önce satışı sonuçlandırın.» uyarısını verir. Satışı [Yazar kasa](yazar-kasa.md) sayfasındaki **Bekleyen işlemler** bölümünden sonuçlandırın, sonra kapanış adımlarına dönün.

## Sık hatalar

- **«Satış yapabilmek için önce kasayı açmalısınız».** Kasa oturumu açılmadan satış yapılamaz. Önce **Kasa Aç**'a basın.
- **«Yetersiz stok».** Ürün sepete girmiş olabilir, ama satış onaylanırken reddedilir. Ürünün kasa deposunda yeterli adedi yok. Adedi düşürün ya da stok girişini yapın.
- **Esc sepeti temizlemek istiyor.** Kasa Aç ya da Kasa Kapat penceresi açıkken sepette ürün varsa Esc bu soruyu sorar. Sepeti korumak için **İptal**'e basın.
- **Kutu kırmızı çerçeveli.** Tutar binlik ayırıcılı ya da okunamaz yazılmıştır. `1000` yazın, `1.000` yazmayın.
- **Müşteri seçilmemiş ama puan kullanmak istiyorsunuz.** Puan yalnız müşteri seçiliyken kullanılır.
- **F4 ya da F6 çalışmıyor.** F4 için satır seçili olmalıdır. Her ikisi de sepet doluyken çalışır.
- **Havale ile satış.** Yazar kasalı kasada havale yalnız faturalı satışta kullanılır ([kurallar](../kurallar.md#yazar-kasa-ökc)).
- **Kasa kapatırken fark çıkıyor.** Sayımı tekrar edin. Fark eşiği aşıyorsa yönetici onayı gerekir.

## Bilinen sorunlar

Bu bölüm kılavuz yazılırken kodda doğrulanan ve henüz düzeltilmemiş sorunları listeler. Düzeltilince ilgili madde kaldırılır.

- **Esc, «Satış İadesi», «Kasa Oturumunu Aç» ve «Kasa Oturumunu Kapat» pencerelerini kapatmaz.** Bu pencereleri × düğmesiyle kapatın. Bu pencereler açıkken sepette ürün varsa Esc, sepeti temizleyip temizlemeyeceğinizi sorar; bu soruda **İptal**'e basın.
- **Satış fişinde kasa ve kasiyer adı yanlış görünebilir.** Fiş, kasa kodu yerine `KASA-TEST-01 / Test Kasiyer` yazabilir. Fişin doğru kasa ve kasiyer adını taşıdığını kontrol edin.

## İlgili kararlar

- Satış ekranı ve yetkiler: [ekran kuralları](../kurallar.md) ve [karar kaydı](../KARARLAR.md)
- 15 Aralık 2026, yazar kasaya göndermeden kaydetme ve yetkisi: [karar kaydı](../KARARLAR.md)
- 14 Aralık 2026, hediye kartı ve puanla ödemenin yazar kasaya gönderilmesi: [karar kaydı](../KARARLAR.md)
