import { AppError } from '@/lib/errors/app-error';
import { HuginPcLinkProvider } from './hugin-pclink';
import type { FiscalDeviceProvider } from './types';

let provider: FiscalDeviceProvider | undefined;

export function fiscalProvider(): FiscalDeviceProvider {
  if (provider) return provider;
  const { HUGIN_SOFTWARE_ID, HUGIN_HARDWARE_ID, HUGIN_TSM_TOKEN, HUGIN_GATEWAY_URL, HUGIN_TIMEOUT_MS } = process.env;
  if (!HUGIN_SOFTWARE_ID || !HUGIN_HARDWARE_ID || !HUGIN_TSM_TOKEN) {
    throw new AppError(
      'Yazar kasa bağlantısı kurulmamış: HUGIN_SOFTWARE_ID, HUGIN_HARDWARE_ID ve HUGIN_TSM_TOKEN ortam değişkenleri gerekir.',
      503
    );
  }
  provider = new HuginPcLinkProvider({
    gatewayUrl: HUGIN_GATEWAY_URL || 'https://pclink-gw.hugin.com.tr',
    softwareId: HUGIN_SOFTWARE_ID,
    hardwareId: HUGIN_HARDWARE_ID,
    tsmToken: HUGIN_TSM_TOKEN,
    timeoutMs: HUGIN_TIMEOUT_MS ? Number(HUGIN_TIMEOUT_MS) : undefined,
  });
  return provider;
}
