# Hızlı başlangıç: sayım personeli

Bu sayfa sayım personelinin sayım sırasında yapacağı işleri anlatır. Sayımı açmak ve farkları onaylamak bu rolün işi değildir; onları yöneticiniz ya da mağaza müdürü yapar.

**Varsayılan rol:** Sayım personeli (`COUNT_STAFF`). Bu rolde yalnızca sayım okutma (`COUNT_SCAN`) ve ilgili görüntüleme yetkileri vardır.

## Telefonda sayım

1. **Mobil Terminal** ekranından **Sayım** seçin.
2. Size verilen devam eden sayım oturumunu seçin; oturumun deposu ekranda görünür.
3. Rafı açın ve ürünleri okutun. Adet girmeniz gerekiyorsa ekrandaki alana yazın.
4. Raftaki okutmalar bittiğinde **Rafı Kaydet** ile kaydedin.
5. Hata yaptıysanız **Geri Al** son okutmayı geri alır.
6. Sonraki rafa geçin ve aynı adımları tekrarlayın.

Ayrıntı: [Mobil sayım](mobil-sayim.md).

## Yarım kalan taslaklar

Raf kaydetmeden çıktıysanız taslak sunucuda kalır. **Bekleyen taslaklar** ekranından aynı rafa dönüp kaldığınız yerden devam edebilirsiniz.

Ayrıntı: [Mobil bekleyen taslaklar](mobil-bekleyen-taslaklar.md).

## Masaüstü sayım ekranı

Sayım ekranında yalnızca oturumu ve satırları görebilirsiniz; **Kaydet** ve **Sayımı Tamamla** düğmeleri COUNT_SCAN ile açılır. Fark onayı bu rolde yoktur.

Ayrıntı: [Sayım](sayim.md).

## Sık hatalar

- **Barkod tanınmıyor:** ürün o depoda kayıtlı değil ya da barkodu yok. Okutmayı durdurup yöneticiye bildirin; ürünü kendiniz eklemeyin.
- **Oturum listede yok:** oturum henüz başlatılmamış ya da tamamlanmıştır.
- **Sayım sonrası stok değişmedi:** fark onaylanmadan stok düzelmez. Onay yöneticinin işidir.
