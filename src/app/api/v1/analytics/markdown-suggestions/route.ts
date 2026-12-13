import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { getMarkdownSuggestions } from '@/lib/services/retail-analytics-service';

export const GET = apiRoute('RETAIL_ANALYTICS_VIEW', async (req, auth) => {
  const suggestions = await getMarkdownSuggestions(auth);

  return NextResponse.json({ success: true, data: suggestions });
});
