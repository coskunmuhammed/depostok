import { NextRequest, NextResponse } from 'next/server';
import { runDeviceReadinessCheck } from '@/lib/services/pos-test-lab-service';

export async function GET(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const userId = req.headers.get('x-user-id') || 'user-default';

    const auth = {
      userId,
      tenantId,
      name: 'Test Admin',
      email: 'admin@didim.com',
      roles: ['ADMIN'],
      permissions: ['POS_TEST_LAB_ACCESS'],
    };

    const readiness = await runDeviceReadinessCheck(auth);

    return NextResponse.json({ success: true, data: readiness });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
