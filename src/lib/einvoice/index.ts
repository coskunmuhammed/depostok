import { AppError } from '@/lib/errors/app-error';
import { NilveraProvider } from './nilvera';
import type { EInvoiceProvider } from './types';

let provider: EInvoiceProvider | undefined;

export function einvoiceProvider(): EInvoiceProvider {
  if (provider) return provider;
  const { EINVOICE_PROVIDER = 'nilvera', NILVERA_API_KEY, NILVERA_API_URL, NILVERA_SERIES, NILVERA_TIMEOUT_MS } = process.env;
  if (EINVOICE_PROVIDER !== 'nilvera') throw new AppError(`Bilinmeyen e-Arşiv entegratörü: ${EINVOICE_PROVIDER}`, 503);
  if (!NILVERA_API_KEY || !NILVERA_SERIES) {
    throw new AppError('e-Arşiv bağlantısı kurulmamış: NILVERA_API_KEY ve NILVERA_SERIES ortam değişkenleri gerekir.', 503);
  }
  provider = new NilveraProvider({
    apiUrl: NILVERA_API_URL || 'https://api.nilvera.com/earchive',
    apiKey: NILVERA_API_KEY,
    series: NILVERA_SERIES,
    timeoutMs: NILVERA_TIMEOUT_MS ? Number(NILVERA_TIMEOUT_MS) : undefined,
  });
  return provider;
}
