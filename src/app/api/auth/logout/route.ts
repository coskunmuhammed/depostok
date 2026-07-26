import { NextResponse } from 'next/server';

export async function POST() {
  const response = NextResponse.json({ success: true, message: 'Oturum kapatıldı.' });
  response.cookies.delete('didim_session');
  return response;
}
