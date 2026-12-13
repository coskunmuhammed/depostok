import { NextRequest } from 'next/server';
import { AppError } from '@/lib/errors/app-error';
import { MAX_FILE_BYTES } from '@/lib/import/table';

/** The multipart body of an import: the file, and whether to only preview it. */
export async function readUpload(request: NextRequest): Promise<{ bytes: Buffer; apply: boolean }> {
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!form || !file || typeof file === 'string') throw new AppError('Bir dosya seçin.');
  // Checked before the file is copied into memory.
  if (file.size > MAX_FILE_BYTES) throw new AppError('Dosya 5 MB sınırını aşıyor.');
  return { bytes: Buffer.from(await file.arrayBuffer()), apply: form.get('mode') === 'apply' };
}
