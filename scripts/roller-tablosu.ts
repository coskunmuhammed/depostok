// Varsayılan rol yetki tablosunu koddan üretir. Kaynak: src/lib/permissions.ts (kodlar ve
// varsayılan roller) ve src/lib/permission-labels.ts (rol ve yetki adları). Çıktı docs/roller.md
// içinde iki işaret arasına yazılır; test/roller-tablosu.test.ts tablo koddan saparsa kırılır.
import { PERMISSIONS, DEFAULT_ROLE_PERMISSIONS, type PermissionCode } from '../src/lib/permissions';
import { PERMISSION_LABELS, ROLE_LABELS } from '../src/lib/permission-labels';

export const BASLANGIC_ISARETI = '<!-- roller-tablosu:baslangic -->';
export const BITIS_ISARETI = '<!-- roller-tablosu:bitis -->';

export function renderRollerTablosu(): string {
  const roller = Object.keys(ROLE_LABELS);
  const varsayilanRoller = Object.keys(DEFAULT_ROLE_PERMISSIONS);
  const eksik = roller.filter((r) => !varsayilanRoller.includes(r));
  const fazla = varsayilanRoller.filter((r) => !roller.includes(r));
  if (eksik.length > 0 || fazla.length > 0) {
    throw new Error(
      `ROLE_LABELS ile DEFAULT_ROLE_PERMISSIONS aynı roller değil (eksik: ${eksik.join(', ') || '-'}, fazla: ${fazla.join(', ') || '-'}).`,
    );
  }

  const kodlar = Object.keys(PERMISSIONS) as PermissionCode[];
  const sutunlar = roller.map((r) => ROLE_LABELS[r]);
  const satirlar: string[] = [];

  satirlar.push(`| Yetki kodu | Bölüm | Yetki | ${sutunlar.join(' | ')} |`);
  satirlar.push(`| --- | --- | --- | ${sutunlar.map(() => ':---:').join(' | ')} |`);
  for (const kod of kodlar) {
    const etiket = PERMISSION_LABELS[kod];
    const bolum = etiket ? etiket[0] : '—';
    const ad = etiket ? etiket[1] : 'Arayüzde yok; hiçbir kontrol okumuyor';
    const hucreler = roller.map((r) => (DEFAULT_ROLE_PERMISSIONS[r] ?? []).includes(kod) ? '✓' : '');
    satirlar.push(`| \`${kod}\` | ${bolum} | ${ad} | ${hucreler.join(' | ')} |`);
  }

  satirlar.push('');
  satirlar.push('| Rol | Yetki sayısı |');
  satirlar.push('| --- | ---: |');
  for (const r of roller) {
    satirlar.push(`| ${ROLE_LABELS[r]} | ${(DEFAULT_ROLE_PERMISSIONS[r] ?? []).length} |`);
  }
  satirlar.push(`| Toplam yetki kodu | ${kodlar.length} |`);

  return satirlar.join('\n');
}
