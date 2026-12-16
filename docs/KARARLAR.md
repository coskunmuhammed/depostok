# Karar kaydı

Bu belge, depostok için proje sahibinin verdiği ürün ve yön kararlarını tarih ve gerekçesiyle tutar. Yeni bir karar verildiğinde, o kararı uygulayan (ya da kaydeden) değişiklik bu belgeyi de günceller. Bir karar değişirse eski satır silinmez; yerine neyin geçtiği yazılır.

Gerekçe sütununda, proje sahibi ayrıca bir neden belirtmediyse seçilen seçeneğin o sırada sunulan gerekçesi yazar.

**Durum** sütunu `development` dalının bu belgenin yazıldığı andaki hâline göredir:

- **Uygulandı**: karar kodda ya da depoda görülebilir.
- **Henüz yok**: karar verildi, `development` dalında karşılığı yok.
- **Sürüyor**: parçaların bir kısmı `development` dalında.
- **Kod işi yok**: karar bir çalışma biçimi ya da araştırma yönüdür.

## Proje ve çalışma biçimi

| Tarih | Karar | Gerekçe | Durum |
| --- | --- | --- | --- |
| 13 Aralık 2026 | depostok tamamlanacak; çalışma planlanarak yürütülecek. | Projeyi tamamlama işi üstlenildi. | Kod işi yok |
| 13 Aralık 2026 | Çalışma doğrudan `coskunmuhammed/depostok` deposunda yürür; yeni özel depo ya da çatal (fork) açılmaz. | Taşıma gerekmiyor. Bedeli: depo herkese açık kalır. | Uygulandı |
| 13 Aralık 2026 | Değişiklikler `development` dalına birleştirilir; doğrudan ana dala birleştirilmez. | Geliştirme için ayrı bir dal istendi. | Uygulandı |
| 13 Aralık 2026 | Kritik güvenlik, yetki ve satır düzeyi güvenlik ile ÖKC bağlantısı işleri ayrıca bağımsız incelemeden geçer. | Bu parçalarda hatanın bedeli yüksek. | Kod işi yok |
| 13 Aralık 2026 | Her karar tarih ve gerekçesiyle proje belgelerine yazılır. | Elde düzgün bir dokümantasyon olsun. | Uygulandı (bu belge) |
| 13 Aralık 2026 | Panel Türkçedir; kullanıcıya görünen durum ve kod adları da Türkçe olmalıdır. Veritabanındaki ve API'deki değerler değişmez. | Türkçe bir panel yapılıyor. | Uygulandı (ekran başlıkları, düğmeler, etiketler, durum ve kod adları Türkçe; marka adları, "Outlet" ve "Transit" depo türleri, SKU ve CSV gibi kısaltmalar olduğu gibi kalır; sunucunun bazı hata mesajlarında İngilizce sözcük ve yetki kodları hâlâ görünür) |

## Depo geçmişi ve güvenlik

| Tarih | Karar | Gerekçe | Durum |
| --- | --- | --- | --- |
| 13 Aralık 2026 | `Cihazlar/` klasörü çalışma ağacından kaldırılır ama git geçmişi yeniden yazılmaz. | Geçmişi temizlemek zorla gönderme (force push) gerektirir; bundan kaçınıldı. Klasör eski kayıtlarda görülmeye devam eder. | Uygulandı |
| 13 Aralık 2026 | Giriş ekranındaki eski hazır şifre ve ipucu, ayrı bir değişiklik yerine kritik güvenlik işiyle birlikte kaldırılır. | İş güvenlik çalışmasının kapsamına alındı. | Uygulandı |

## Mağaza pilotu, ÖKC ve e-Arşiv

| Tarih | Karar | Gerekçe | Durum |
| --- | --- | --- | --- |
| 13 Aralık 2026 | Hedef mağaza pilotudur; işler parçalar hâlinde yürür (temel, güvenlik, yetki, ekranlar, kurulum ve veri aktarımı, kasa, canlıya alma, ÖKC, pilot). | Onaylanan 8–13 haftalık plan. | Sürüyor |
| 13 Aralık 2026 | ~~Pilot ÖKC bağlantısını beklemez; ÖKC işi pilotun yanında yürür.~~ **Aşağıdaki kararla değişti.** | Pilot gecikmesin. | Geçersiz |
| 13 Aralık 2026 | Pilot, ÖKC bağlantısıyla birlikte başlar. | Araştırmaya göre satış yazılımının ödeme kaydedici cihaza bağlı olması zorunlu (VUK 483) ve aykırılık cezaya yol açıyor. Kesin yorum için mali müşavire danışılmalı. | Bağlantı yazıldı; pilot henüz başlamadı |
| 13 Aralık 2026 | Cihaz olarak Hugin S1 (Android yazar kasa, PC Link Gateway) hedeflenir. | API belgeleri açık, 20 günlük deneme var; en hızlı ve en kolay yol. Yıllık lisans bedeli henüz bilinmiyor. | Uygulandı; gerçek cihazda denenmedi |
| 13 Aralık 2026 | e-Arşiv faturaları bir özel entegratörün API'siyle kesilir. | e-Arşiv için e-Fatura kaydı gerekir; entegratör API'si bu işi depostok içinden yürütür. | Uygulandı |
| 13 Aralık 2026 | Entegratör olarak şimdilik Nilvera kullanılır; fatura kısmı ayrı bir bağlantı katmanında tutulur ki sonradan Mysoft'a geçilebilsin. | Ayrı bir test ortamı olduğu için gerçek fatura kesmeden denenebilir. Geçiş olursa Nilvera'dan kesilmiş faturaların iptali ve PDF'i için o hesap bir süre açık kalmalı. | Uygulandı; gerçek hesapla denenmedi |
| 13 Aralık 2026 | Pilot sunucusu (VPS) dışarıdan sağlanır, satın alma yapılmaz; demo pilot hazır olunca kurulur. | Sunucu dışarıdan sağlanacağı için satın alma gerekmiyor. | Henüz yok |
| 14 Aralık 2026 | Aynı gün yapılan kısmi kart iadesi Z raporundan sonra bankaya gönderilir; tamamının iadesi aynı gün banka iptaliyle yapılır. | Yazar kasa, gün kapanmadan istenen kısmi iadeyi tüm işlemin iptaline çeviriyor. Bekletince kayıt bankayla tutar; müşteri parasını gün sonundan sonra alır. | Uygulandı; gerçek cihazda denenmedi |
| 14 Aralık 2026 | Her yazar kasa sicil numarası ayrı cihaz kaydıdır; bir kasada tek cihaz etkindir. | Yeni cihazın fiş ve Z sayaçları baştan başlar; eski belgeler eski cihazda kalır, değişim için sicil numarasını yazmak yeter. | Uygulandı; gerçek cihazda denenmedi |
| 14 Aralık 2026 | e-Fatura'ya kayıtlı alıcı satıştan önce Nilvera'dan sorgulanır; kasada e-Arşiv kesilmez, faturası Nilvera portalından e-Fatura olarak kesilir. | Bu alıcıya e-Arşiv düzenlenmemiş sayılır. Sorgulayıp yönlendirmek yasal hatayı küçük işle kapatır. | Uygulandı; gerçek hesapla denenmedi |
| 14 Aralık 2026 | VKN'li alıcının iadesinde gider pusulası düzenlenmez; alıcının iade faturası numarası iadeye kaydedilir. | İşletmenin iadesinde belge alıcının iade faturasıdır. | Uygulandı; mali müşavir onayı bekliyor |
| 14 Aralık 2026 | e-Arşiv denemesi şimdilik taklit Nilvera ile kalır; ekip Nilvera test hesabı açmaz. | Proje sahibi ayrıca neden belirtmedi; seçilen seçenek ek iş gerektirmiyor. Gerçek PDF biçimi ve fatura numara serisi henüz görülmedi. | Kod işi yok |
| 14 Aralık 2026 | ÖKC bağlantısı gerçek cihazda denenmeden kabul edilir; yazar kasa, deneme yapılmadan mağazada bağlanmaz. Cihaz gelince 20 deneme satışı, aynı gün kısmi kart iadesi, faturalı tahsilat ve Z raporu denenir. | Hugin test cihazı ve test anahtarı henüz yok. Akışlar taklit cihazla denendi ve bir kasaya cihaz bağlanana kadar o kasanın satışları eskisi gibi yürür. | Kod işi yok |
| 14 Aralık 2026 | Yazar kasalı kasada hediye kartı ve puanla ödeme alınır; ikisi de cihaza nakit dışı ödeme olarak gönderilir. | Her ödeme her kasada çalışsın. Gizlemek daha kısa sürerdi ama pilotta bu iki ödeme alınamazdı. | Uygulandı; mali müşavir onayı ve gerçek cihaz denemesi bekliyor |
| 15 Aralık 2026 | Yazar kasa bağlı kasada, cihaza gitmeyen satış kasa ekranında, satış başına «Yazar kasaya göndermeden kaydet» kutusuyla kaydedilir; isteğe bağlı belge no yazılabilir. Satış hemen Tamamlandı olur, stok aynı işlemde SATIS hareketiyle düşer, yazar kasaya iş açılmaz. Fatura istenmez; e-Arşiv bu kutuyla birlikte seçilemez. Satış «Yazar kasasız» etiketiyle ayrılır, gün sonu raporunda ayrı satırdır; Z karşılaştırması değişmez. | Proje sahibi «Post olmadan veya fatura kesmeden de satış çıkabilmeli. Stoktan düşebilmeli. Çünkü her satışı post cihazıyla ve fatura keserek yapmıyorlar» dedi. Kasiyer ekran değiştirmez ve tek değişiklikle biter. Bedeli: bu satış açık bir kasa oturumu ister. Diğer seçenekler: yazar kasasız ikinci kasa (kod yok) ve kasadan ayrı «Satış kaydı» ekranı. | Uygulandı; mali müşavir görüşü bekliyor |
| 15 Aralık 2026 | Bu kutuyu kullanma yetkisi (`RETAIL_SALE_WITHOUT_DEVICE`, «Yazar kasaya göndermeden satış») yetkisi olana aittir ve yeni kurulan mağazada yönetici ve mağaza müdüründe açık başlar; diğer rollere «Rol yetkileri» ekranından verilir. Yetkisiz istek 403 alır ve hiçbir şey yazılmaz. Her satış `RETAIL_SALE_COMPLETE_WITHOUT_DEVICE` denetim kaydına yazılır. | Rutin satış yönetici beklemesin; 13 ve 14 Aralık yetki kararlarının deseni. Bedeli: yetkisi olan kişi cihazı tek başına atlayabilir; her satışta yönetici PIN'i ve sebep istemek seçilmedi. | Uygulandı |
| 15 Aralık 2026 | Bu kutu, 13 Aralık «Pilot, ÖKC bağlantısıyla birlikte başlar» kararını değiştirmez; yalnız o kararın uyardığı düzeni (programda kaydedilip cihaza gitmeyen satış, VUK 483) yetkili kişiye bağlı bir istisna olarak yeniden açar. Belgesi başka yerde kesilen satışın numarası kayda yazılır. | Cihaza gitmeyen satışın cezası her tespitte 17.000–35.000 TL (VUK mükerrer 355; 13 Aralık 2026 tarihli ÖKC araştırması); belge vermemenin cezası ilk tespitte en az 17.000 TL (VUK 353, ikincil kaynak). Fatura sınırı 2026'da 12.000 TL; sınırın altında yazar kasa fişi yeter. Hangi satışın nasıl belgelenmesi gerektiği mali müşavirle netleşmeli. | Uygulandı; mali müşavir görüşü bekliyor |

## Stok bildirimleri

| Tarih | Karar | Gerekçe | Durum |
| --- | --- | --- | --- |
| 13 Aralık 2026 | Akıllı stok öneri motoru uyarılarını uygulama içi bildirim olarak da üretir. | Uyarılar diğer bildirimler gibi görülsün. | Uygulandı |
| 13 Aralık 2026 | Yeniden sipariş uyarısı: stok kritik seviyenin üstünde, ama eldeki ile açık siparişlerin toplamı yeniden sipariş noktasında ya da altındaysa uyarılır. Nokta = son 30 günün günlük ortalama çıkışı × 7 gün + kritik seviye. | Stok kritik seviyeye inmeden sipariş verilebilsin. | Uygulandı |
| 13 Aralık 2026 | Stok düzelip yeniden düşerse bildirim yeniden açılır; her yeni düşüş bir kez bildirilir. | İlk düşüşten sonra motor o ürün için susmasın. | Uygulandı |
| 13 Aralık 2026 | Yeniden sipariş bildiriminde, toplamı noktanın bir haftalık satış üstüne çıkaracak miktar önerilir. | Öneri uygulandığında uyarı kapansın. Bedeli daha fazla mal alınması. | Uygulandı |
| 13 Aralık 2026 | Depodan mağazaya taşıma satış hızına katılmaz; satış, tedarikçi iadesi ve imha sayılır. | Taşınan ürün mağazada satılınca ikinci kez sayılıyor, satış hızı yaklaşık iki kat görünüyordu. Stok ekranındaki adet/gün ve tükenme süresi de buna göre değişir. | Uygulandı |

## Fatura eşleştirme ve uyuşmazlık

| Tarih | Karar | Gerekçe | Durum |
| --- | --- | --- | --- |
| 13 Aralık 2026 | Fatura uyuşmazlığını çözme akışı (farkı gösterme, gerekçeli onay ya da ret, ayrı onay yetkisi, yanlış faturayı düzeltme) için önce plan hazırlanır. | Uyuşmazlık bugün elle çözülemiyor. | Uygulandı (plan 14 Aralık 2026'da onaylandı) |
| 13 Aralık 2026 | Fatura eşleştirme, KDV ve toplam denetiminde saklanan satır tutarlarını kullanır; birim fiyattan yeniden hesaplamaz. | Kuruşun altında birim fiyatlı doğru faturalar yanlış KDV alarmı vermesin; her fiyat girilebilsin. | Uygulandı |
| 14 Aralık 2026 | Fatura kayıt sihirbazının kalemlerinde satır iskontosu (₺) alanı olur. Alan siparişteki satır iskontosunu getirir; mal kabul siparişin bir kısmını kapsıyorsa kabul edilen miktara düşen payını yazar. Kullanıcı faturada yazan iskontoya göre değiştirebilir. | İskontolu siparişin ekrandan girilen faturası, iskonto alanı olmadığı için hep fiyat farkı veriyordu. Onaylanan çözüm planında yanlış faturayı düzeltme ekranı da bu alanı kullanır. | Uygulandı |
| 14 Aralık 2026 | Fatura kayıt sihirbazında satır iskontosu sürekli açık bir kutu olmaz; satırda **İskonto ekle** düğmesi durur, basınca kutu açılır. Siparişten iskonto gelen satırda kutu baştan açıktır. | İskonto her satırda boş bir kutu olarak durmasın, gerektiğinde girilsin. Siparişten gelen iskonto gizlenip kaybolmasın diye o satırda kutu açık kalır. | Uygulandı |
| 14 Aralık 2026 | Çözüm akışı üç parçada yapılır: farkı kalem kalem gösterme, gerekçeli onay ya da ret, yanlış faturayı düzeltme ya da iptal. Onay ve ret parçası ayrıca bağımsız incelemeden geçer. | Sunulan plan onaylandı. Onay parçası yeni bir yetki ve veritabanı koruması ekliyor; hatanın bedeli yüksek. | Uygulandı |
| 14 Aralık 2026 | Faturadaki miktar farklıyken iskonto hücresinde beklenen iskonto kalır, altına faturadaki miktar için anlaşılan iskonto yazılır (ör. «11 adet için 110,00»); hücre fiyat farkı etiketiyle aynı kurala göre işaretlenir. | Fiyat farkı etiketi görünür bir hücreyle açıklanır, beklenen sütun satır toplamıyla tutarlı kalır. Bedeli hücrenin üç satıra çıkması. | Uygulandı |
| 14 Aralık 2026 | Fatura farkını Yönetici ve Müdür onaylayıp reddedebilir. | Fark Yönetici'yi beklemeden kapanır. Bedeli onaylayan kişi sayısının artması. | Uygulandı (yeni kurulumda ve seed ile kurulan örnek mağazada; daha önce `/setup` ile kurulan mağazada müdür için "Rol yetkileri" ekranından açılır) |
| 14 Aralık 2026 | Faturayı giren kişi kendi faturasının farkını onaylayabilir; girenin ve onaylayanın adı kayda geçer. | Tek Yönetici'li dönemde fark takılmaz. Bedeli dört göz kuralından vazgeçilmesi. | Uygulandı |
| 14 Aralık 2026 | Gerekçe hem onayda hem retde zorunludur. | Soru boş bırakıldı; sunulan varsayılan geçerli oldu. | Uygulandı |
| 14 Aralık 2026 | Tedarikçi düzeltme gönderirse yeni fatura girilir ve reddedilen faturanın yerine geçer; ayrı fark faturası girişi yapılmaz. | Plan üç parçayla biter. Bedeli: fiyat farkı faturası gelirse ana fark gerekçeyle onaylanır. | Uygulandı |

## Roller ve yetkiler

| Tarih | Karar | Gerekçe | Durum |
| --- | --- | --- | --- |
| 13 Aralık 2026 | Yönetici, rollerin yetkilerini ekrandan ekleyip çıkarabilir. | Hangi rolün ne yapabileceğine mağazanın yöneticisi karar versin. Sonradan eklenen bir yetki de kimseye sorulmadan bir role verilmesin. | Uygulandı |
| 14 Aralık 2026 | Kasaya nakit giriş-çıkışı yetkisi yeni kurulan mağazada yöneticinin yanında mağaza müdüründe de açık başlar; diğer rollere "Rol yetkileri" ekranından verilir. | Çekmece parası müdürde kalır ve müdür için ek ayar gerekmez. Bedeli: kasiyer bu hareketi kendisi kaydedemez. | Uygulandı |
| 15 Aralık 2026 | Ürünün alış fiyatını ve çeşidin maliyetini görme yetkisi (Maliyet görme, `COST_VIEW`) yeni kurulan mağazada yöneticinin yanında mağaza müdüründe de açık başlar; kasiyer, satış personeli, depo personeli ve sayım personeli görmez. Daha önce `/setup` ile kurulmuş mağazada müdüre "Rol yetkileri" ekranından verilir. | Müdürün satın alma siparişi, tedarikçi iadesi ve ikmal formları bugünkü gibi alış fiyatıyla dolar; stok değerlemesini maliyetle görür. Bedeli: maliyeti yöneticinin yanında müdür de görür. | Uygulandı |
| 15 Aralık 2026 | Maliyet görme yetkisi olmayan kullanıcıya ana sayfa toplam stok maliyetini ve kategori ve marka maliyet dağılımını, perakende analizi brüt kârı göstermez; ana sayfa maliyet kartının yerinde potansiyel satış değerini gösterir. | Bu rakamlar alış fiyatından hesaplanır; Raporlar ekranındaki stok değerlemesi de maliyeti bu kullanıcıya göstermez. Bedeli: "Maliyet görme" yetkisi verilmemiş müdür ana sayfadaki stok maliyeti kartını kaybeder. | Uygulandı |

## Mobil sayım

| Tarih | Karar | Gerekçe | Durum |
| --- | --- | --- | --- |
| 15 Aralık 2026 | Sayım taslağı eşitlenince okutmaların kaydedildiğini ve stoğun değişmediğini bekleyen test (`tests/draft-finalize-transfer.test.ts`) silinir. | Mobil sayım taslakları artık bir sayım oturumuna işleniyor; o test gerçek davranışı anlatmıyordu. | Uygulandı |

## Kasada tutar girişi

| Tarih | Karar | Gerekçe | Durum |
| --- | --- | --- | --- |
| 15 Aralık 2026 | Gün sonu kapanışındaki **Sayın Kasa Nakit Tutarı** kutusu da tutarı yazıldığı gibi okur; binlik ayırıcılı sayım (`1.000`, `1,000`) örnekli uyarıyla reddedilir ve kasa kapanmaz. | Kutu `1.000` sayımını 1 ₺ okuyordu; fark yönetici onayıyla kapanınca kasa 999 ₺ eksik kaydediliyordu. Aynı dosyada, aynı okuyucuyla küçük bir iş; bedeli, değişikliğin ilk istekte sayılmayan bir kutuya da dokunması. | Uygulandı |

## Dokümantasyon

| Tarih | Karar | Gerekçe | Durum |
| --- | --- | --- | --- |
| 15 Aralık 2026 | README'deki «development'ta henüz olmayanlar» listesi düzeltildi: kasada nakit giriş-çıkışı, gün sonu raporu, müşteri, fiyat listesi, hediye kartı ve sadakat ekranları artık `development` dalında; liste yalnız canlı ortam kurulumu, gerçek donanım ve hesap denemesi ile kılavuzu gösterir. | Eski liste bu ekranların eksik olduğunu söylüyordu; ekranlar 14 Aralık'ta eklenmişti. | Uygulandı |
| 15 Aralık 2026 | README kısa bir giriş olur: ne olduğu, durum, gerçekten eksik olanlar, hızlı kurulum ve belgelere bağlantılar. Kurulum ve işletim ayrıntısı `docs/isletim.md`, geliştirici ayrıntısı `docs/gelistirici.md`, roller `docs/roller.md` dosyasındadır. | README üç okuyucuyu (mağaza çalışanı, kurulumu yapan, geliştirici) karıştırıyordu ve 299 satıra çıkmıştı. Hiçbir doğru bilgi silinmedi, yalnız taşındı. | Uygulandı |
| 15 Aralık 2026 | Rol tablosu (`docs/roller.md`) `src/lib/permissions.ts` ve `src/lib/permission-labels.ts` dosyalarından bir betikle üretilir; tablo koddan saparsa bir Vitest testi kırılır. | Elle tutulan tablo kodla ayrışır; yetki eklenince belge unutulmasın diye. | Uygulandı |
| 15 Aralık 2026 | Kullanım kılavuzu `docs/kilavuz/` dizininde Markdown olarak yazılır ve bir içindekiler sayfası vardır. Ayrıca basılabilir bir PDF el kitabı üretilir; PDF, kılavuz sayfaları yazıldıktan sonra eklenir. | Kılavuz kasanın yanında basılı durabilsin; her değişiklikte PDF üretim betiğiyle yeniden basılabilsin. Bedeli: her kılavuz değişikliğinde PDF'nin yeniden üretilmesi. | Henüz yok |
| 15 Aralık 2026 | Ekran görüntüleri seed verisiyle, bir Playwright betiğiyle (`scripts/kilavuz-ekran.ts`) çekilir; gerçek mağaza verisi kullanılmaz. | Depo herkese açık; gerçek mağaza verisi depoya girmemeli. | Uygulandı |
| 15 Aralık 2026 | Bundan sonraki kart kararları `docs/KARARLAR.md` ve ilgili kılavuz sayfasına yazılır; README yalnız bu belgeye bağlantı verir. | Kayıtlı talimat her kararı README'ye de yazdırıyordu; README 299 satıra çıkmıştı. Bedeli: kararı README'de aramak için bağlantının izlenmesi. | Uygulandı |
| 15 Aralık 2026 | Ekran kuralları (kasa, fatura, stok, yazar kasa, e-Arşiv davranışları) kılavuz sayfaları yazılana kadar `docs/kurallar.md` dosyasında durur. | README'deki bu bölümler silinmeden taşınacaktı; kılavuz sayfaları henüz yok. Sayfalar yazıldıkça bu bölümler ilgili sayfalara bölünür. | Kısmen değişti: fatura, içe aktarma, CSV, stok uyarıları ve el terminali kuralları kılavuz sayfalarına taşındı (bkz. 111). Kasa, yazar kasa ve yönetici onayı kuralları `kurallar.md` dosyasında kaldı (bkz. 112). |
| 15 Aralık 2026 | Kılavuzun ekran görüntüleri için örnek satın alma, fatura ve iade verisi `scripts/kilavuz-veri.ts` betiğiyle, uygulamanın kendi servisleriyle eklenir. Betik tekrar çalıştırılınca yeniden veri eklemez. | Seed yalnız yönetici ve mağaza kaydı içerir; satın alma ekranlarının görüntüsü için veri gerekir. Gerçek mağaza verisi kullanılmaz. | Uygulandı |
| 15 Aralık 2026 | Kılavuz görüntüleri `docs/kilavuz/ekran/` klasörüne yazılır ve bu klasör git dışında tutulur; sayfada kullanılan görüntüler tek tek eklenir. | Ekran görüntüsü her çalıştırmada değişebilir; hepsini depoya koymak deponun boyunu büyütür. | Uygulandı |
| 15 Aralık 2026 | Fatura eşleştirme kuralları `docs/kurallar.md` dosyasından `docs/kilavuz/faturalar.md` sayfasına taşındı; `kurallar.md` yalnız bağlantı verir. | Kılavuz sayfası ilgili ekranın kuralını tek yerde tutar. | Uygulandı |
| 15 Aralık 2026 | Kasa ve yazar kasa kılavuz sayfaları bu kuralları kopyalamaz; ilgili kuralı `docs/kurallar.md` içindeki başlığa bağlantıyla verir. | Aynı kural iki yerde yazılırsa biri eskir; kasa ve yazar kasa kuralları `kurallar.md` içinde tek kaynak olarak kalır. | Uygulandı |
| 15 Aralık 2026 | Kampanyalar ekranı menüde gösterilmez; kılavuzda adresiyle (`/campaigns`) yazılır ve kampanya indiriminin bu sürümde kasada uygulanmadığı belirtilir. | Menüye ekleme ayrı bir ürün kararıdır. Kasiyer uygulanmayan indirim beklememeli. | Uygulandı |
| 16 Aralık 2026 | Kılavuz ekran görüntüleri test laboratuvarı ürünleri yerine `scripts/kilavuz-ornek-urunler.ts` içindeki Türkçe örnek ürünlerle (marka ve kategorili, bir düşük stoklu ürün dahil) taze seed edilmiş bir veritabanında çekilir; örnek müşteri ve kampanya `scripts/kilavuz-veri.ts` ile yazılır. Kasa, yazar kasa ve müşteri görüntüleri de bu veriyle yenilenir. | Görüntülerde test adları (Defective Test Jacket, TEST barkodları, Test Müşteri) kalmasın; basılı el kitabı bu görüntüleri kullanacak. Proje sahibi «Bu değişiklikte gerçekçi Türkçe ürünlerle yeniden çek» seçeneğini seçti. | Uygulandı |
| 16 Aralık 2026 | Test modu ekranı (`/pos/test-lab`) kılavuz görüntüsü olarak çekilmez; betik bu sayfayı görüntülemez. | Sayfa «TEST MODU» uyarısı ve test verisi sayaçlarını gösterir; kılavuzda ekran karşılığı yoktur (kılavuz README'de «Yok»). Test adı kalmaması proje sahibinin isteğidir. | Uygulandı |

## Bekleyen kararlar

Bunlar henüz karara bağlanmadı:

- Canlı ortam için alan adı.
- Mali müşavirle netleşecekler: defter türü ve e-Fatura kaydı; VKN'li (işletme) alıcının faturalı satıştan iadesinde alıcının iade faturasını kaydetmenin yeterli olup olmadığı ve gider pusulası düzenlenip düzenlenmeyeceği; satış yazılımının ödeme kaydedici cihaza bağlanma zorunluluğunun (VUK 483) bu mağazaya nasıl uygulanacağı; sadakat puanıyla ödemenin fişte ödeme mi indirim mi sayılacağı; yazar kasa kullanan mağazada cihaza gitmeyen satışın («Yazar kasaya göndermeden kaydet») depostok'ta nasıl kaydedilmesi ve nasıl belgelenmesi gerektiği.
- Pilot için mağazadan gelecekler: ürün listesi (barkod, beden, renk, fiyat), personel ve görevleri, donanım ve pilot günü.
- Satın alma siparişine gönderim adımı ve sipariş iptali düğmesi eklenecek mi? Bugün kodda gönderim adımı ya da «Gönderildi» durumu yok, iptal yalnız API'de var; kılavuz bugünkü durumu yazar (ayrıntı: [Satın Alma](kilavuz/satin-alma.md)).
