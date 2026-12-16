# Müşteriler

**Menü:** Müşteriler · **Adres:** `/customers` · **Yetki:** `RETAIL_CUSTOMER_VIEW` (görmek), `RETAIL_CUSTOMER_CREATE` (yeni müşteri), `CUSTOMER_GROUP_MANAGE` (müşteri grubu)

Müşteriler ekranı müşteri kayıtlarını, müşteri gruplarını ve alışveriş geçmişini tutar. Müşteri, kasada F7 ile seçilir. Müşterinin grubu, hangi fiyat listesinin uygulanacağını belirler ([fiyat listeleri](fiyat-listeleri.md)).

![Müşteriler](gorseller/musteriler.png)

*Görüntü örnek veriyle çekildi; listede örnek müşteri Ayşe Yılmaz (KLV-MUS-001) var.*

## Adım adım: müşteri ekle

1. Menüden **Müşteriler**'i açın.
2. **Yeni Müşteri** ile formu açın.
3. Müşterinin adını, soyadını, telefonunu ve e-postasını yazın.
4. Gruba bağlamak istiyorsanız grubu seçin.
5. **Kaydet**'e basın.

Aynı işi kasada da yapabilirsiniz: F7 penceresinde **YENİ MÜŞTERİ**, sonra **Kaydet ve Seç**.

## Adım adım: müşteri ara

Arama kutusuna ad, telefon ya da müşteri kodunu yazıp Enter'a basın. Bir müşteriyi açınca iletişim bilgileri ve **Alışveriş geçmişi** görünür.

## Adım adım: müşteri grubu

Müşteri grupları aynı fiyat listesini ortak kullanan müşteri kümeleridir.

1. **Müşteri Grupları** sekmesine geçin. **Yeni Grup** düğmesi yalnız bu sekmede görünür.
2. **Grup adı** ve **Grup kodu** alanlarını doldurun.
3. **Kaydet**'e basın.

Bir müşteriyi gruba eklemek ya da çıkarmak için müşterinin kaydını açın ve grubu değiştirin. Grup değişince müşterinin sonraki satışlarında o grubun fiyat listesi uygulanır.

## Sık hatalar

- **Kasada müşteri bulunamıyor.** Arama, kayıtlı ad, telefon ya da kodla yapılır. Yeni müşteriyse önce ekleyin.
- **Müşteri eklenemiyor.** Kullanıcının `RETAIL_CUSTOMER_CREATE` yetkisi olmayabilir.
- **Müşteri seçilince fiyatlar değişti.** Müşterinin grubuna bağlı bir fiyat listesi uygulanmış olabilir. Müşteri kaldırılınca sepet yeniden fiyatlanır.
- **Puan görünmüyor.** Puan yalnız müşteri seçiliyken ve sadakat yetkisi (`LOYALTY_VIEW`) olan kullanıcıda görünür.

## İlgili kararlar

- Müşteri ve fiyat listesi kuralları: [ekran kuralları](../kurallar.md#kasa-müşteri-ve-gün-sonu), [karar kaydı](../KARARLAR.md)
