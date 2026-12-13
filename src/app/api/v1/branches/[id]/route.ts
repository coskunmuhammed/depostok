import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { updateBranch } from '@/lib/services/organization-service';

export const PATCH = apiRoute('SETTINGS_MANAGE', async (request, auth, context) =>
  NextResponse.json({ success: true, data: await updateBranch(auth, (await context.params).id, await request.json()) })
);
