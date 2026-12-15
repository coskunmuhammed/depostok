# Denetim Kayıtları

**Menü:** Yok (ana sayfadan açılır) · **Adres:** `/audit-logs` · [İçindekiler](README.md)

![Denetim kayıtları ekranı](ekran/denetim-kayitlari.png)

## Ne işe yarar

Denetim kayıtları, mağazada yapılan önemli işlemlerin zaman sırasıyla tutulduğu listedir: kim, ne zaman, hangi işlemi yaptı. Stok hareketi, satın alma, fatura, fiyat ve kasa işlemleri burada görünür. Kayıtlar değiştirilemez; ekranda **Kayıt bütünlüğü** kartı bunu gösterir.

Sayfa menüde yer almaz. Ana sayfadaki **Operasyon Aktivite Akışı** kartının sağ üstündeki **Tümü** bağlantısıyla ya da her sayfanın altındaki **Yönetim & Destek** bölümündeki **Denetim Kayıtları** bağlantısıyla açılır.

## Hangi yetki açar

| Ne yapılır | Yetki | Kimde açık |
| --- | --- | --- |
| Denetim kayıtlarını görmek ve CSV olarak dışa aktarmak | Raporları görme (`REPORT_VIEW`) | Yönetici, Mağaza müdürü |

Rol yetkileri ekranında **Denetim kayıtlarını görme** (`AUDIT_LOG_VIEW`) diye bir yetki de listelenir, ama kayıt listesini açan sunucu isteği bu yetkiye bakmaz; `REPORT_VIEW` ister. Bu yüzden bu yetkiyi kapatmak denetim kayıtlarını gizlemez. Ayrıntı için aşağıdaki **Sık hatalar** bölümüne bakın.

## Adım adım kullanım

1. Ana sayfaya gidin (**Genel Bakış**).
2. **Operasyon Aktivite Akışı** kartında **Tümü**'ye basın.
3. Üstteki kartlarda toplam kayıt sayısını ve **Son işlem zamanı** bilgisini görün.
4. İşlem tipine göre süzmek için **Tüm İşlem Tipleri** listesini açın ve bir tip seçin.
5. Listedeki her satırda işlemi yapan kullanıcı, işlem tipi ve zaman yazar. Kullanıcı adı yoksa satır **Sistem / Otomatik** olarak görünür; bu satır bir kullanıcı değil sistemin kendi işlemidir.
6. Kayıtları dosyaya almak için **CSV Dışa Aktar**'a basın.

## Sık hatalar

- **Kayıt listesi açılmıyor, «yetkiniz yok» benzeri bir hata çıkıyor.** Hesabın rolünde **Raporları görme** yetkisi yoktur. Kasiyer ve satış personeli bu sayfayı göremez; yönetici ya da mağaza müdürü ile çalışın.
- **Rol yetkileri ekranında «Denetim kayıtlarını görme» kapatıldı, ama kayıtlar hâlâ görünüyor.** Bu bir ürün eksiğidir: liste `REPORT_VIEW` ile açılır, `AUDIT_LOG_VIEW` etkisizdir. Listeyi kısıtlamanın yolu **Raporları görme** (`REPORT_VIEW`) yetkisini kapatmaktır; bu yetki Raporlar bağlantısını da etkiler.
- **Aradığınız işlem listede yok.** Süzgeçte başka bir işlem tipi seçili olabilir. **Tüm İşlem Tipleri** seçin.

## İlgili kararlar

- Denetim kaydı ve rapor yetkisinin ayrımı için [Roller ve yetkiler](../roller.md) belgesine bakın.
- Kararların kaydı [KARARLAR.md](../KARARLAR.md) dosyasındadır.
