import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { getOrganization } from '@/lib/services/organization-service';

export const GET = apiRoute('SETTINGS_MANAGE', async (_request, auth) =>
  NextResponse.json({ success: true, data: await getOrganization(auth) })
);
