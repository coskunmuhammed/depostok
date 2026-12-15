# Tedarikçiler

**Menü:** Tedarikçiler · **Adres:** `/suppliers` · [İçindekiler](README.md)

![Tedarikçi Yönetimi ekranı](ekran/tedarikciler.png)

## Ne işe yarar

Siparişte, mal kabulde ve faturada seçilecek tedarikçi firmalarının kaydını tutar. Her tedarikçinin firma adı, yetkili, vergi dairesi, VKN, telefon, e-posta, adres ve IBAN bilgisi burada durur. Sayfanın üstündeki kartlar toplam ve aktif tedarikçi sayısını gösterir.

## Hangi yetki açar

| Ne yapılır | Yetki | Kimde açık |
| --- | --- | --- |
| Tedarikçi listesini görmek ve yeni tedarikçi eklemek | Tedarikçi yönetimi (`SUPPLIER_MANAGE`) | Yönetici, Mağaza müdürü |

## Adım adım kullanım

### Yeni tedarikçi eklemek

1. Sağ üstteki **Yeni Tedarikçi Ekle** düğmesine basın.
2. **Firma adı** alanını doldurun. Bu alan zorunludur; sipariş ve fatura seçimlerinde bu ad görünür.
3. Yetkili, vergi dairesi, VKN, telefon, e-posta, adres ve IBAN alanlarını bilgiler elinizdeyse girin. Bunların hepsi isteğe bağlıdır.
4. Kaydedin. Yeni tedarikçi **Aktif Tedarikçi** olarak listeye eklenir ve satın alma sihirbazında seçilebilir.

### Listeyi aramak ve dışa aktarmak

- Sayfanın üstündeki arama kutusuna firma adı, yetkili, VKN ya da telefon yazın.
- Tablonun **CSV Dışa Aktar** düğmesi listelenen satırları dosyaya yazar. Ayrıntı için [Raporlar](raporlar.md) sayfasındaki CSV bölümüne bakın.

### Düzenleme ve silme hakkında

Bu ekranda kayıtlı bir tedarikçiyi düzenleyen ya da silen bir düğme yoktur. Bilgisi yanlış girilen tedarikçi için yeni kayıt açmak yerine yönetici ile birlikte düzeltme yapılmalıdır. Kayıtlı tedarikçilerin siparişleri ve faturaları tedarikçi adına bağlıdır.

## Sık hatalar

- **Sihirbazda tedarikçi görünmüyor.** Tedarikçi kaydı yoksa ya da yanlış firma adıyla açılmışsa sipariş ekranında seçilemez. Önce bu listeyi kontrol edin.
- **Aynı firma iki kez eklendi.** Uygulama firma adına göre tekillik denetlemez. Yeni kayıt açmadan önce arama kutusuna firmanın adını yazın.
- **Yetkisi olmayan kullanıcıda liste iletisiz boş görünür.** Ekran yönetim yetkisi (`SUPPLIER_MANAGE`) olmadan açılır; yetki iletisi yalnız **Yeni Tedarikçi Ekle** ile kayıt denenince çıkar.

## İlgili kararlar

- Bu ekran için kayıtlı ayrı bir karar yoktur. Tedarikçi bağlantılı fatura kuralları için [Faturalar](faturalar.md) sayfasına bakın.
- Kararların tamamı: [KARARLAR.md](../KARARLAR.md)
