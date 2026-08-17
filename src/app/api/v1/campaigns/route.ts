import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { createCampaign, listCampaigns } from '@/lib/services/campaign-service';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
    const campaigns = await listCampaigns(auth.tenantId);
    return NextResponse.json({ success: true, data: campaigns });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
    const body = await req.json();

    const campaign = await createCampaign(auth.tenantId, body);
    return NextResponse.json({ success: true, data: campaign });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
