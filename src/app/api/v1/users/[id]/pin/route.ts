import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiRoute } from '@/lib/api';
import { setManagerPin } from '@/lib/services/manager-pin-service';

const schema = z.object({ pin: z.string({ required_error: 'PIN zorunludur.' }) });

export const PUT = apiRoute('USER_MANAGE', async (request, auth, context) => {
  const { pin } = schema.parse(await request.json());
  await setManagerPin(auth, (await context.params).id, pin);
  return NextResponse.json({ success: true, data: null });
});

export const DELETE = apiRoute('USER_MANAGE', async (_request, auth, context) => {
  await setManagerPin(auth, (await context.params).id, null);
  return NextResponse.json({ success: true, data: null });
});
