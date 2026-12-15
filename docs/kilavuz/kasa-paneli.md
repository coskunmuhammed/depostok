# Kasa Paneli

**Menü:** Kasa Paneli · **Adres:** `/pos/dashboard` · **Menüyü açan yetki:** `RETAIL_REGISTER_VIEW` · **Verinin yetkisi:** `RETAIL_REPORT_VIEW`

Kasa Paneli, kasaların satış, ciro, iade ve ödeme türü dökümünü gerçek zamanlı gösterir. Panelin verisini yalnız `RETAIL_REPORT_VIEW` yetkisi olan kullanıcı görür: bu yetki yönetici ve mağaza müdüründe açıktır. Menüyü görebilen kasiyer ve satış personeli ekranda «Panel verileri hesaplanıyor...» yazısını görür, veri gelmez.

![Kasa Paneli](gorseller/kasa-paneli.png)

*Görüntü seed verisiyle çekildi; seed'de satış olmadığı için kartlar sıfır gösterir.*

## Ekranda ne var

- **Bugünkü ciro:** Seçili günün brüt satışı. İadeler düşülmez.
- **Satış adedi ve ortalama sepet:** Fiş sayısı ve fiş başına ortalama tutar.
- **Ödeme türleri:** Nakit ve kart toplamı.
- **İadeler ve indirimler:** Seçili dönemin iade ve indirim toplamı.
- **En çok satılan 10 ürün:** Adet ve tutar sıralı liste.
- **Saatlik satış dağılımı:** Her saatin satış tutarı.

Üstteki **Tüm Kasalar** listesinden tek bir kasa seçilebilir. Tarih aralığı kutularından dönem seçilir. Yenileme düğmesi verileri yeniden okur.

## Adım adım

1. Menüden **Kasa Paneli**'ni açın.
2. Kasa seçin ya da **Tüm Kasalar**'ı bırakın.
3. Tarih aralığını seçin. Kartlar ve saatlik dağılım bu aralığa göre değişir.
4. Bir kartın rakamını incelemek için ilgili satış listesine bakın: [Satış Geçmişi](satis-gecmisi.md).

## Sık hatalar

- **«Panel verileri hesaplanıyor...» yazısında kalıyor.** Kullanıcının `RETAIL_REPORT_VIEW` yetkisi yoktur. Yönetici ya da müdür ile bakın.
- **Ciro yanlış görünüyor.** Panel iadeleri düşmez. Net rakam için [Gün Sonu Raporu](gun-sonu-raporu.md) ya da Satış Geçmişi'ne bakın.
- **Kasa seçim listesinde yok.** Kasa tanımlı değildir. Kasa listesi kullanıcıya göre süzülmez.
- **Yazar kasaya göndermeden kaydedilen satışlar.** Bu satışlar «Yazar kasaya gitmeyen» satırında ayrı sayı ve tutarla yazılır ([kurallar](../kurallar.md#yazar-kasaya-göndermeden-kaydetme)).

## İlgili kararlar

- Kasa Paneli'nin ekranı ve yetkisi: [ekran kuralları](../kurallar.md#kasa-müşteri-ve-gün-sonu), [karar kaydı](../KARARLAR.md)
