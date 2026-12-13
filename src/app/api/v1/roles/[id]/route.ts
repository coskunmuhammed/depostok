import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { setRolePermissions } from '@/lib/services/role-service';

export const PUT = apiRoute('USER_MANAGE', async (request, auth, context) => {
  await setRolePermissions(auth, (await context.params).id, await request.json());
  return NextResponse.json({ success: true, data: null });
});
