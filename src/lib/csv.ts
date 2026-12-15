// The tables' CSV export runs in the browser, so this file must not import anything server-only.

/**
 * Text a spreadsheet would run as a formula when it opens the file (OWASP's CSV injection list, without the
 * full-width forms only Japanese-locale Excel reads as formulas).
 */
const FORMULA_START = /^[=+\-@\t\r\n]/;

/**
 * A formula character after a separator or line break inside the text, past any tabs a spreadsheet would skip.
 * A spreadsheet reading the file with another list separator can stop honouring the quotes after the first
 * column (LibreOffice does) and split the text there, opening a new cell or row that starts with it.
 */
const FORMULA_AFTER_BREAK = /([,;\r\n]\t*)(?=[=+\-@])/g;

/**
 * Digits with an optional sign, or the lone "-" tables show for nothing. A spreadsheet never runs these, and an
 * apostrophe would make Excel show a number such as -2 as text.
 */
const PLAIN_NUMBER = /^[+-]?[\d.,]*$/;

/**
 * One quoted CSV cell. Formula-like text gets an apostrophe at its start and after each separator or line break
 * that precedes one; the apostrophe keeps it text and stays visible in the cell. On upload,
 * src/lib/import/table.ts strips the leading one again before =, +, - and @ only.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  let text = String(value);
  if (FORMULA_START.test(text) && !PLAIN_NUMBER.test(text)) text = `'${text}`;
  text = text.replace(FORMULA_AFTER_BREAK, "$1'");
  return `"${text.replace(/"/g, '""')}"`;
}

/**
 * Digits Excel would turn into a number and lose: a leading zero, or more than the 11 digits it shows before
 * switching to 8,69732E+12 (it keeps only 15). Barcodes, phone numbers and long codes.
 */
const LOSSY_DIGITS = /^(0\d+|\d{12,})$/;

/** A decimal in JavaScript's notation, as a number prints or as the API sends a price ("200.50"). */
const DOT_DECIMAL = /^-?\d+\.\d+$/;

/**
 * One cell as Excel with Turkish settings reads it. There "." groups thousands, so "200.50" would open as text
 * and "1.5" as a date; the comma makes them numbers. Digits Excel would damage are written as the formula
 * ="…", whose text result it shows as typed. It is the only formula this writes, and it holds digits alone.
 */
function spreadsheetCell(value: unknown): string {
  if (typeof value === 'string' && LOSSY_DIGITS.test(value)) return `="${value}"`;
  if ((typeof value === 'number' || typeof value === 'string') && DOT_DECIMAL.test(String(value))) {
    return escapeCsvCell(String(value).replace('.', ','));
  }
  return escapeCsvCell(value);
}

/**
 * A CSV file Excel on a Turkish computer opens into columns when it is double-clicked: its list separator
 * there is ";", and the UTF-8 BOM lets it read Turkish letters.
 */
export function csvFile(rows: unknown[][], cell: (value: unknown) => string): string {
  return '\uFEFF' + rows.map((row) => row.map(cell).join(';')).join('\r\n');
}

/** The tables' CSV, its numbers and long digit codes written as Excel with Turkish settings reads them. */
export function generateCsvString(headers: string[], rows: unknown[][]): string {
  return csvFile([headers, ...rows], spreadsheetCell);
}
