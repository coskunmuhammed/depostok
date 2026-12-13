import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { createCompany } from '@/lib/services/organization-service';

export const POST = apiRoute('SETTINGS_MANAGE', async (request, auth) =>
  NextResponse.json({ success: true, data: await createCompany(auth, await request.json()) })
);
