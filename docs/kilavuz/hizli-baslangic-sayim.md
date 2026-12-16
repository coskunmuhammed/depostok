# Hızlı başlangıç: sayım personeli

Bu sayfa sayım personelinin sayım sırasında yapacağı işleri anlatır. Sayımı açmak ve farkları onaylamak bu rolün işi değildir; onları yöneticiniz ya da mağaza müdürü yapar.

**Varsayılan rol:** Sayım personeli (`COUNT_STAFF`). Bu rolde ürün ve stok görüntüleme ile sayım okutma (`COUNT_SCAN`) yetkileri vardır.

## Telefonda sayım

1. **Mobil Terminal** ekranından **Sayım** seçin.
2. Devam eden sayım oturumunu seçin; oturumun deposu ekranda görünür.
3. Rafın barkodunu ya da kodunu girip **Rafı Aç** ile rafı açın.
4. Ürün barkodlarını okutun. Okutmalar sunucudaki raf taslağına yazılır.
5. Hata yaptıysanız **Geri Al** son okutmayı geri alır.
6. Raftaki okutmalar bittiğinde **Rafı Kaydet** ile kaydedin. Sonraki rafa geçmek için **Rafı Değiştir** kullanın.

Ayrıntı: [Mobil sayım](mobil-sayim.md).

## Yarım kalan taslaklar

Raf kaydetmeden çıktıysanız taslak sunucuda kalır. **Bekleyen taslaklar** ekranında taslak ve kayıtlı okutma sayısını görürsünüz; taslağı **Eşitle** ile işleyebilir ya da **Sil** ile kaldırabilirsiniz. Kaldığınız rafa dönmek için Mobil sayım ekranında o rafı yeniden açın.

Ayrıntı: [Mobil bekleyen taslaklar](mobil-bekleyen-taslaklar.md).

## Masaüstü sayım ekranı

Sayım ekranında oturumu ve satırları görebilir, **Kaydet** ve **Sayımı Tamamla** ile miktarları girebilirsiniz; bunlar `COUNT_SCAN` ile açılır. **Sayım Farklarını Onayla & Düzelt** düğmesi bu rolde de görünür, ama basınca istek sunucuda `403` ile reddedilir.

Ayrıntı: [Sayım](sayim.md).

## Sık hatalar

- **Barkod tanınmıyor:** ürün o depoda kayıtlı değil ya da barkodu yok. Okutmayı durdurup yöneticiye bildirin; ürünü kendiniz eklemeyin.
- **Oturum listede yok:** oturum henüz başlatılmamış ya da tamamlanmıştır.
- **Sayım sonrası stok değişmedi:** fark onaylanmadan stok düzelmez. Onay yöneticinin işidir.
