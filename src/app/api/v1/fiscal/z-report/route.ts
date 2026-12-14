import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { closeFiscalDay } from '@/lib/services/fiscal-service';

export const POST = apiRoute('RETAIL_REGISTER_CLOSE', async (req, auth) => {
  const { deviceId, manual } = await req.json();
  return NextResponse.json({ success: true, data: await closeFiscalDay(auth, deviceId, manual) });
});
