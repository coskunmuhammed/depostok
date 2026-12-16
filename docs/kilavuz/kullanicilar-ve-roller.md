# Kullanıcılar ve Rol yetkileri

**Menü:** Kullanıcılar · **Adresler:** `/users` (kullanıcılar), `/users/roles` (Rol yetkileri) · [İçindekiler](README.md)

![Kullanıcı ve Yetki Yönetimi ekranı](ekran/kullanicilar.png)

## Ne işe yarar

**Kullanıcılar** ekranında mağazanın hesapları, her hesabın rolü, erişebildiği depolar, yönetici PIN'i ve durumu görünür. Yönetici yeni kullanıcı ekler ve bir kullanıcıya PIN atar.

**Rol yetkileri** ekranında altı rolün hangi işlemleri yapabileceği işaretlenir. Bir rolün yetkisi değiştiğinde değişiklik bir sonraki istekte geçerli olur ve denetim kaydına yazılır.

Her rolün varsayılan yetkileri, hangi yetkinin hangi ekranı açtığı ve yetki kodları için [Roller ve yetkiler](../roller.md) belgesine bakın. Rol tablosu ve yetki kodları `roller.md` dosyasındadır; o tablo koddan üretilir.

## Hangi yetki açar

| Ne yapılır | Yetki | Kimde açık |
| --- | --- | --- |
| Kullanıcı listesini görmek | Kullanıcıları görme (`USER_VIEW`) | Yönetici, Mağaza müdürü |
| Yeni kullanıcı eklemek | Kullanıcı, PIN ve rol yetkisi yönetimi (`USER_MANAGE`) | Yönetici |
| Rol yetkilerini değiştirmek, yönetici PIN'i atamak ya da kaldırmak | Kullanıcı, PIN ve rol yetkisi yönetimi (`USER_MANAGE`) | Yönetici |

Mağaza müdürü kullanıcı listesini görür ama rol yetkilerini değiştiremez ve PIN atayamaz.

## Adım adım kullanım

### Yeni kullanıcı eklemek

1. **Yeni Kullanıcı Ekle** düğmesine basın.
2. **Ad Soyad**, **E-Posta Adresi** ve **Şifre** alanlarını doldurun; üçü de zorunludur.
3. **Yetki Rolü** seçin. Rol, kullanıcının görebildiği ekranları ve yetkilerini belirler.
4. Kaydedin.

### Rol yetkilerini değiştirmek

![Rol yetkileri ekranı](ekran/rol-yetkileri.png)

1. Sayfanın sağ üstündeki **Rol yetkileri** düğmesine basın ya da adresi `/users/roles` yapın.
2. Üstteki sekmelerden rolü seçin: **Mağaza müdürü**, **Kasiyer**, **Satış personeli**, **Depo personeli**, **Sayım personeli**. Yönetici rolü her yetkiye sahiptir ve değiştirilemez.
3. Yetki kutusunu işaretleyin ya da kaldırın. Listede yalnızca sunucunun denetlediği yetkiler bulunur. Bu yüzden «Kullanıcı ekleme» (`USER_CREATE`) kutusu yoktur; yeni kullanıcı eklemek **Kullanıcı, PIN ve rol yetkisi yönetimi** (`USER_MANAGE`) ister.
4. **Yetkileri Kaydet**'e basın. Rol yetkilerini mağaza yöneticisi belirler.

### Yönetici PIN'i atamak

PIN, kasada yönetici onayı istenen işlemlerde kullanılır. Yalnız **Yönetici** rolündeki ya da **Yönetici onayı verme (PIN)** yetkisi olan kullanıcıya atanabilir.

1. **Kullanıcılar** listesinde ilgili kullanıcının **PIN Ata** bağlantısına basın.
2. **Yeni PIN** ve **Yeni PIN (tekrar)** alanlarına 4 ile 8 arasında rakam girin.
3. **PIN'i Kaydet**'e basın. PIN'i kaldırmak için **PIN'i kaldır** bağlantısını kullanın.

PIN mağazada tekildir: iki kullanıcı aynı PIN'i taşıyamaz. PIN'i kaldırmak o kullanıcının yönetici onayı verme yetkisini kaldırmaz; yetki rolden gelir.

## Sık hatalar

- **«PIN 4-8 rakamdan oluşmalıdır.»** Harf, boşluk ya da 4'ten kısa, 8'den uzun PIN girildi.
- **«PIN yalnızca aktif bir yöneticiye atanabilir.»** Kullanıcı pasif ya da yönetici yetkisi olmayan bir roldedir. Önce rolünü kontrol edin.
- **«Bu PIN kullanılamaz. Başka bir PIN seçin.»** Aynı PIN mağazada başka bir kullanıcıda var.
- **Rol yetkileri değişmiyor.** Rol yetkileri, Kullanıcılar sayfasındaki **Rol yetkileri** düğmesiyle açılır. Mağaza müdüründe rol listesi yüklenmez ve «Bu işlem için 'USER_MANAGE' yetkisi gereklidir.» iletisi açılışta çıkar. Değişikliği yönetici yapar. **Bilinen durum:** Menü yalnız Genel Bakış ekranında yetkiye göre süzülür.
- **Müdür alış fiyatını görmüyor.** Maliyet görme yetkisi (`COST_VIEW`) yeni kurulan mağazada yöneticide ve müdürde açık gelir. Daha önce kurulmuş mağazada müdüre bu yetkiyi yönetici Rol yetkileri ekranından verir.
- **Kasiyer kasaya nakit giriş-çıkışı yapamıyor.** Nakit giriş-çıkış yetkisi yeni kurulan mağazada yöneticide ve müdürde açık gelir; kasiyerde kendiliğinden yoktur. Yönetici bu yetkiyi Rol yetkileri ekranından verebilir.

**Bilinen durum:** Sunucu `USER_CREATE` yetkisini denetlemez; bu yüzden «Kullanıcı ekleme» kutusu Rol yetkileri ekranında listelenmez. Bu yetkiyi daha önce bir rolde işaretlemiş mağazada işaret veritabanında kalır, ama ekranda görünmez ve hiçbir işlemi açmaz. Rol yetkilerini kaydetmek bu işareti silmez.


## Roller ve varsayılan yetkiler

Altı varsayılan rol vardır: **Yönetici**, **Mağaza müdürü**, **Kasiyer**, **Satış personeli**, **Depo personeli**, **Sayım personeli**. Her rolün yetki listesi [Roller ve yetkiler](../roller.md) belgesindedir ve kodla birlikte üretilir.

## İlgili kararlar

- 13 Aralık 2026: yönetici, rollerin yetkilerini ekrandan ekleyip çıkarabilir. Gerekçe: hangi rolün ne yapabileceğine mağazanın yöneticisi karar versin; sonradan eklenen bir yetki kimseye sorulmadan verilmesin.
- 14 Aralık 2026: kasaya nakit giriş-çıkışı yetkisi yeni kurulan mağazada yöneticide ve müdürde açık başlar; diğer rollere «Rol yetkileri» ekranından verilir. Bedeli: kasiyer bu hareketi kendisi kaydedemez.
- 15 Aralık 2026: ürünün alış fiyatını ve çeşidin maliyetini görme yetkisi (Maliyet görme, `COST_VIEW`) yeni kurulan mağazada yöneticide ve müdürde açık başlar; kasiyer, satış personeli, depo personeli ve sayım personeli görmez. Gerekçe: müdürün satın alma, iade ve ikmal formları alış fiyatıyla dolar ve stok değerlemesini maliyetle görür. Bedeli: maliyeti yöneticinin yanında müdür de görür.

Kararların tamamı: [KARARLAR.md](../KARARLAR.md)
