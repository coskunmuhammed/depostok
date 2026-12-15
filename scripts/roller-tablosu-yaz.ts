// docs/roller.md içindeki rol tablosunu koddan yeniden yazar. Çalıştırma:
//   npx ts-node --compiler-options '{"module":"CommonJS"}' scripts/roller-tablosu-yaz.ts
import * as fs from 'node:fs';
import * as path from 'node:path';
import { BASLANGIC_ISARETI, BITIS_ISARETI, renderRollerTablosu } from './roller-tablosu';

const hedef = path.resolve(__dirname, '..', 'docs', 'roller.md');
const metin = fs.readFileSync(hedef, 'utf8');
const bas = metin.indexOf(BASLANGIC_ISARETI);
const son = metin.indexOf(BITIS_ISARETI);
if (bas === -1 || son === -1 || son < bas) {
  throw new Error(`${hedef} içinde ${BASLANGIC_ISARETI} ve ${BITIS_ISARETI} işaretleri bulunmalı.`);
}

const yeni =
  metin.slice(0, bas + BASLANGIC_ISARETI.length) +
  '\n' +
  renderRollerTablosu() +
  '\n' +
  metin.slice(son);

fs.writeFileSync(hedef, yeni);
console.log(`Rol tablosu yazıldı: ${hedef}`);
