# Denetim Kayıtları

**Menü:** Yok (ana sayfadan açılır) · **Adres:** `/audit-logs` · [İçindekiler](README.md)

![Denetim kayıtları ekranı](ekran/denetim-kayitlari.png)

## Ne işe yarar

Denetim kayıtları, mağazada yapılan önemli işlemlerin zaman sırasıyla tutulduğu listedir: kim, ne zaman, hangi işlemi yaptı. Stok hareketi, satın alma, fatura, fiyat ve kasa işlemleri burada görünür. Kayıtlar değiştirilemez; ekranda **Kayıt bütünlüğü** kartı bunu gösterir.

Sayfa menüde yer almaz. Ana sayfadaki **Operasyon Aktivite Akışı** kartının sağ üstündeki **Tümü** bağlantısıyla ya da her sayfanın altındaki **Yönetim & Destek** bölümündeki **Denetim Kayıtları** bağlantısıyla açılır.

## Hangi yetki açar

| Ne yapılır | Yetki | Kimde açık |
| --- | --- | --- |
| Denetim kayıtlarını görmek ve CSV olarak dışa aktarmak | Denetim kayıtlarını görme (`AUDIT_LOG_VIEW`) | Yönetici, Mağaza müdürü |

Yönetici bu yetkiyi Rol yetkileri ekranında **Rapor ve sistem** bölümünden bir role verir ya da rolden kaldırır. Kaldırınca o roldeki kullanıcı listeyi bir sonraki açışında göremez; verince Raporlar yetkisi olmayan bir rol de listeyi görür.

## Adım adım kullanım

1. Ana sayfaya gidin (**Genel Bakış**).
2. **Operasyon Aktivite Akışı** kartında **Tümü**'ye basın.
3. Üstteki kartlarda toplam kayıt sayısını ve **Son işlem zamanı** bilgisini görün.
4. İşlem tipine göre süzmek için **Tüm İşlem Tipleri** listesini açın ve bir tip seçin.
5. Listedeki her satırda işlemi yapan kullanıcı, işlem tipi ve zaman yazar. Kullanıcı adı yoksa satır **Sistem / Otomatik** olarak görünür; bu satır bir kullanıcı değil sistemin kendi işlemidir.
6. Kayıtları dosyaya almak için **CSV Dışa Aktar**'a basın.

## Sık hatalar

- **Liste boş, «Kayıt Bulunamadı» yazıyor ve toplam kayıt 0 görünüyor.** Hesabın rolünde **Denetim kayıtlarını görme** yetkisi yoktur; sayfa ayrı bir yetki iletisi göstermez. Varsayılan rollerde kasiyer, satış personeli, depo personeli ve sayım personeli bu listeyi göremez. Yönetici yetkiyi Rol yetkileri ekranından verebilir.
- **Aradığınız işlem listede yok.** Süzgeçte başka bir işlem tipi seçili olabilir. **Tüm İşlem Tipleri** seçin.

## İlgili kararlar

- Denetim kaydı ve rapor yetkisinin ayrımı için [Roller ve yetkiler](../roller.md) belgesine bakın: liste `AUDIT_LOG_VIEW` ile açılır, Raporları görme (`REPORT_VIEW`) yalnız menüdeki Raporlar bağlantısını etkiler.
- Kararların kaydı [KARARLAR.md](../KARARLAR.md) dosyasındadır.
