import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { listRoles } from '@/lib/services/role-service';

export const GET = apiRoute('USER_MANAGE', async (_request, auth) =>
  NextResponse.json({ success: true, data: await listRoles(auth) })
);
