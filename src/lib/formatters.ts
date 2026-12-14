/**
 * Formatters for Currency and Dates according to Phase 6 requirements:
 * - Currency: Turkish Lira, tr-TR, e.g. "12.450,90 ₺"
 * - Date: dd.MM.yyyy or dd.MM.yyyy HH:mm
 */

export function formatCurrency(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined || isNaN(Number(amount))) {
    return '0,00 ₺';
  }
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  const formatted = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
  return `${formatted} ₺`;
}

export function formatDate(dateInput: Date | string | null | undefined, includeTime = false): string {
  if (!dateInput) return '-';
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (isNaN(date.getTime())) return '-';

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();

  if (!includeTime) {
    return `${day}.${month}.${year}`;
  }

  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}.${month}.${year} ${hours}:${minutes}`;
}

export function formatNumber(numInput: number | string | null | undefined): string {
  if (numInput === null || numInput === undefined || isNaN(Number(numInput))) {
    return '0';
  }
  const num = typeof numInput === 'string' ? parseFloat(numInput) : numInput;
  return new Intl.NumberFormat('tr-TR').format(num);
}

/** One value of a Z report comparison: the count fields are plain numbers, the rest are money. */
export function formatZValue(field: string, value: number): string {
  return field.endsWith('sayısı') ? String(value) : formatCurrency(value);
}
