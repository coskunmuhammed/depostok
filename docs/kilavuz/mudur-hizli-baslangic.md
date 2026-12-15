# Mağaza müdürü için hızlı başlangıç

**Menü:** Yok (bu sayfa bir rehberdir) · [İçindekiler](README.md)

Bu sayfa mağaza müdürünün ilk hafta bakacağı ekranları ve sık yaptığı işleri sıralar. Ayrıntı için her ekranın kendi sayfasına bağlantı verilmiştir.

## Hangi ekranları görürsünüz

Mağaza müdürü rolünün varsayılan yetkileriyle açılan başlıca ekranlar şunlardır; kasa ve stok ekranlarının tamamı için [Roller ve yetkiler](../roller.md) belgesine bakın:

| Ekran | Ne için | Sayfa |
| --- | --- | --- |
| Genel Bakış | Günün özeti ve uyarılar | [Genel Bakış](genel-bakis.md) |
| Kasa ve Kasa Paneli | Satış ve kasa işlemleri | Kasa kılavuzu |
| Tedarikçiler | Tedarikçi kayıtları | [Tedarikçiler](tedarikciler.md) |
| Faturalar | Fark onayı ve reddi | [Faturalar](faturalar.md) |
| Raporlar | Stok raporu ve CSV | [Raporlar](raporlar.md) |
| Bildirimler | Sistem bildirimleri | [Bildirimler](bildirimler.md) |
| Kullanıcılar | Kullanıcı listesi (değiştirme yok) | [Kullanıcılar ve Rol yetkileri](kullanicilar-ve-roller.md) |

Müdürün yetkisi olmayan ekranlar **Satın Alma**, **Tedarikçi İadeleri** ve **Ayarlar**dır. Bunlar yöneticinin yetkisindedir; menüde bağlantıları görünebilir, ama açılınca yetki iletisi çıkar. **Bilinen durum:** Menü yalnız Genel Bakış ekranında yetkiye göre süzülür; diğer ekranlarda bağlantı herkese görünür. Yetkisi olmayan kullanıcı ekranı açınca «Bu işlem için '…' yetkisi gereklidir.» iletisini görür. Ürün eksiği DEPO-189'da izlenir.

Menüde olmayan **Perakende paneli** (`/retail-dashboard`) müdüre açıktır; adresi doğrudan yazın. Ayrıntı için [Perakende paneli](perakende-paneli.md) sayfasına bakın.

## İlk hafta yapılacaklar

1. **Genel Bakış**'ta kritik stok ve stoksuz varyant kartlarına bakın. Sayı sıfırdan büyükse **İncele** ya da **Görüntüle** ile listeye gidin.
2. **Tedarikçiler** ekranında tedarikçi kayıtlarını kontrol edin. Yeni tedarikçi için **Yeni Tedarikçi Ekle**'yi kullanın.
3. **Faturalar** ekranında fark onayı bekleyen kayıtlara bakın. Farkı onaylamak ya da reddetmek için gerekçe yazmanız gerekir.
4. **Bildirimler** ekranında okunmamış bildirimleri inceleyin.
5. **Raporlar** ekranında **Stok & Değerleme** sekmesinden stok özetini alın.

## Sık yapılan işler

- **Fatura fark onayı:** Faturalar ekranında uyuşmazlığa basın, gerekçe yazın, **Farkı onayla** ya da **Reddet** deyin. Fatura kaydetme ve eşleştirme yetkisi müdürde yoktur; bu işi yönetici yapar.
- **Stok raporu:** Raporlar → Stok & Değerleme → **Stok Değerleme CSV İndir**.
- **Denetim kayıtları:** Genel Bakış'taki Operasyon Aktivite Akışı kartında **Tümü**'ye basın. Ayrıntı için [Denetim Kayıtları](denetim-kayitlari.md) sayfasına bakın.

## Yapamadıklarınız

- Satın alma siparişi oluşturmak ve onaylamak (yönetici).
- Tedarikçi iadesi oluşturmak (yönetici).
- Ayarları değiştirmek (yönetici).
- Kullanıcı eklemek, rol yetkilerini değiştirmek ve PIN atamak (yönetici).
- Fatura kaydetmek ve eşleştirmek (yönetici); müdür yalnız fark onayı ve reddi yapar.

## Sık hatalar

- **Satın Alma ekranı işlem yapmaz.** Müdürün bu yetkisi yoktur; sipariş için yöneticiden isteyin.
- **Fatura kaydedilemiyor.** Müdür fatura kaydedemez ve yeniden eşleştiremez; yalnız fark onayı ya da reddi yapar.
- **Kullanıcı düzenlenemiyor.** Müdür kullanıcı listesini görür ama değiştiremez.

## İlgili kararlar

- Müdür rolünün yetkileri için [Roller ve yetkiler](../roller.md) belgesine bakın.
- Kararların kaydı [KARARLAR.md](../KARARLAR.md) dosyasındadır.
