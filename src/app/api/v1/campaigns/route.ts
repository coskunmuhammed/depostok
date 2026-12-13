import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { createCampaign, listCampaigns } from '@/lib/services/campaign-service';

export const GET = apiRoute('RETAIL_CAMPAIGN_VIEW', async (req, auth) => {
  const campaigns = await listCampaigns(auth.tenantId);
  return NextResponse.json({ success: true, data: campaigns });
});

export const POST = apiRoute('RETAIL_CAMPAIGN_MANAGE', async (req, auth) => {
  const body = await req.json();

  const campaign = await createCampaign(auth.tenantId, body);
  return NextResponse.json({ success: true, data: campaign });
});
