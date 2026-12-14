import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { listDevices, saveDevice } from '@/lib/services/fiscal-service';

export const GET = apiRoute('RETAIL_REGISTER_VIEW', async (_req, auth) => {
  return NextResponse.json({ success: true, data: await listDevices(auth) });
});

export const PUT = apiRoute('RETAIL_FISCAL_DEVICE_MANAGE', async (req, auth) => {
  return NextResponse.json({ success: true, data: await saveDevice(auth, await req.json()) });
});
