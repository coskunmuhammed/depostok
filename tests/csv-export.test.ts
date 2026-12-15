// Intent: in a CSV the app writes, text starting with =, +, -, @ does not run as a formula when a
// spreadsheet opens the file, and quotes stay inside their cell. Which leading characters start a formula
// follows OWASP's CSV injection list. Numbers are not text, so they must still open as numbers.
import { describe, it, expect } from 'vitest';
import { escapeCsvCell } from '@/lib/csv';

describe('escapeCsvCell', () => {
  it.each([
    ['=HYPERLINK("https://ornek.com";"Tıkla")', `"'=HYPERLINK(""https://ornek.com"";""Tıkla"")"`],
    ['+Plus Tişört', `"'+Plus Tişört"`],
    ['-%50 Çorap', `"'-%50 Çorap"`],
    ['@marka Şapka', `"'@marka Şapka"`],
    ['\t=1+2', `"'\t=1+2"`],
    ['\r=1+2', `"'\r=1+2"`],
    ['\n=1+2', `"'\n=1+2"`],
  ])('keeps %j as text with a leading apostrophe', (value, cell) => {
    expect(escapeCsvCell(value)).toBe(cell);
  });

  it('doubles quotes, so a quote and separator cannot open a cell of their own', () => {
    expect(escapeCsvCell('Kemer 5" "Deri"')).toBe('"Kemer 5"" ""Deri"""');
    // OWASP's example of a value that tries to close its cell and start a formula in the next one.
    expect(escapeCsvCell('=1+2";=1+2')).toBe(`"'=1+2"";=1+2"`);
  });

  it.each([
    [-2, '"-2"'],
    ['-12.50', '"-12.50"'],
    ['-', '"-"'],
  ])('leaves the number or placeholder %j without an apostrophe', (value, cell) => {
    expect(escapeCsvCell(value)).toBe(cell);
  });
});
