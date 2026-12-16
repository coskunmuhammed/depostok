// Kılavuz örnek verisinin ürünleri. Yükleyici (kilavuz-veri.ts) bu ürünleri uygulamanın ürün servisiyle açar;
// ekran betiği (kilavuz-ekran.ts) kasa sepetine okutulacak barkodları aynı önek ve aynı üç ürün üzerinden seçer.
// İki betik bu listeyi ve öneki tek yerden okur; biri değişirse öteki sepet barkodunu bulamaz.
export const ORNEK_SKU_ONEKI = 'KLV-';

export const ORNEK_MARKA_ADI = 'Kıyı Export Collection';
export const ORNEK_KATEGORILER = [
  { kod: 'KLV-GOMLEK', ad: 'Gömlek' },
  { kod: 'KLV-TISORT', ad: 'Tişört ve Polo' },
  { kod: 'KLV-AKSESUAR', ad: 'Aksesuar' },
  { kod: 'KLV-CORAP', ad: 'Çorap' },
] as const;

// Kasa sepetine giren ürünler listenin ilk üçüdür; dördüncü ürün yalnız düşük stok uyarısı içindir.
export const ORNEK_URUNLER = [
  { ad: 'Keten Gömlek', kod: 'GOMLEK-001', kategoriKodu: 'KLV-GOMLEK', renk: 'Lacivert', beden: 'M', alisFiyati: 320, satisFiyati: 749.9 },
  { ad: 'Pamuklu Polo Tişört', kod: 'TISORT-001', kategoriKodu: 'KLV-TISORT', renk: 'Beyaz', beden: 'L', alisFiyati: 180, satisFiyati: 399.9 },
  { ad: 'Deri Kemer', kod: 'KEMER-001', kategoriKodu: 'KLV-AKSESUAR', renk: 'Siyah', beden: '95', alisFiyati: 210, satisFiyati: 549 },
  { ad: 'Pamuklu Çorap', kod: 'CORAP-001', kategoriKodu: 'KLV-CORAP', renk: 'Gri', beden: '42', alisFiyati: 45, satisFiyati: 129.9 },
] as const;

export const ORNEK_SEPET_URUNLERI = ORNEK_URUNLER.slice(0, 3);
export const ORNEK_SEPET_SKULARI = ORNEK_SEPET_URUNLERI.map((u) => ornekUrunKodu(u.kod));

// Düşük stok uyarısı için bu ürünün ana depo rafında kritik seviyenin (5) altında stoku olur.
export const DUSUK_STOKLU_KOD = 'CORAP-001';
export const DUSUK_STOK_ADEDI = 3;

export function ornekUrunKodu(kod: string): string {
  return `${ORNEK_SKU_ONEKI}${kod}`;
}
