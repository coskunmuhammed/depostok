# Kararlar

Ürün davranışını belirleyen seçimler, tarihleri ve gerekçeleriyle.

## Akıllı stok uyarıları

| Tarih | Seçim | Gerekçe |
| --- | --- | --- |
| 13.12.2026 | Stok öneri motorunun kritik stok ve yeniden sipariş uyarıları bildirim olarak kaydedilir. | Ekrandaki uyarı kutusu anlık hesaplanır ve kayıt bırakmaz; bildirim okundu bilgisi taşır ve bildirim merkezinde kalır. |
| 13.12.2026 | Yeniden sipariş uyarısı kuralı eklendi: stok ve açık sipariş toplamı yeniden sipariş noktasında veya altındaysa. | Motor bu uyarı türünü tanımlıyor ama hiç üretmiyordu; yeterli sipariş verilmiş ürün için uyarı çıkmaz. |
| 13.12.2026 | Stok düzelince bildirim yeniden açılır; her yeni düşüş bir kez bildirilir. | Anahtar kalıcı olsaydı motor bir varyant için ilk dönemden sonra susardı. |
| 13.12.2026 | Önerilen miktar, toplamı yeniden sipariş noktasının bir haftalık çıkış üstüne çıkarır. | Önceki hesap çoğu zaman miktar vermiyor ya da uyarıyı kapatmaya yetmiyordu. |
| 13.12.2026 | Depodan mağazaya taşıma satış hızına katılmaz; satış, tedarikçi iadesi ve imha sayılır. | Taşınan ürün mağazada satılınca ikinci kez sayılıyor, satış hızı yaklaşık iki kat görünüyordu. Stok ekranındaki adet/gün ve tükenme süresi de buna göre değişir. |
