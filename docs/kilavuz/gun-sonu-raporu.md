# Gün Sonu Raporu

**Menü:** Gün Sonu Raporu · **Adres:** `/pos/z-report` · **Yetki:** `RETAIL_CLOSE_REPORT_VIEW`

Gün Sonu Raporu, seçilen kasa oturumunun satış, ödeme ve nakit özetidir. Yazdırılabilir. Mali Z raporu değildir: yazar kasanın Z çıktısı [Yazar Kasa](yazar-kasa.md) ekranından alınır ve ayrıca karşılaştırılır.

![Gün Sonu Raporu](gorseller/gun-sonu-raporu.png)

*Görüntü seed verisiyle çekildi; kasa oturumu açık (açılış nakdi 500 ₺) ve satış olmadığı için satış toplamları sıfırdır.*

## Raporda ne var

- **Satışlar:** Fiş sayısı, satılan ürün adedi, toplam indirim, toplam satış, iadeler, net satış ve yazar kasaya gitmeyen satışlar.
- **Ödeme türleri:** Nakit, kart, havale, hediye kartı, sadakat puanı ve diğer.
- **Kasa nakdi:** Açılış nakdi, nakit satışlar, nakit iadeler, nakit girişleri, nakit çıkışları, beklenen nakit, sayılan nakit ve fark.
- **Nakit hareketleri:** Oturumdaki kasa nakit girişi ve çıkışlarının listesi.

Yazar kasaya göndermeden kaydedilen satışlar, toplama ve beklenen nakde dahildir; ayrıca kendi satırında sayılır ([kurallar](../kurallar.md#yazar-kasaya-göndermeden-kaydetme)).

## Adım adım

1. Menüden **Gün Sonu Raporu**'nu açın.
2. **Kasa oturumu** listesinden raporu istediğiniz oturumu seçin. Oturum açık ya da kapalı olabilir.
3. Raporu kontrol edin.
4. **Yazdır** ile çıktı alın.

## Sık hatalar

- **Listede oturum yok.** Henüz kasa oturumu açılmamıştır ya da kullanıcının kasa görme yetkisi yoktur.
- **Beklenen nakit ile sayılan nakit farklı.** Fark, kasa kapatma sayımında girilen tutarla oluşur. Nakit giriş ve çıkışlarını kontrol edin.
- **Rapor, yazar kasa Z çıktısıyla aynı değil.** Bu rapor uygulamanın oturum özetidir. Karşılaştırma için [Yazar Kasa](yazar-kasa.md) sayfasındaki Z adımına bakın.

## İlgili kararlar

- Z raporu ve yazar kasa kuralları: [ekran kuralları](../kurallar.md#yazar-kasa-ökc), [karar kaydı](../KARARLAR.md)
- Gün sonu sayım kutusunun tutar kuralı (15 Aralık 2026): [karar kaydı](../KARARLAR.md)
