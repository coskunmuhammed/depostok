# Mobil sayım

Menü: **Mobil Terminal** → **Sayım** · Adres: `/mobile/count` · Yetki: `COUNT_SCAN`

## Ne işe yarar

Bir sayım oturumunun rafını telefonla sayar. Raf açılır, ürünler barkodla okutulur ve her okutma sunucudaki raf taslağına yazılır. Raf **Rafı Kaydet** ile kaydedilince okutmalar oturumun o raftaki satırlarına eklenir. Stok bu ekranda değişmez; oturum masaüstünde tamamlanıp onaylandığında düzelir. Ayrıntılı oturum akışı için [sayım](sayim.md) sayfasına bakın.

![Mobil sayım ekranı](ekran/mobil-sayim.png)

Seed verisinde devam eden bir sayım yoktur; ekran **Devam eden sayım yok** der ve sayım ekranına bağlantı verir.

## Hangi yetki neyi açar

| İşlem | Yetki |
| --- | --- |
| Devam eden oturumları listelemek | `COUNT_SCAN` |
| Raf açmak (sayım taslağı oluşturmak) | `COUNT_SCAN` |
| Okutmak, **Geri Al** ve taslak listesini görmek | `STOCK_VIEW` |
| **Rafı Kaydet** | `COUNT_SCAN` |

Varsayılan rollerde **Yönetici**, **Mağaza müdürü**, **Depo personeli**, **Satış personeli** ve **Sayım personeli** `COUNT_SCAN` taşır. Sayım oturumu açmak ve onaylamak bu ekranın işi değildir; masaüstü [sayım](sayim.md) ekranından yapılır.

## Adım adım kullanım

1. **Oturum seçin** alanından devam eden oturumu seçin. Yalnızca **Sayılıyor** durumundaki oturumlar listelenir.
2. **Raf** alanına sayılacak rafın barkodunu okutun ya da raf kodunu yazın.
3. **Rafı Aç**'a basın. Bu raf için bir sayım taslağı oluşur.
4. Ürünün barkodunu okutun ya da yazıp Enter'a basın. Okutulan ürün listeye eklenir; her okutma sunucuya kaydedilir.
5. Yanlış okuttuysanız **Geri Al**'a basın: son okutma geri alınır.
6. Raftaki her ürün okutulunca **Rafı Kaydet**'e basın. *'… rafındaki n okutma … sayımına işlendi.'* mesajı çıkar. Raf bu noktada taslak olmaktan çıkar: **Bekleyen Taslaklar** listesinden düşer ve okutmalar oturumun o raftaki satırlarında görünür.
7. Başka bir raf sayacaksanız **Rafı Değiştir**'e basın ve 2–3. adımları tekrarlayın.

**Rafı Değiştir** kaydetmeden çıkarsa okutmalar kaybolmaz: raf açık taslak olarak kalır ve aynı rafı yeniden açtığınızda kaldığınız yerden devam edersiniz. Ekranın yalnızca görünümü sıfırlanır; uyarı kaydedilmemiş okutmaları söyler.

Rafı Kaydet her satırın beklenen adedini kaydetme anındaki raf stoğuyla değiştirir; oturum açılışındaki değeri korumaz. Oturum listesinde olmayan ürün için yeni satır açılır. Bu nedenle telefonda kaydedilen raflarda sayım sırasındaki satış ya da transfer onayda fark olarak sayılmaz.

Kaydedilen okutmalar toplanır: aynı raf iki kez ya da iki kişi tarafından kaydedilirse sayılanlar eklenir. Masaüstü sayım ekranında bir satıra yazılan miktar ise o satırın toplamının yerine geçer.

**Kör sayım** düğmesi bu ekranda yalnızca bu cihazda, toplamları ve beklenen sayıları gizler; oturumun kendi kör sayım ayarını değiştirmez.

## Sık hatalar

- **"Önce sayım oturumunu seçin."** Rafı açmadan önce oturum seçilmelidir.
- **"… sayımı devam etmiyor; okutma yapılamaz."** Oturum artık sayılıyor durumunda değil; masaüstünden kontrol edin.
- **"'…' barkodlu ürün bulunamadı."** Okutulan kod ürün ya da varyant barkodu değil. Barkodu kontrol edin.
- **"Taslakta sayıma işlenecek okutma yok."** Raf kaydedilecek okutma içermiyor; önce okutun.
- **Stok değişmedi.** Bu ekranda stok değişmez; düzeltme masaüstünde oturum onaylanınca yapılır.
- **Raf kaydedildi ama sayım tamamlanmadı.** **Rafı Kaydet** yalnızca o rafın satırlarını ekler; oturumu masaüstünden tamamlayın.

## Bilinen sorunlar

- Okutmalar hemen sunucuya yazıldığı için ağ kesilirse o okutma kaydedilmez; ekranda tekrar okutun.
