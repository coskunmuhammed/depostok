import { NextRequest, NextResponse } from 'next/server';
import { getMarkdownSuggestions } from '@/lib/services/retail-analytics-service';

export async function GET(req: NextRequest) {
  try {
    const tenantId = req.headers.get('x-tenant-id') || 'tenant-default';
    const userId = req.headers.get('x-user-id') || 'user-default';
    const roles = (req.headers.get('x-user-roles') || 'MANAGER').split(',');

    const auth = {
      userId,
      tenantId,
      name: 'Manager',
      email: 'manager@didim.com',
      roles,
      permissions: ['RETAIL_ANALYTICS_VIEW'],
    };

    const suggestions = await getMarkdownSuggestions(auth);

    return NextResponse.json({ success: true, data: suggestions });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
