import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { getStoreSettings, saveStoreSettings } from '@/lib/services/store-settings-service';

export const GET = apiRoute('SETTINGS_MANAGE', async (_request, auth) =>
  NextResponse.json({ success: true, data: await getStoreSettings(auth) })
);

export const PUT = apiRoute('SETTINGS_MANAGE', async (request, auth) =>
  NextResponse.json({ success: true, data: await saveStoreSettings(auth, await request.json()) })
);
