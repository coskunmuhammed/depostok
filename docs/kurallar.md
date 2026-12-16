# Ekran kuralları

Bu belge depostok ekranlarının davranış kurallarını tutar: ne zaman kayıt yazılır, hangi tutar kabul edilir, hangi yetki neyi açar. Kurulum ve işletim ayrıntıları [isletim.md](isletim.md), geliştirici ayrıntıları [gelistirici.md](gelistirici.md) ve rol yetkileri [roller.md](roller.md) dosyalarındadır.

Bu metinde tutar girişi, yönetici onayı, kasa, müşteri ve gün sonu ile yazar kasa kuralları durur; kasa ve yazar kasa sayfaları bu kuralları kopyalamaz, ilgili başlığa bağlantı verir. Fatura, içe aktarma, CSV, stok uyarıları ve el terminali kuralları kılavuz sayfalarındadır; her bölüm ayrıntının bulunduğu sayfayı gösterir. Kararların tarihleri ve gerekçeleri [KARARLAR.md](KARARLAR.md) dosyasındadır.

## Fatura eşleştirme

Fatura eşleştirme kuralları [Faturalar](kilavuz/faturalar.md) sayfasına taşındı.

## Ekranda tutar girişi

Ürün alış/satış fiyatı, satın alma siparişinin ve ikmal önerisinden açılan siparişin birim maliyeti, siparişin satır iskontosu, faturanın birim fiyatı ve satır iskontosu, tedarikçi iadesinin ve mobil mal kabulün birim maliyeti, kasadaki satır ve sepet indirimi, alınan nakit, karma ödemenin nakit ve kart kısmı, hediye kartından çekilecek tutar ve kullanılacak puan, kasa nakit giriş/çıkış tutarı, kasa oturumu açılırken yazılan açılış nakdi, gün sonu kapanışında sayılan kasa nakdi, verilen hediye kartının tutarı, fiyat listesi fiyatı, toplu fiyat güncellemenin değeri, **Yazar Kasa** ekranında elle girilen Z çıktısının satış toplamı, nakit ve kart tutarı ve **Ayarlar** ekranındaki kasa farkı eşiği kutuları tutarı yazıldığı gibi okur (`parseMoneyInput`, `src/lib/utils/currency-parser.ts`). Bu kutular sayı kutusu değil metin kutusudur: İngilizce ayarlı bir tarayıcıdaki sayı kutusu virgülü binlik ayırıcı sayar ve `152,50` yazılınca 15250 kaydeder.

- Kuruş virgülle ya da noktayla, en çok iki haneyle yazılır: `152,50`, `152.50` ve `152` kabul edilir.
- Binlik ayırıcılı ya da başka biçimdeki tutar (`1.234,50`, `1,234.50`, `1.000`, `1,000`) kaydedilmez; ekran örnekli bir uyarı gösterir. Bin lira `1000` diye yazılır. Satır indiriminde kutu kırmızı çerçevelenir; kutu düzelene kadar ödeme penceresi açılmaz, satış tamamlanmaz ve beklemeye alınmaz. Kasadaki ödeme kutularında (karma ödemenin kısımları, hediye kartından çekilecek tutar, puan) kutu kırmızı çerçevelenir ve satış tamamlanmaz; açılış nakdinde kutu kırmızı çerçevelenir ve kasa oturumu açılmaz; gün sonu sayımında kutu kırmızı çerçevelenir ve kasa kapanmaz, +500 ve +1000 düğmeleri de yazılanı değiştirmez; toplu fiyat güncellemesi önizlenmez.
- Siparişin birim maliyeti ve faturanın birim fiyatı virgülden sonra dört haneye kadar kuruş altı fiyat da alır (`2,125`); satırın KDV'si ve toplamı yazılan fiyattan hesaplanır. Noktadan sonra yine en çok iki hane yazılır. Bu iki kutuda `1,000` bin değil 1 ₺ okunur; bin lira burada da `1000` diye yazılır.
- Boş satır indirimi, satır iskontosu, karma ödeme kısmı, hediye kartından çekilecek tutar, puan, açılış nakdi ve gün sonu sayım kutusu 0 sayılır; boş fiyat, maliyet, Z tutarı ya da kasa farkı eşiği kutusu kaydedilmez.
- Karar (15 Aralık 2026): gün sonu sayım kutusu da bu kurala bağlandı. Gerekçe: kutu `1.000` sayımını 1 ₺ okuyordu ve fark yönetici onayıyla kapanınca kasa 999 ₺ eksik kaydediliyordu. Ayrıntı: [karar kaydı](KARARLAR.md).


## Dosyadan içe aktarma

Ayrıntısı [İçe Aktarma](kilavuz/ice-aktarma.md) sayfasındadır.

## Tablolardan CSV dışa aktarma

Ayrıntısı [İçe Aktarma](kilavuz/ice-aktarma.md#dosya-biçimleri-ve-kurallar) sayfasındadır.

## Akıllı stok uyarıları

Ayrıntısı [Stok](kilavuz/stok.md) sayfasındadır.

## Karantina rafı

Karantina rafı hasarlı ürünü satılabilir stoktan ayrı tutar. **Ayarlar** > **Şube, Depo ve Kasa** > **Raflar** bölümündeki **Yeni raf** formunda **Raf türü** olarak **Karantina (satılamaz)** seçilerek eklenir. Form **Normal raf (satılabilir)** ile açılır ve her kayıttan sonra ona döner. Rafın türü sonradan değiştirilemez.

- Karantina rafındaki stok satılabilir stokta sayılmaz ve kasa bu raftan satmaz. Stok, Genel Bakış'taki **Karantina Stok** kartında ve Stok Kontrol Merkezi'nde **Karantinada** durumunda görünür. Raflar listesi rafın yanına «Karantina (satılamaz)» yazar.
- Kasada **Hasarlı (Karantinaya)** işaretli iade ürünü satışın deposundaki karantina rafına girer. Depoda karantina rafı yoksa hasarlı ürünlü iade alınmaz; iade kuralı [Kasa, müşteri ve gün sonu](#kasa-müşteri-ve-gün-sonu) bölümündedir.
- Mal kabul sihirbazının **Raf & Karantina** adımında **Hasarlı Ürün Karantina Lokasyonu** yalnız deponun karantina raflarını listeler; depoda tek karantina rafı varsa o seçili gelir. **Sağlam Ürün Yerleştirilecek Raf** karantina raflarını listelemez. Depoda karantina rafı yoksa hasarlı adetli kabul sihirbazdan kesinleşmez ve ekran rafın nereden ekleneceğini yazar.
- Karantina rafı seçilmeden kesinleşen mal kabulde (**Mobil Mal Kabul** ve listedeki **Kesinleştir** düğmesi) hasarlı adetler deponun karantina rafına girer. Depoda karantina rafı yoksa hasarlı adetler kabulün rafına yazılır. Kabul satırında raf yoksa sağlam adetler deponun ilk normal rafına girer; karantina rafına girmez.
- Kasanın satış rafı karantina rafı olamaz: **Yeni kasa** formu karantina raflarını listelemez ve sunucu böyle bir kasayı reddeder.

## Mobil mal kabul

Ayrıntısı [Mobil mal kabul](kilavuz/mobil-mal-kabul.md) sayfasındadır.

## Mobil el terminali

Ayrıntısı [Mobil Terminal](kilavuz/mobil-terminal.md) sayfasındadır.

## Yönetici onayı

Yönetici, `ADMIN` rolündeki ya da `RETAIL_MANAGER_OVERRIDE` yetkisi olan kullanıcıdır.

- Gün sonu kapanışında kasa farkı **Ayarlar** > **Kasa ve Satış** ekranındaki **Kasa farkında yönetici onayı eşiği**ni aşarsa yöneticinin kendi e-postası, şifresi ve onay sebebi istenir. Eşik yazılmamışsa 250 ₺'dir. Kapatma penceresi uyarıda bu eşiği gösterir ve sunucunun kapanışta uyguladığı eşikle aynı değeri kullanır; pencere her açılışta eşiği yeniden okur.
- Kasiyerin indirim sınırını (%10) aşan satışta kasa ekranı yönetici PIN'i ve onay sebebi ister. Onay `POST /api/v1/pos/manager-override` ile alınır, 15 dakika geçerlidir, bir kez ve onaylanan yüzdeye kadar kullanılır.
- PIN ile onayda PIN, kullanıcının `pinHash` alanında bcrypt özeti olarak saklanır. PIN, **Kullanıcılar** ekranından yalnızca yöneticilere atanır (4-8 rakam) ve iki kullanıcı aynı PIN'i alamaz.

## Kasa, müşteri ve gün sonu

- Kasa ekranında: nakit giriş-çıkışı, müşteri seçimi (F7), satır indirimi, hediye kartı ve sadakat puanı ile ödeme.
- Nakit giriş-çıkışı yeni kurulumda `ADMIN` ve `MANAGER` rollerinde açıktır; diğer rollere "Rol yetkileri" sayfasından verilir. Daha önce `/setup` ile kurulmuş mağazada müdür için de bu sayfadan açılır.
  - Karar (14 Aralık 2026): çekmece parası müdürde kalır ve müdür için ek ayar gerekmez; kasiyer bu hareketi kendisi kaydedemez.
- Sadakat puanı: para ile ödenen her 100 ₺ için 1 puan kazanılır, 1 puan 1 ₺ olarak harcanır (`src/lib/loyalty-policy.ts`). İade, o satışta kazanılan puanı oranında geri alır.
- İade, ürün için ödenen tutarı geri verir: satır indirimi ve sepet indiriminin o satıra düşen payı düşülür. Sepet indirimi satırlara tutarları oranında, kuruşu kuruşuna paylaştırılır; aynı satırın parça parça iadelerinin toplamı o satır için ödeneni geçmez. Yazar kasalı kasada gider pusulası ve kart iadesi de bu tutardan yazılır.
- İade tutarı, satışın ödendiği yollara ödedikleri oranda bölünür: nakit payı kasadan ödenir, kart ve havale payı karta ya da hesaba iade edilir, hediye kartından harcanan pay o karta, puanla ödenen pay müşterinin puan hesabına geri yüklenir. Kart ve puan hareketi iadeye bağlı yazılır. Parça parça alınan iadelerde paylar kuruşu kuruşuna toplanır; hiçbir ödeme yoluna ödediğinden fazlası dönmez. İade penceresi, iade tamamlanmadan önce bu dökümü ve müşterinin hesabından düşülecek kazanılmış puanı gösterir.
  - Tamamı kullanılmış hediye kartı yeniden aktif olur. İptal edilmiş ya da süresi dolmuş karta da bakiye yüklenir ama kart kullanılamaz; pencere bunu uyarır.
  - Hediye kartı ve puan satışla aynı işlemde düşülmeden önce alınmış satışlarda geri yüklenecek kart ya da puan hareketi yoktur; pencere bunu yazar.
- İade edilen ürün satışın deposuna girer: sağlam ürün kasanın satış rafına, **Hasarlı (Karantinaya)** işaretli ürün o depodaki karantina lokasyonuna. Depoda karantina lokasyonu yoksa hasarlı ürünlü iade alınmaz: iade penceresi geri ödeme dökümü yerine depo adını anan bir hata gösterir, iade tamamlanmaz ve hiçbir stok yazılmaz. Hasarlı ürün satılabilir rafa düşmez; ürün sağlamsa işaret kaldırılıp iade öyle alınır. Karantina lokasyonu **Ayarlar**'daki **Raflar** bölümünden, **Raf türü** **Karantina (satılamaz)** seçilerek eklenir; bkz. [Karantina rafı](#karantina-rafı). Örnek veriyle ya da `/setup` ile kurulan mağazanın deposunda karantina rafı yoktur; hasarlı ürünlü iadeden önce bu raf eklenir.
- İade edilen satışın nakit ödenmiş payı, iadenin alındığı kasanın açık oturumundan "iade ödemesi" hareketi olarak düşülür; o kasada açık oturum yoksa satışın yapıldığı kasanın açık oturumundan düşülür.
- Gün sonu raporu (`/pos/z-report`) oturum özetidir ve yazdırılabilir; mali Z raporu değildir.
- Kasada müşteri seçilince, müşterinin grubuna bağlı etkin fiyat listesindeki fiyat satışa uygulanır; sepet satırında listenin adı görünür. Müşteri kaldırılınca ya da değişince sepet yeniden fiyatlanır; bekletilen satış müşteriyi saklamaz, geri yüklenince o an seçili müşteriye göre fiyatlanır.
  - Liste fiyatı o müşterinin standart fiyatıdır: indirim sayılmaz, fiyat değiştirme yetkisi ya da yönetici onayı istemez. Satış satırında ürünün kendi fiyatı da saklanır ve fiş önizlemesinde normal fiyat olarak görünür.
  - Pasif, tarihi dışında ya da TL dışında tutulan liste ve tarihi dışındaki liste kalemi uygulanmaz. Bir şubeye bağlı grup listesi yalnızca o şubenin kasalarında uygulanır; kasa değişince sepet yeniden fiyatlanır. Bir ürünü grubun birden çok listesi fiyatlıyorsa önceliği yüksek olan, öncelik eşitse en yeni liste geçerlidir.
  - «Tüm müşteriler» (gruba bağlı olmayan) listeler kasada henüz uygulanmaz. Toplu fiyat güncelleme ürünlerin kendi satış fiyatını değiştirir.
- Stok hareketi geri alma, stok ekranındaki hareket geçmişindedir ve `STOCK_REVERSE` yetkisi ister. Satış, satış iadesi, mal kabul, tedarikçi iadesi ve sayım düzeltmesi hareketleri buradan geri alınmaz; bunlar kendi belgesinden düzeltilir. Bir hareket yalnızca bir kez geri alınır; geri alma hareketinin kendisi de geri alınmaz. Sunucu bu kuralları ekrandan bağımsız uygular; aynı anda gönderilen iki istekten yalnızca biri ters kayıt yazar.

## Yazar kasa (ÖKC)

> Karar (13 Aralık 2026): cihaz olarak Hugin S1, PC Link (Gateway) bağlantısıyla seçildi; API belgeleri açık ve 20 günlük deneme sunuluyor. Mağaza pilotu bu bağlantıyla birlikte başlar; araştırmaya göre satış yazılımının cihaza bağlı olması zorunlu (VUK 483). Ayrıntı: [karar kaydı](KARARLAR.md).
>
> Karar (14 Aralık 2026): aynı günkü kısmi kart iadesi Z raporundan sonra bankaya gönderilir, çünkü cihaz gün kapanmadan istenen kısmi iadeyi ödemenin tamamının iptaline çeviriyor. Her mali sicil numarası ayrı cihaz kaydıdır, çünkü yeni cihazın fiş ve Z sayaçları baştan başlar.
>
> Karar (14 Aralık 2026): bu bağlantı gerçek cihazda denenmeden kabul edildi, çünkü Hugin test cihazı ve test anahtarı henüz yok; akışlar taklit cihazla denendi. Cihaz gelince 20 deneme satışı, aynı gün kısmi kart iadesi, faturalı tahsilat ve Z raporu denenir; o zamana kadar mağazada yazar kasa bağlamayın.
>
> Karar (14 Aralık 2026): Hediye kartı ve puanla ödeme yazar kasada gizlenmez, cihaza nakit dışı ödeme olarak gönderilir; her ödeme her kasada çalışsın diye. Puanın fişte ödeme mi indirim mi sayılacağı için mali müşavir onayı ve gerçek cihaz denemesi bekliyor.

Yazar kasa bağlı kasada:

- Satış, yazar kasa fişi basana kadar **Fiş Bekliyor** durumundadır ve uygulama ayrıca bilgi fişi basmaz (**Yazar kasaya göndermeden kaydet** kutusuyla kaydedilen satış hariç, aşağıya bakın).
- Nakit, tek kart, hediye kartı ve sadakat puanı ödemesi alınır; hediye kartı ve puan yazar kasaya nakit dışı ödeme (`GIFT_CARD`, `LOYALTY_POINTS`) olarak gider, fişi kesilmeden vazgeçilen satışta bakiyeleri geri yüklenir. Havale yalnız e-Arşiv faturalı satışta kullanılır. KDV oranları tam sayı olmalıdır.
- Cevap gelmeyen bir istek yeniden gönderilmez. Kasiyer önce cihazı sorgular, gerekirse basılı fişin numarasını girer. "Fiş basılmadı" onayını yalnız yönetici verir.
- Yazar kasada iade fişi yoktur: iade için gider pusulası basılır (VKN'li işletme alıcıda bunun yerine alıcının iade faturası numarası girilir), kart parası cihazdan geri gönderilir.
- Aynı gün kartın tamamı iade ediliyorsa banka iptali yapılır. Kısmi kart iadesi bekler ve o günün ya da sonraki bir günün Z raporu uygulamaya kaydedilince gönderilir.
- Gün sonunda Z raporu cihazdan alınır (ya da çıktıdaki toplamlar elle girilir) ve kayıtlı fişlerle karşılaştırılır. Elle girişte Z no yalnız rakamla yazılır (`1000`); `1.000` ya da `1,000` kaydedilmez, ekran örnekli bir uyarı gösterir.

### Yazar kasaya göndermeden kaydetme

> Karar (15 Aralık 2026): bazı satışlar yazar kasayla ve faturayla yapılmıyor; yine de satış sayılıp stoktan düşmeli. Yazar kasa bağlı kasada bu, ödeme penceresinde satış başına işaretlenen **Yazar kasaya göndermeden kaydet** kutusuyla yapılır. Yetkisi olan kendisi yapar (yönetici PIN'i istenmez). Gerekçe: kasiyer ekran değiştirmez, rutin satış beklemez. Ayrıntı: [karar kaydı](KARARLAR.md).

Kutu yalnız yazar kasa bağlı kasada ve **Yazar kasaya göndermeden satış** yetkisi (`RETAIL_SALE_WITHOUT_DEVICE`) olana görünür. Yetki yeni kurulan mağazada yönetici ve mağaza müdüründe açık başlar; `/setup` ile kurulan mağazada ve diğer rollerde **Rol yetkileri** ekranından verilir.

- Kutu işaretliyken satış hemen **Tamamlandı** olur; stok aynı işlemde satış (`SATIS`) hareketiyle düşer. Yazar kasaya hiçbir iş gitmez, **Fiş Bekliyor** olmaz. Kutu boşsa satış eskisi gibi cihaza gider.
- İsteğe bağlı **Belge no**: fiş ya da fatura başka yerde (portal, muhasebe programı, kâğıt) kesildiyse numarası satış kaydına yazılır.
- e-Arşiv ile birlikte seçilemez; sunucu da reddeder. Fatura bu yoldan kesilmez.
- Kasada yazar kasada bekleyen (Fiş Bekliyor) bir satış varken kutulu satış da kaydedilmez; önce bekleyen satış sonuçlandırılır.
- Yetkisiz istek 403 alır; satış ve stok hareketi yazılmaz. Yazar kasası olmayan kasada kutu yoktur ve o kasa hiç değişmez.
- Satış **Satışlar** ekranında «Yazar kasasız» etiketiyle görünür ve süzülebilir; Mağaza Kasa Paneli'nde (`/pos/dashboard`) satış adedi kartında «Yazar kasaya gitmeyen» satırında ayrı sayı ve tutarla yazılır. Gizlenmez.
- Gün sonu raporunda satış toplamına ve beklenen nakde girer (nakit aynı çekmeceye girer); ayrıca «Yazar kasaya gitmeyen satış» satırında sayı ve tutarı yazılır. Z karşılaştırması yalnız cihaz fişlerini topladığı için değişmez.
- Puan kazanımı ve ödeme türleri yazar kasası olmayan kasadaki gibidir. İadesinde yazar kasaya kart iadesi ya da iş gitmez; yazar kasası olmayan kasadaki gibi gider pusulası da basılmaz. Satıştan sonra bilgi fişi, yazar kasası olmayan kasadaki gibi yazdırılabilir.
- Her satış `RETAIL_SALE_COMPLETE_WITHOUT_DEVICE` olarak denetim kaydına yazılır: kim, hangi kasa, tutar, belge no.

Yazar kasasız ikinci kasa da kurulabilir (kod gerekmez): **Ayarlar → Kasa Ekle** ile yeni kasa açılır ve **Yazar Kasa** ekranında ona sicil numarası girilmez. O kasanın satışları o kasanın oturumunda sayılır. Kutu yerine bunu seçmek kasiyerin kasa değiştirmesini ve iki oturumu ayrı saymayı gerektirir.

Yasal not (hukuki yorum değildir): 2026'da fatura sınırı 12.000 TL'dir ve sınırın altındaki satışa yazar kasa fişi yeter. Hiç belge vermemenin cezası ilk tespitte en az 17.000 TL'dir (VUK 353; tutar ikincil bir kaynaktan alındı). Yazar kasa kullanan mağazada satış programının cihaza bağlı olması gerekir (VUK 483); programda kaydedilip cihaza gitmeyen satışın cezası her tespitte 17.000–35.000 TL'dir (VUK mükerrer 355; 13 Aralık 2026 tarihli ÖKC araştırması). Bu kutu 13 Aralık «Pilot, ÖKC bağlantısıyla birlikte başlar» kararını değiştirmez, yalnız onun uyardığı düzeni bir istisna olarak açar. Hangi satışın nasıl belgelenmesi gerektiği mali müşavirle netleşene kadar kutuyu yalnız belgesi başka yerde kesilen ya da fişe gerek olmayan satışlarda kullanın. Soru [Bekleyen kararlar](KARARLAR.md) listesindedir.

### e-Arşiv faturası

> Karar (13 Aralık 2026): faturayı özel entegratör API'siyle depostok keser, yazar kasa yalnız tahsilatı alır. Entegratör şimdilik Nilvera'dır; ayrı test ortamı olduğu için gerçek fatura kesmeden denenebilir. Koşul: sonradan Mysoft'a geçilebilmeli; bunun için bağlayıcı katmanı yeterlidir; geçişin ayrıntısı [geliştirici belgesindedir](gelistirici.md).
>
> Karar (14 Aralık 2026): e-Fatura'ya kayıtlı alıcıya kasada e-Arşiv kesilmez (ona e-Arşiv düzenlenmemiş sayılır). VKN'li alıcının iadesinde gider pusulası yerine alıcının iade faturası kaydedilir (mali müşavir onayı bekliyor). Deneme şimdilik taklit Nilvera ile kalır. Ayrıntı: [karar kaydı](KARARLAR.md).

Yazar kasalı kasada ödeme ekranında **Fatura istiyor** seçilir. Önce fatura Nilvera'da kesilir, sonra tahsilat yazar kasadan geçirilir; entegratöre ulaşılamazsa satış bekler ve tahsilat yapılmaz. Havale ile satış yalnız faturalı yapılır ve yazar kasadan geçmez. Fişi kesilmeden vazgeçilen satışın faturası iptal edilir. Şirket kaydında vergi numarası bulunmalıdır. Satıştan önce alıcı Nilvera'nın mükellef listesinden sorgulanır; e-Fatura'ya kayıtlıysa satış reddedilir ve faturası Nilvera portalından kesilir.
