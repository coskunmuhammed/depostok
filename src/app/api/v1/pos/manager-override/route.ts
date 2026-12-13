import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { verifyAndRecordManagerOverride } from '@/lib/services/manager-override-service';

export const POST = apiRoute('RETAIL_POS_ACCESS', async (req, auth) => {
  const body = await req.json();

  const approval = await verifyAndRecordManagerOverride(auth, body);
  return NextResponse.json({ success: true, data: approval });
});
