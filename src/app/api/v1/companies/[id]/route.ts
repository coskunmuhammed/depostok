import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { updateCompany } from '@/lib/services/organization-service';

export const PATCH = apiRoute('SETTINGS_MANAGE', async (request, auth, context) =>
  NextResponse.json({ success: true, data: await updateCompany(auth, (await context.params).id, await request.json()) })
);
