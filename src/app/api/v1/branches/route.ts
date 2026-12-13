import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { createBranch } from '@/lib/services/organization-service';

export const POST = apiRoute('SETTINGS_MANAGE', async (request, auth) =>
  NextResponse.json({ success: true, data: await createBranch(auth, await request.json()) })
);
