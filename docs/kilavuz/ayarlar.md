# Ayarlar

**Menü:** Ayarlar · **Adres:** `/settings` · [İçindekiler](README.md)

![Ayarlar ekranı, Firma sekmesi](ekran/ayarlar.png)

## Ne işe yarar

Ayarlar ekranında firma bilgileri, şube, depo, raf ve kasa kayıtları, kasa ve satış tercihleri ile barkod ayarı yönetilir. Ekranın üstündeki bağlantılarla **Kurulum sihirbazı**, **Toplu içe aktarma** ve **Kullanıcılar ve PIN** sayfalarına geçilir.

Ayarlar dört sekmeden oluşur:

| Sekme | Ne içerir |
| --- | --- |
| Firma | Ticari unvan, vergi dairesi, vergi numarası, telefon, e-posta, adres. **Firmayı Kaydet** ile kaydedilir. Yeni firma da bu sekmeden eklenir. |
| Şube, Depo ve Kasa | Şube, depo, raf ve kasa kayıtları. Her kayıt için **Düzenle** ve **Ekle** düğmeleri vardır. Raf normal (satılabilir) ya da karantina (satılamaz) türünde eklenir. |
| Kasa ve Satış | Kasa farkı için yönetici onayı eşiği (₺) ve satış fişinin alt yazısı. |
| Barkod | «GS1 firma önekiyle EAN-13 üret» onay kutusu ve GS1 firma öneki. Varsayılan olarak kapalıdır. |

## Hangi yetki açar

| Ne yapılır | Yetki | Kimde açık |
| --- | --- | --- |
| Ayarlar ekranını görmek ve değiştirmek | Ayarlar ve tanımlar (`SETTINGS_MANAGE`) | Yönetici |

Mağaza müdürü bu ekranı açtığında form yerine «Bu işlem için 'SETTINGS_MANAGE' yetkisi gereklidir.» iletisini görür ve hiçbir sekmede kayıt yapamaz. **Bilinen durum:** Menü yalnız Genel Bakış ekranında yetkiye göre süzülür; diğer ekranlarda bağlantı herkese görünür. Yetkisi olmayan kullanıcı ekranı açınca «Bu işlem için '…' yetkisi gereklidir.» iletisini görür.

## Adım adım kullanım

### Kasa farkı onay eşiğini değiştirmek

1. **Kasa ve Satış** sekmesine geçin.
2. **Kasa farkında yönetici onayı eşiği (₺)** alanına tutarı yazın, ör. `250` ya da `152,50`.
3. Fiş alt yazısı gerekiyorsa **Fiş alt yazısı** alanına en çok 300 karakter yazın.
4. **Ayarları Kaydet**'e basın. Ekranda «Ayarlar kaydedildi.» yazısı çıkar.

Gün sonunda kasa farkı bu tutarı aşarsa yönetici onayı istenir. Yeni kurulumda eşik 250 ₺'dir.

### Firma bilgilerini güncellemek

1. **Firma** sekmesinde bilgileri düzeltin. **Ticari unvan** zorunludur.
2. **Firmayı Kaydet**'e basın.

### Şube, depo, raf ve kasa eklemek

1. **Şube, Depo ve Kasa** sekmesinde ilgili bölümü bulun. Mevcut bir kaydı değiştirmek için **Düzenle**'ye basın, değişikliği yapıp kaydedin.
2. Yeni kayıt için bölümün altındaki formu doldurun ve **Şube Ekle**, **Depo Ekle**, **Raf Ekle** ya da **Kasa Ekle** düğmesine basın.

### Karantina rafı eklemek

Hasarlı ürün satılabilir stoktan ayrı, karantina rafında tutulur: kasadaki hasarlı iade ve mal kabuldeki hasarlı adetler deponun karantina rafına girer. Karantina rafı her depoya ayrı eklenir. Depoda karantina rafı yoksa kasa hasarlı ürünlü iadeyi almaz ve mal kabul sihirbazı hasarlı adetli kabulü kesinleştirmez.

1. **Şube, Depo ve Kasa** sekmesinde **Raflar** bölümünün altındaki **Yeni raf** formunu bulun.
2. **Depo**'yu seçin; **Bölge**, **Koridor**, **Raf** ve **Kat** alanlarını doldurun, ör. `K`, `01`, `01`, `01`.
3. **Raf türü** olarak **Karantina (satılamaz)** seçin ve **Raf Ekle**'ye basın.
4. Raf, listede «Karantina (satılamaz)» yazısıyla görünür. Form bir sonraki raf için yeniden **Normal raf (satılabilir)** türüne döner.

Rafın türü sonradan değiştirilemez; yanlış türle eklenen raf yerine yeni bir raf ekleyin. Karantina rafı kasanın satış rafı olarak seçilemez. Hasarlı iadenin ve mal kabulün bu rafı nasıl kullandığı [ekran kurallarının](../kurallar.md#karantina-rafı) **Karantina rafı** bölümündedir.

### GS1 firma önekini girmek

1. **Barkod** sekmesine geçin.
2. **GS1 firma öneki** alanına GS1 Türkiye'den aldığınız rakamları yazın.
3. **GS1 firma önekiyle EAN-13 üret** kutusunu işaretleyin.
4. **Ayarları Kaydet**'e basın.

## Sık hatalar

- **«Kasa farkı eşiği anlaşılmadı.»** Tutar okunamadı. Tutarı rakamla yazın, kuruşu virgülle ayırın ve binlik ayırıcı kullanmayın: `152,50` doğru, `1.250,00` yanlıştır. Bu kural kasa açılış nakdi ve fiyat alanları için de geçerlidir.
- **Yetki iletisi çıkıyor.** Hesapta **Ayarlar ve tanımlar** yetkisi yoktur. Yöneticiden yapmasını isteyin.
- **Firma kaydı reddediliyor.** Ticari unvan zorunludur; boş bırakılmış olabilir, alanı doldurun.
- **Değişiklik görünmüyor.** Sekmede **Ayarları Kaydet** ya da **Firmayı Kaydet** basılmadan sayfa değiştirildiyse değişiklik kaydedilmemiştir; yeniden girip kaydedin.

## İlgili kararlar

- Kasa farkı onay eşiği ve kasa tutarlarının yazımı için [Kurallar](../kurallar.md) belgesine bakın.
- Kararların kaydı [KARARLAR.md](../KARARLAR.md) dosyasındadır.
