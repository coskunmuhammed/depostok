# Mobil Terminal

Menü: **Mobil Terminal** · Adres: `/mobile` · Ekran için ayrı yetki yoktur; her işlem kendi yetkisini ister.

## Ne işe yarar

Telefon ya da el terminali tarayıcısında çalışan depo ekranlarının giriş sayfasıdır. Kartlar, depo işlerinin ekranlarına açılır. Bu kılavuzda beş ekran anlatılır; her biri kendi sayfasındadır:

| Ekran | Adres | Sayfa |
| --- | --- | --- |
| Mal Kabul | `/mobile/receive` | [Mobil mal kabul](mobil-mal-kabul.md) |
| Transfer | `/mobile/transfer` | [Mobil raf transferi](mobil-raf-transferi.md) |
| Sayım | `/mobile/count` | [Mobil sayım](mobil-sayim.md) |
| Bekleyen Taslaklar | `/mobile/drafts` | [Mobil bekleyen taslaklar](mobil-bekleyen-taslaklar.md) |
| Ürün Sorgula | `/mobile/lookup` | [Mobil ürün sorgu](mobil-urun-sorgu.md) |

![Mobil terminal giriş ekranının seed verisiyle görünümü](ekran/mobil-terminal.png)

Giriş ekranındaki **Etiket Basımı** kartı [Barkod ve Etiket](barkod-ve-etiket.md) ekranına, **Raf Sorgula** kartı ürün sorgu ekranına gider. **Senkronizasyon** kartı bu sürümde bir işlem yapmaz.

## Hangi yetki neyi açar

Giriş sayfasının kendi yetkisi yoktur. Kartların açtığı ekranlar kendi yetkisini ister; ayrıntı her sayfanın başındadır. Yetkisi olmayan bir kart açılır ama işlemde sunucu hata verir.

## Adım adım kullanım

1. Telefonun ya da el terminalinin tarayıcısında panelin adresini açın ve giriş yapın.
2. Kenar çubuğundaki **Mobil Terminal**'i seçin ya da doğrudan `/mobile` adresini açın.
3. İşinize uygun kartı seçin. Her ekranın kendi sayfasındaki adımları izleyin.
4. İşiniz bitince tarayıcının geri düğmesiyle bu sayfaya dönün.

## Sık hatalar

- **Ekran açılıyor ama işlem "yetkiniz yok" diyor.** Kart açılır, işlem yetki ister. Yetkiniz için rolünüzü yöneticinize sorun ([roller](../roller.md)).
- **"İstek başarısız oldu (HTTP …)"** Sunucuya ulaşılamadı ya da işlem reddedildi. Bağlantıyı kontrol edip yeniden deneyin.
- **Çevrimdışı çalışmaz.** Ekran okutulanları telefonda saklamaz; ağ kesilirse işlem kaydedilmez. İnternet olmadan mal kabul, transfer ya da sayım yapmayın.
- **Giriş ekranındaki durum kutusu** yalnızca tarayıcının bağlantı durumunu gösterir. **Son eşitleme** saati sayfanın açıldığı anı gösterir; sunucu eşitlemesi değildir.

## Bilinen sorunlar

- **Senkronizasyon kartı bir işlem yapmaz.** Bağlantı yoktur; bu kartı kullanmayın.
- **Bekleyen Taslaklar** kartının açıklaması "çevrimdışı yapılan işler" der; ama çevrimdışı kayıt yoktur. Listede yalnızca sunucuya kaydedilmiş, henüz işlenmemiş sayım taslakları görünür.
- **Raf Sorgula** kartı ürün sorgu ekranını açar; raf bazlı ayrı bir ekran yoktur.
- **El terminalindeki hata mesajları** çoğunlukla Türkçedir; sunucudan gelen bazı mesajlar İngilizce ya da teknik olabilir.

## Kurallar

- **Raf transferi (`/mobile/transfer`):** kaynak raf, ürün ve adet, sonra hedef raf okutulur; onayda stok hareketi yazılır ve ekran hareket numarasını gösterir. Raf barkoduyla ya da koduyla bulunur (büyük-küçük harf fark etmez); aynı raf kodu birden çok depoda varsa rafın barkodu okutulmalıdır. Ürün barkoduyla ya da varyant stok koduyla bulunur. Hareket türü depoların türünden gelir (depodan mağazaya, mağazadan depoya ya da raflar arası); masaüstü transfer sihirbazı da aynı kuralı kullanır. Aynı onay yeniden gönderilirse stok bir kez taşınır. `STOCK_TRANSFER` yetkisi gerekir.
- **Sayım (`/mobile/count`):** devam eden bir sayım oturumu ve o oturumun deposundan bir raf seçilir, sonra ürünler okutulur. Her okutma sunucudaki raf taslağına yazılır; tanınmayan barkod reddedilir. **Geri Al** sunucudaki son okutmayı geri alır. **Rafı Kaydet** okutmaları oturumun o raftaki satırlarına ekler: sayılan miktar okutma kadar artar, satırın beklenen miktarı kaydetme anındaki raf stoğu olur, oturum listesinde olmayan ürün için yeni satır açılır. Stok, sayım masaüstünde tamamlanıp onaylandığında düzelir. Kaydedilmemiş raf, aynı kişi aynı rafı yeniden açtığında kaldığı yerden sürer. Okutma ve kaydetme `COUNT_SCAN` yetkisi ister.
- Kaydedilen okutmalar toplanır: aynı raf iki kez ya da iki kişi tarafından kaydedilirse sayılanlar eklenir. Masaüstü sayım ekranında bir satıra yazılan miktar ise o satırın toplamının yerine geçer.
- **Bekleyen taslaklar (`/mobile/drafts`):** kaydedilmemiş sayım taslağı buradan da sayıma işlenir. Bir sayım oturumuna bağlı olmayan eski sayım taslakları işlenemez; silinip Mobil Sayım ekranında yeniden okutulur. Oturumu artık devam etmeyen taslak işlenmez ve listede kalır.
