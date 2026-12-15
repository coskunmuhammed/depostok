// The tables' CSV export runs in the browser, so this file must not import anything server-only.

/**
 * Text a spreadsheet would run as a formula when it opens the file (OWASP's CSV injection list, without the
 * full-width forms only Japanese-locale Excel reads as formulas).
 */
const FORMULA_START = /^[=+\-@\t\r\n]/;

/**
 * Digits with an optional sign, or the lone "-" tables show for nothing. A spreadsheet never runs these, and an
 * apostrophe would make Excel show a number such as -2 as text.
 */
const PLAIN_NUMBER = /^[+-]?[\d.,]*$/;

/**
 * One quoted CSV cell. Formula-like text gets a leading apostrophe, which keeps it text; the apostrophe stays
 * visible in the cell. On upload, src/lib/import/table.ts strips it again before =, +, - and @ only.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  let text = String(value);
  if (FORMULA_START.test(text) && !PLAIN_NUMBER.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** Comma separated with a UTF-8 BOM, so Excel reads Turkish letters. */
export function generateCsvString(headers: string[], rows: unknown[][]): string {
  const lines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  return '\uFEFF' + lines.join('\r\n');
}
