# Mobil bekleyen taslaklar

Menü: **Mobil Terminal** → **Bekleyen Taslaklar** · Adres: `/mobile/drafts` · Yetki: `STOCK_VIEW` (taslağı işlemek için ayrıca türüne göre bir yetki)

## Ne işe yarar

Telefondan yapılmış ama henüz stok ya da sayım oturumuna işlenmemiş taslakları listeler. Yalnızca **sizin** taslaklarınız görünür ve yalnızca içinde en az bir okutma olanlar listelenir. Bir taslağı **Eşitle** ile işlersiniz ya da **Sil** ile kaldırırsınız.

![Bekleyen taslaklar ekranı](ekran/mobil-bekleyen-taslaklar.png)

Bugün telefondan oluşan taslaklar yalnızca **sayım** taslağıdır: [Mobil sayım](mobil-sayim.md) ekranında açılan raflar. Mal kabul ve transfer ekranları taslak oluşturmaz; onlar her onayda doğrudan kaydeder.

## Hangi yetki neyi açar

| İşlem | Yetki |
| --- | --- |
| Taslakları listelemek, **Sil** | `STOCK_VIEW` |
| Mal kabul taslağını **Eşitle** (stoğa işle) | `STOCK_RECEIVE` |
| Transfer taslağını **Eşitle** | `STOCK_RECEIVE` |
| Sayım taslağını **Eşitle** (oturuma işle) | `COUNT_SCAN` |

Varsayılan rollerde `STOCK_VIEW` tüm depo rollerinde vardır. `COUNT_SCAN` **Sayım personeli** dahil sayım rollerinde vardır.

## Adım adım kullanım

1. Menüden **Mobil Terminal**'i açın ve **Bekleyen Taslaklar**'a dokunun.
2. Her taslakta tür (**Sayım**), taslak numarası, oluşturulma zamanı ve varsa not görünür.
3. Sayım taslağını oturuma işlemek için **Eşitle**'ye basın. Başarılıysa *'… sayımına işlendi. Stok, sayım onaylanınca düzelir.'* mesajı çıkar ve taslak listeden düşer.
4. Taslağı kaldırmak için **Sil**'e basın. Yalnızca taslağı oluşturan kişi silebilir.

Bir taslak işlenemiyorsa satırın altında taslak numarasıyla birlikte hata yazar; taslak listede kalır.

Bir sayım oturumuna bağlı olmayan eski sayım taslağı işlenemez; taslağı silip raftan yeniden okutun.

## Sık hatalar

- **"Bekleyen Taslak Yok."** Sizin taslağınız yok ya da hepsi işlenmiş. Başka bir kullanıcının taslağı burada görünmez.
- **Taslak listede ama işlenmiyor: "… sayımı devam etmiyor."** Oturum artık sayılıyor durumunda değil. Taslak listede kalır ve işlenmez. Oturumu masaüstünden kontrol edin; oturum kapandıysa taslağı silip raftan yeniden okutun.
- **"Bu taslak zaten sayıma işlenmiş ya da silinmiş."** Taslak daha önce işlenmiş. Listeyi yenileyin.

## Bilinen sorunlar

- Transfer taslağı **Eşitle** ile işlenirse hareket türü her zaman *raflar arası* olarak yazılır; depodan mağazaya ya da mağazadan depoya transfer olsa bile tür buna göre değişmez. Depo arası taşımayı bu yolla yapmayın; [mobil raf transferi](mobil-raf-transferi.md) ekranını kullanın.
- **Eşitle** düğmesine sonuç görünene kadar bir kez basın. Sonuç belirsizse (örneğin ağ kesildiyse) listeyi yenileyip taslağın hâlâ orada olup olmadığına bakın; kontrol etmeden ikinci kez eşitlemeyin.
