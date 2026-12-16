# Sayım

Menü: **Sayım** · Adres: `/counts` · Ekranı açan yetki: `COUNT_SCAN`

## Ne işe yarar

Bir deponun fiziksel stokunu sayar ve sistemdeki adetle farkı onaylayarak düzeltir. Bir **sayım oturumu** bir depoyu kapsar. Oturum açılınca o depodaki her rafın o anki adedi "beklenen" olarak kaydedilir; sayan kişi gerçek adedi girer; oturum tamamlanınca fark listesi onaya gider. Onay, farkların tümü için tek bir **Sayım Düzeltmesi** stok hareketi yazar. Telefondan sayım için [el terminali sayım](mobil-sayim.md) ekranı vardır.

![Stok Sayım Oturumları ekranının seed verisiyle görünümü](ekran/sayim.png)

Seed verisinde açık bir sayım yoktur; liste **Kayıt Bulunamadı** gösterir.

## Hangi yetki neyi açar

| İşlem | Yetki |
| --- | --- |
| Oturum listesini ve oturumu görmek, miktar girmek, **Kaydet** ve **Sayımı Tamamla** | `COUNT_SCAN` |
| **Yeni Sayım Başlat** | `COUNT_CREATE` |
| **Sayım Farklarını Onayla & Düzelt** | `COUNT_APPROVE` |

Varsayılan rollerde **Yönetici** ve **Mağaza müdürü** üç yetkinin üçünü de taşır. **Depo personeli**, **Satış personeli** ve **Sayım personeli** sayım okutabilir ama sayım açamaz ya da onaylayamaz. Bu rollerde **Yeni Sayım Başlat** düğmesi yine görünür; onay bekleyen bir oturumda **Sayım Farklarını Onayla & Düzelt** düğmesi de görünür. İki düğmeye basılınca istek sunucuda `403` ile reddedilir.

## Adım adım kullanım

1. **Yeni Sayım Başlat**'a basın.
2. **Depo** seçin.
3. **Kör sayım** kutusu varsayılan olarak işaretlidir: sayım bitene kadar beklenen adetler ve fark gizlenir ve sayan kişi tahmin etmeden sayar. Kapatmak için kutuyu boşaltın.
4. Not yazıp **Sayımı Başlat**'a basın. Oturum **Sayılıyor** durumunda açılır ve listede **Miktar Gir** düğmesi çıkar.
5. **Miktar Gir**'e basın. Her satırda sayılan adedi yazın. Ara vermek için **Kaydet** ile girilenleri saklayın; kapatıp sonra devam edebilirsiniz.
6. Her satır sayılınca **Sayımı Tamamla**'ya basın. Oturum **Onay Bekliyor** durumuna geçer.
7. Liste satırında **Fark İncele & Onayla**'ya basın. Farkları kontrol edin ve **Sayım Farklarını Onayla & Düzelt**'e basın.

Onayla birlikte sıfırdan farklı farkların tümü için tek bir **Sayım Düzeltmesi** stok hareketi yazılır. Oturum **Onaylandı** durumuna geçer ve liste yenilenir.

## Sık hatalar

- **"… satır henüz sayılmadı. Boş rafa 0 girin."** Sayımı tamamlamak için her satır bir adet almalıdır. Raf boşsa 0 yazın.
- **Beklenen adetler görünmüyor.** Kör sayım açıksa beklenen adetler ve fark sayım bitene kadar gizlidir. Herkesin beklenen adedi görmesi gerekiyorsa sayımı kör sayım kapalı açın.
- **Onay düğmesi görünmüyor.** Oturum **Onay Bekliyor** durumunda değilse onay düğmesi çıkmaz; önce **Sayımı Tamamla**'yı yapın.
- **Sayım sırasında stok değişti.** Masaüstünde girilen miktarlarda oturum açılırken alınan beklenen adetler sabit kalır. Sayım sürerken aynı raftan satış, transfer ya da düzeltme yapılırsa onay bu hareketleri de fark sayar. Telefondan kaydedilen raflarda bu geçerli değildir; orada beklenen adet kaydetme anındaki raf stoğudur. Sayımı, o raflardan hareket olmayan bir saatte yapın.
- **Onaylanmış oturum tekrar onaylanmıyor.** Bu bilerek engellenir: düzeltme bir kez yazılır.

## Bilinen sorunlar

- **Sayım sırasındaki hareketler düzeltmeye yansır.** Yukarıdaki uyarı bir kullanım önerisi değil, kodun bugünkü davranışıdır. Düzelene kadar sayımı hareket olmayan bir zamanda yapın.
- **Sayımı açan kişi aynı sayımı onaylayabilir.** Sistem açan ve onaylayan kişinin farklı olmasını zorunlu kılmaz. Yönetici ve müdür rolleri iki yetkiyi birlikte taşıdığı için bu iki rolde tek kişi bir sayımı hem açıp hem onaylayabilir.
- **Onay, farkın küçük olmasına bakmaz.** 1 adetlik fark da düzeltilir.

## İlgili kararlar

- [Stok bildirimleri](../KARARLAR.md#stok-bildirimleri): sayım ve satış hızlarının stok uyarılarına etkisi.
- [Mobil sayım](../KARARLAR.md#mobil-sayım): telefondan girilen sayımın bir oturuma nasıl işlendiği.
