// Reads an uploaded CSV or XLSX into named columns. Rows keep their spreadsheet line number so
// an error can be found in the file the person is editing.
import { unzipSync } from 'fflate';
// Not 'read-excel-file/node': that one inflates each entry to its real size, while this one stops at
// the size the zip directory declares, which is what MAX_UNPACKED_BYTES adds up.
import { readSheet } from 'read-excel-file/universal-single-thread';
import { AppError } from '@/lib/errors/app-error';

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_ROWS = 5000;
// A few megabytes of zip can unpack to gigabytes.
const MAX_UNPACKED_BYTES = 50 * 1024 * 1024;

export interface Column<K extends string = string> {
  key: K;
  title: string;
  required?: boolean;
}

export type Cell = string | number;

export interface TableRow<K extends string> {
  line: number;
  values: Record<K, Cell>;
}

/** "Ürün Kodu", "URUN KODU" and "ürün_kodu" name the same column. */
function headerKey(value: unknown): string {
  return String(value ?? '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[^a-z0-9]/g, '');
}

function decode(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Excel on a Turkish Windows saves "CSV" in the Windows code page.
    return new TextDecoder('windows-1254').decode(bytes);
  }
}

export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '');
  const header = source.split(/\r?\n/, 1)[0];
  // Excel writes ";" where the decimal mark is a comma, "," elsewhere.
  const delimiter = [';', '\t', ','].reduce((best, d) =>
    header.split(d).length > header.split(best).length ? d : best
  );

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') cell += source[++i];
      else quoted = false;
    } else if (char === '"' && cell === '') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (quoted) throw new AppError('CSV dosyasında kapanmamış tırnak işareti var.');
  if (cell !== '' || row.length) rows.push([...row, cell]);
  return rows;
}

async function readGrid(bytes: Buffer): Promise<unknown[][]> {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!isZip) {
    // The old binary .xls starts with this signature and would otherwise be read as garbled text.
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf) {
      throw new AppError('Eski .xls biçimi okunamıyor. Excel\'de "Farklı Kaydet" ile .xlsx veya CSV seçin.');
    }
    return parseCsv(decode(bytes));
  }
  try {
    let unpacked = 0;
    unzipSync(bytes, {
      filter: (file) => {
        unpacked += file.originalSize;
        return false;
      },
    });
    if (unpacked > MAX_UNPACKED_BYTES) throw new AppError('Dosya açıldığında çok büyük.');
    return (await readSheet(bytes)) as unknown[][];
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('Excel dosyası okunamadı. Dosyayı .xlsx veya CSV olarak yeniden kaydedin.');
  }
}

function toCell(value: unknown): Cell {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return value;
  // Exported CSVs prefix formula-like text with an apostrophe; take it off again.
  return String(value).trim().replace(/^'(?=[=+\-@])/, '');
}

export async function readTable<K extends string>(bytes: Buffer, columns: Column<K>[]): Promise<TableRow<K>[]> {
  if (bytes.length === 0) throw new AppError('Dosya boş.');
  if (bytes.length > MAX_FILE_BYTES) throw new AppError('Dosya 5 MB sınırını aşıyor.');

  const grid = await readGrid(bytes);
  const headers = (grid[0] ?? []).map(headerKey);
  const positions = columns.map((column) => [column, headers.indexOf(headerKey(column.title))] as const);
  const missing = positions.filter(([column, at]) => column.required && at < 0).map(([column]) => column.title);
  if (missing.length) {
    throw new AppError(`Eksik sütun: ${missing.join(', ')}. Şablonu indirip başlık satırını değiştirmeden kullanın.`);
  }

  const rows: TableRow<K>[] = [];
  grid.slice(1).forEach((cells, index) => {
    if (cells.every((cell) => String(cell ?? '').trim() === '')) return;
    const values = Object.fromEntries(
      positions.map(([column, at]) => [column.key, toCell(at < 0 ? '' : cells[at])])
    ) as Record<K, Cell>;
    rows.push({ line: index + 2, values });
  });
  if (!rows.length) throw new AppError('Dosyada başlık satırından başka satır yok.');
  if (rows.length > MAX_ROWS) throw new AppError(`Bir dosyada en fazla ${MAX_ROWS} satır aktarılabilir.`);
  return rows;
}

/** A price as Turkish or English spreadsheets write it; null when it is not one. */
export function parsePrice(cell: Cell): number | null {
  let value: number;
  if (typeof cell === 'number') {
    value = cell;
  } else {
    const text = cell.replace(/₺|TL|\s/gi, '');
    if (/^\d+([.,]\d{1,2})?$/.test(text)) value = Number(text.replace(',', '.'));
    else if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(text)) value = Number(text.replace(/\./g, '').replace(',', '.'));
    else if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(text)) value = Number(text.replace(/,/g, ''));
    else return null;
  }
  if (!Number.isFinite(value) || value < 0 || value >= 1e10) return null;
  return Math.round(value * 100) / 100;
}
