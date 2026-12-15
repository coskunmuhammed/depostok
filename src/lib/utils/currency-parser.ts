/**
 * Centralized Currency Input Parser & Formatter Utility
 */

/**
 * Safely parses any Turkish or International currency input into a clean positive floating number.
 * Supported formats:
 * - 3000
 * - 3000.50
 * - 3000,50
 * - 3.000,50  (Turkish thousand dot, decimal comma)
 * - 3,000.50  (US thousand comma, decimal dot)
 */
export function parseCurrencyInput(input: string | number | null | undefined): number {
  if (input === null || input === undefined) return 0;
  if (typeof input === 'number') {
    return isNaN(input) || input < 0 ? 0 : Math.round(input * 100) / 100;
  }

  let str = input.trim();
  if (!str) return 0;

  // Remove currency symbols (₺, $, €) and spaces
  str = str.replace(/[₺$€\s]/g, '');

  if (!str) return 0;

  // Check if negative sign is present
  if (str.startsWith('-')) return 0;

  // Detect format:
  // 1. Both dot and comma present
  const firstDot = str.indexOf('.');
  const firstComma = str.indexOf(',');

  if (firstDot !== -1 && firstComma !== -1) {
    if (firstDot < firstComma) {
      // Format 3.000,50 -> Remove dots, replace comma with dot
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      // Format 3,000.50 -> Remove commas
      str = str.replace(/,/g, '');
    }
  } else if (firstComma !== -1) {
    // Only comma present, e.g. 3000,50 or 3,000 -> Replace comma with dot
    str = str.replace(',', '.');
  }

  const parsed = parseFloat(str);
  if (isNaN(parsed) || parsed < 0) return 0;

  // Max 2 decimal digits rounding
  return Math.round(parsed * 100) / 100;
}

/**
 * The amount typed into a money box, or null when the text is not an amount.
 *
 * Money boxes are text boxes (`type="text" inputMode="decimal"`), never `type="number"`: a number box in a
 * browser whose language groups thousands with a comma reads a typed "152,50" as 15250. One comma or dot
 * with at most two decimals is an amount; anything else, such as "1.234,50" or "1,234.50", is null, because
 * a grouped amount reads one way in Turkish and another in English and must not be saved either way.
 *
 * `commaDecimals` lets a box take more decimals after a comma; after a dot it stays two, since "2.125" is
 * 2125 to a Turkish reader.
 */
export function parseMoneyInput(value: string, commaDecimals = 2): number | null {
  const match = new RegExp(`^(\\d+)(?:,(\\d{1,${commaDecimals}})|\\.(\\d{1,2}))?$`).exec(value.trim());
  return match ? Number(`${match[1]}.${match[2] ?? match[3] ?? '0'}`) : null;
}

/**
 * Decimals a purchase order's unit cost and an invoice's unit price take after a comma (2,125): their line VAT
 * and totals are worked out from the price as entered, and every price on a supplier's invoice must be enterable.
 */
export const UNIT_PRICE_DECIMALS = 4;

/** What a money box that holds no amount tells the user to type. */
export const MONEY_INPUT_HINT = 'Tutarı rakamla, kuruşu virgülle yazın (ör. 152,50); binlik ayırıcı kullanmayın.';

/**
 * Format number to Turkish Lira currency string (e.g., 6.600,00 ₺)
 */
export function formatCurrency(value: number): string {
  const val = isNaN(value) ? 0 : value;
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

/**
 * Format raw number string during typing to enforce max 2 decimal places and single separator
 */
export function sanitizeTypingInput(currentStr: string, inputChar: string): string {
  if (inputChar === 'C') return '';
  if (inputChar === '⌫') return currentStr.slice(0, -1);

  let newStr = currentStr;

  // If decimal separator typed
  if (inputChar === ',' || inputChar === '.') {
    if (!newStr.includes('.')) {
      newStr = (newStr || '0') + '.';
    }
    return newStr;
  }

  // Double zero
  if (inputChar === '00') {
    if (!newStr || newStr === '0') return '0';
    if (newStr.includes('.')) {
      const parts = newStr.split('.');
      if (parts[1].length >= 2) return newStr;
      if (parts[1].length === 1) return parts[0] + '.' + parts[1] + '0';
      return newStr + '00';
    }
    return newStr + '00';
  }

  // Regular digit 0-9
  if (/^[0-9]$/.test(inputChar)) {
    if (newStr === '0') return inputChar;
    if (newStr.includes('.')) {
      const parts = newStr.split('.');
      if (parts[1].length >= 2) return newStr; // Limit max 2 decimal places
    }
    newStr += inputChar;
  }

  // Upper limit safety (max 999,999.99 ₺)
  const numVal = parseFloat(newStr);
  if (numVal > 999999.99) return currentStr;

  return newStr;
}
