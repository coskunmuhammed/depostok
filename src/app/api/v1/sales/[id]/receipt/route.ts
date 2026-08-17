import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth-context';
import { ReceiptPrintEngine, BrowserPrintProvider } from '@/lib/receipt/receipt-engine';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const auth = await getAuthContext(req);
    const { searchParams } = new URL(req.url);
    const width = (searchParams.get('width') || '80mm') as '80mm' | '58mm';

    const engine = new ReceiptPrintEngine(new BrowserPrintProvider());
    const result = await engine.printSaleReceipt(auth, id, { width });

    return NextResponse.json({ success: true, data: result });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const auth = await getAuthContext(req);
    const body = await req.json().catch(() => ({}));
    const width = body.width || '80mm';

    const engine = new ReceiptPrintEngine(new BrowserPrintProvider());
    const result = await engine.printSaleReceipt(auth, id, {
      width,
      printerName: body.printerName,
    });

    return NextResponse.json({ success: true, data: result });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
