import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { runDeviceReadinessCheck } from '@/lib/services/pos-test-lab-service';

export const GET = apiRoute('POS_TEST_LAB_ACCESS', async (req, auth) => {
  const readiness = await runDeviceReadinessCheck(auth);

  return NextResponse.json({ success: true, data: readiness });
});
