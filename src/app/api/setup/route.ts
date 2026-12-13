import { createHash, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { errorResponse } from '@/lib/api';
import { AppError } from '@/lib/errors/app-error';
import { checkRateLimit, extractClientIp } from '@/lib/rate-limit';
import { createFirstStore, isSetupNeeded } from '@/lib/services/setup-service';

// This is the one write that needs no session, so it works only on an empty database and only for
// someone who can read the server's SETUP_TOKEN.
export const dynamic = 'force-dynamic';

const MIN_TOKEN_LENGTH = 16;

function setupToken(): string | null {
  const token = process.env.SETUP_TOKEN;
  return token && token !== 'CHANGE_ME' && token.length >= MIN_TOKEN_LENGTH ? token : null;
}

const digest = (value: string) => createHash('sha256').update(value).digest();

const schema = z.object({
  setupToken: z.string({ required_error: 'Kurulum anahtarı zorunludur.' }),
  storeName: z.string().trim().min(2, 'Mağaza adını yazın.').max(120),
  adminName: z.string().trim().min(2, 'Yönetici adını yazın.').max(120),
  adminEmail: z.string().trim().toLowerCase().email('Geçerli bir e-posta yazın.'),
  adminPassword: z.string().min(8, 'Şifre en az 8 karakter olmalıdır.').max(200),
});

export async function GET(request: NextRequest) {
  try {
    return NextResponse.json({
      success: true,
      data: { needed: await isSetupNeeded(), enabled: setupToken() !== null },
    });
  } catch (error) {
    return errorResponse(error, request);
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!(await isSetupNeeded())) throw new AppError('Kurulum daha önce tamamlanmış.', 409);
    const expected = setupToken();
    if (!expected) {
      throw new AppError('Sunucuda SETUP_TOKEN tanımlı değil (en az 16 karakter). .env dosyasına ekleyip uygulamayı yeniden başlatın.', 403);
    }
    if (!checkRateLimit(`setup:${extractClientIp(request.headers) ?? '-'}`, 10).allowed) {
      throw new AppError('Çok fazla deneme. Lütfen 15 dakika sonra tekrar deneyin.', 429);
    }
    const input = schema.parse(await request.json());
    if (!timingSafeEqual(digest(input.setupToken), digest(expected))) {
      throw new AppError('Kurulum anahtarı hatalı.', 403);
    }
    await createFirstStore(input);
    return NextResponse.json({ success: true, data: { email: input.adminEmail } });
  } catch (error) {
    return errorResponse(error, request);
  }
}
