# Yazar Kasa

**Menü:** Yazar Kasa · **Adres:** `/fiscal` · **Yetki:** `RETAIL_REGISTER_VIEW` (görmek), `RETAIL_FISCAL_DEVICE_MANAGE` (cihaz bağlamak ya da bağlantıyı kapatmak)

Yazar Kasa ekranı, kasaların bağlı yazar kasa cihazlarını, bekleyen fişleri ve gün sonu Z raporunu gösterir. Ekranda her kasa için bir kart vardır. Cihaz sicil numarası girilip **Yazar kasaya bağla** ile bağlanır.

![Yazar Kasa](gorseller/yazar-kasa.png)

*Görüntü seed verisiyle çekildi; kasa 1 için sicil numarası kutusu boş bir bağlantı formu gösterir.*

## Önemli: gerçek cihaz henüz denenmedi

Mağazada yazar kasa **bağlanmadan önce** cihazla deneme yapılmalıdır. Karar kaydında yazılı: Hugin test cihazı ve test anahtarı gelene kadar bu bağlantı yalnızca taklit cihazla denenmiştir. Cihaz gelince 20 deneme satışı, aynı gün kısmi kart iadesi, faturalı tahsilat ve Z raporu denenecektir. O zamana kadar mağazada yazar kasa bağlanmaz ([karar kaydı](../KARARLAR.md), 14 Aralık 2026).

## Hangi yetki neyi açar

| Yetki | Yazar kasa ekranında ne açar |
| --- | --- |
| `RETAIL_REGISTER_VIEW` | Ekranı açar ve bağlantı durumunu görür. |
| `RETAIL_FISCAL_DEVICE_MANAGE` | Sicil numarasını girip cihazı bağlar ya da bağlantıyı kapatır. |
| `RETAIL_SALE_CREATE` | Satışın cihaza fiş için gönderilmesini sağlar. |
| `RETAIL_SALE_RETURN` | İadede gider pusulası ya da kart iadesi işlemini başlatır. |
| `RETAIL_REGISTER_CLOSE` | **Gün sonu** bölümünde cihazdan ya da elle girilen Z raporunu kaydeder ve uygulamayla karşılaştırır. |

Yetkilerin hangi roller için açık olduğu [roller.md](../roller.md) dosyasındadır.

## Bağlantı

1. Menüden **Yazar Kasa**'yı açın.
2. Kasanın kartında **Mali sicil numarası** kutusuna cihazın sicil numarasını yazın.
3. **Yazar kasaya bağla**'ya basın.
4. Bağlantıyı kapatmak için **Bağlantıyı kapat**'ı kullanın.

Her sicil numarası ayrı bir cihaz kaydıdır. Cihaz değişince yeni sicil numarasını girmek yeterlidir; eski cihazın belgeleri eski cihazda kalır ([karar kaydı](../KARARLAR.md), 14 Aralık 2026).

## Bekleyen işlemler ve gün sonu

**Bekleyen işlemler** bölümü, fişi henüz sonuçlanmamış satışları ve kart iadelerini listeler. Satışlar Satış Geçmişi'nde **Fiş Bekliyor** durumunda görünür.

1. Bekleyen satırda **Fişi sonuçlandır**'a basın. Pencerenin düğmeleri satışın durumuna göre değişir:
   - Fiş henüz gönderilmediyse **Yazar kasaya gönder** ve **Satışı iptal et** çıkar.
   - Fiş kesilemediyse (cihaz belgeyi açamadı) **Yeniden dene** ve **Satışı iptal et** çıkar.
   - Fişin kesilip kesilmediği bilinmiyorsa **Cihazı sorgula** çıkar. Cihazda fiş henüz kesilmemiş ve belge açık kalmışsa Cihazı sorgula aynı fişi tamamlar; yeni fiş açılmaz. Cihaz fişi bulamazsa ya da fiş çıkmış ama numarası alınamamışsa kâğıt fişin **Z ve fiş numarası** kutusuna yazılıp **Fişi kaydet**'e basılır. Fişin basılmadığı yönetici tarafından onaylanırsa **Fiş basılmadı (yönetici)** kullanılır.
   - Her durumda **Sonra** pencereyi kapatır; satır listede kalır. Sonucu bilinmeyen satış yeniden gönderilmez.
2. Kart iadesi satırında **Cihaza gönder**'e basın. Kısmi kart iadesi gün sonu Z raporu alınana kadar bekler; satırda «Kısmi kart iadesi gün sonunu bekliyor» yazar ve **Cihaza gönder** gönderim yapmaz. İade cihaza iletilip sonucu bilinmiyorsa satırda **İade yapıldı** ya da **İade yapılmadı** çıkar. «İade yapılmadı» seçilirse satır yeniden gönderilebilir.

**Gün sonu** bölümünde:

1. **Yazar kasadan Z raporu al**'a basın. Cihazdan alınan Z raporu uygulamadaki kayıtla karşılaştırılır ve «Z raporu alındı ve karşılaştırıldı» yazar.
2. Cihazdan alınamıyorsa **Z çıktısını elle gir**'e basın. Z no, toplam, nakit ve kart tutarlarını yazıp **Karşılaştır ve kaydet**'e basın.
3. Sonuç satırında **tuttu** ya da **tutmuyor** yazar. «Tutmuyor» ise [Gün Sonu Raporu](gun-sonu-raporu.md) ile birlikte inceleyin.

Bekleyen satış varken Z raporu alınamaz; uygulama «Fiş bekleyen satış sonuçlanmadan Z raporu alınamaz.» yazar. Önce bekleyen satırı sonuçlandırın. Aynı durum kasa kapatmada da geçerlidir: fiş bekleyen satış varken «Yazar kasada fiş bekleyen satış varken kasa kapatılamaz. Önce satışı sonuçlandırın.» uyarısı çıkar ve [Kasa](kasa.md#kasa-oturumunu-kapat) kapanmaz.

Z raporu, uygulama raporuyla birlikte okunmalıdır: [Gün Sonu Raporu](gun-sonu-raporu.md).

## Sık hatalar

- **Kart bağlı görünmüyor.** Sicil numarasını kontrol edin. Yanlış sicil numarası yeni bir cihaz kaydı oluşturur.
- **Satış Fiş Bekliyor'da takılı kalıyor.** Cihaz bağlantısı kopmuş olabilir. Satışı kasada sonuçlandırmadan yeni satışa geçmeyin: bekleyen bir fiş varken kasa, yazar kasasız (kutulu) satışı kaydetmez.
- **Kısmi kart iadesi aynı gün hemen gitmiyor.** Kısmi iade, Z raporu uygulamaya kaydedilince gönderilir. Tamamı aynı gün iade ediliyorsa banka iptali yapılır ([kurallar](../kurallar.md#yazar-kasa-ökc)).
- **Satışta fatura istendi ama fiş çıkmadı.** Önce fatura Nilvera'da kesilir, sonra tahsilat cihazdan geçer. Entegratöre ulaşılamazsa satış bekler ve tahsilat yapılmaz.

## İlgili kararlar

- Yazar kasa kuralları, iade ve e-Arşiv: [ekran kuralları](../kurallar.md#yazar-kasa-ökc)
- Yazar kasaya göndermeden kaydetme (15 Aralık 2026): [karar kaydı](../KARARLAR.md)
- Gerçek cihaz denemesinin beklenmesi ve sicil numarası kaydı (14 Aralık 2026): [karar kaydı](../KARARLAR.md)
