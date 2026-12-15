// Intent: DEPO-165 şartnamesi — rol tablosu koddan üretilir; tablo koddan saparsa bir test kırılır.
// Fixture: gerçek docs/roller.md ve gerçek kaynak dosyaları; kopya veri yok.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BASLANGIC_ISARETI, BITIS_ISARETI, renderRollerTablosu } from '../scripts/roller-tablosu';

const belge = fs.readFileSync(path.resolve(process.cwd(), 'docs', 'roller.md'), 'utf8');

function belgedekiTablo(): string {
  const bas = belge.indexOf(BASLANGIC_ISARETI);
  const son = belge.indexOf(BITIS_ISARETI);
  if (bas === -1 || son === -1) return '';
  return belge.slice(bas + BASLANGIC_ISARETI.length, son).trim();
}

describe('docs/roller.md rol tablosu', () => {
  it('koddan üretilen tabloyla birebir aynı', () => {
    expect(belgedekiTablo()).toBe(renderRollerTablosu().trim());
  });
});
