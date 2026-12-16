// Kılavuz örnek verisinin ürünleri. Yükleyici (kilavuz-veri.ts) bu ürünleri uygulamanın ürün servisiyle açar;
// ekran betiği (kilavuz-ekran.ts) kasa sepetine okutulacak barkodları aynı önek üzerinden seçer. İki betik bu
// listeyi ve öneki tek yerden okur; biri değişirse öteki sepet barkodunu bulamaz.
export const ORNEK_SKU_ONEKI = 'KLV-';

export const ORNEK_URUNLER = [
  { ad: 'Keten Gömlek', kod: 'GOMLEK-001', renk: 'Lacivert', beden: 'M', alisFiyati: 320, satisFiyati: 749.9 },
  { ad: 'Pamuklu Polo Tişört', kod: 'TISORT-001', renk: 'Beyaz', beden: 'L', alisFiyati: 180, satisFiyati: 399.9 },
  { ad: 'Deri Kemer', kod: 'KEMER-001', renk: 'Kahverengi', beden: '95', alisFiyati: 210, satisFiyati: 549 },
] as const;

export function ornekUrunKodu(kod: string): string {
  return `${ORNEK_SKU_ONEKI}${kod}`;
}
