// Intent: in a CSV the app writes, text starting with =, +, -, @ does not run as a formula when a
// spreadsheet opens the file, and quotes stay inside their cell. Which leading characters start a formula
// follows OWASP's CSV injection list. Numbers are not text, so they must still open as numbers.
// Intent: the tables' CSV opens into columns in Excel on a Turkish computer, with barcodes kept as typed;
// and a text with ";=" in it cannot open a formula cell without the apostrophe when a spreadsheet splits it
// with another list separator (review finding on the formula escape).
import { describe, it, expect } from 'vitest';
import { escapeCsvCell, generateCsvString } from '@/lib/csv';

describe('escapeCsvCell', () => {
  it.each([
    ['=HYPERLINK("https://ornek.com";"Tıkla")', `"'=HYPERLINK(""https://ornek.com"";""Tıkla"")"`],
    ['+Plus Tişört', `"'+Plus Tişört"`],
    ['-%50 Çorap', `"'-%50 Çorap"`],
    ['@marka Şapka', `"'@marka Şapka"`],
    ['\t=1+2', `"'\t=1+2"`],
    ['\r=1+2', `"'\r'=1+2"`],
    ['\n=1+2', `"'\n'=1+2"`],
  ])('keeps %j as text with a leading apostrophe', (value, cell) => {
    expect(escapeCsvCell(value)).toBe(cell);
  });

  it('doubles quotes, so a quote and separator cannot open a cell of their own', () => {
    expect(escapeCsvCell('Kemer 5" "Deri"')).toBe('"Kemer 5"" ""Deri"""');
    // OWASP's example of a value that tries to close its cell and start a formula in the next one.
    expect(escapeCsvCell('=1+2";=1+2')).toBe(`"'=1+2"";'=1+2"`);
  });

  it.each([
    ['Giyim;=HYPERLINK("https://ornek.com";"Tıkla")', `"Giyim;'=HYPERLINK(""https://ornek.com"";""Tıkla"")"`],
    ['KOT-32,+1 hediye', `"KOT-32,'+1 hediye"`],
    ['Not:\r\n-1+2', `"Not:\r\n'-1+2"`],
    ['Raf A;\t@SUM(1)', `"Raf A;\t'@SUM(1)"`],
  ])('puts an apostrophe before a formula character after a separator or line break in %j', (value, cell) => {
    expect(escapeCsvCell(value)).toBe(cell);
  });

  it('leaves text alone where a space follows the separator', () => {
    expect(escapeCsvCell('Tişört, -%50 indirimli')).toBe('"Tişört, -%50 indirimli"');
  });

  it.each([
    [-2, '"-2"'],
    ['-12.50', '"-12.50"'],
    ['-', '"-"'],
  ])('leaves the number or placeholder %j without an apostrophe', (value, cell) => {
    expect(escapeCsvCell(value)).toBe(cell);
  });
});

describe('generateCsvString', () => {
  it('writes ";" separated lines after a BOM, the way Excel on a Turkish computer splits them', () => {
    expect(generateCsvString(['Ürün & Varyant', 'Barkod', 'Fiziksel'], [['Keten Gömlek', '-', 12]])).toBe(
      '\uFEFF"Ürün & Varyant";"Barkod";"Fiziksel"\r\n"Keten Gömlek";"-";"12"'
    );
  });

  /** The data cell a one-column table writes for `value`. */
  const cell = (value: unknown) => generateCsvString(['Değer'], [[value]]).split('\r\n')[1];

  it.each([
    ['8690001001028', '="8690001001028"'],
    ['0012345678905', '="0012345678905"'],
    ['05321234567', '="05321234567"'],
  ])('writes the digits %j as a text formula, so Excel shows them as typed', (value, written) => {
    expect(cell(value)).toBe(written);
  });

  it('leaves 11 digits without a leading zero a number, which Excel still shows whole', () => {
    expect(cell('12345678901')).toBe('"12345678901"');
  });

  it.each([
    [499.9, '"499,9"'],
    ['200.50', '"200,50"'],
    [-12.5, '"-12,5"'],
    [500, '"500"'],
  ])('writes the number %j with the comma Turkish Excel reads as a decimal mark', (value, written) => {
    expect(cell(value)).toBe(written);
  });
});
