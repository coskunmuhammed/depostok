import { NextResponse } from 'next/server';
import { apiRoute } from '@/lib/api';
import { ReceiptPrintEngine, BrowserPrintProvider } from '@/lib/receipt/receipt-engine';

export const GET = apiRoute('RETAIL_RECEIPT_PRINT', async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const width = (searchParams.get('width') || '80mm') as '80mm' | '58mm';

  const engine = new ReceiptPrintEngine(new BrowserPrintProvider());
  const result = await engine.printSaleReceipt(auth, id, { width });

  return NextResponse.json({ success: true, data: result });
});

export const POST = apiRoute('RETAIL_RECEIPT_PRINT', async (req, auth, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const width = body.width || '80mm';

  const engine = new ReceiptPrintEngine(new BrowserPrintProvider());
  const result = await engine.printSaleReceipt(auth, id, {
    width,
    printerName: body.printerName,
  });

  return NextResponse.json({ success: true, data: result });
});
