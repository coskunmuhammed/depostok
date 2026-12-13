import { getJwtSecretKey } from '@/lib/jwt-secret';

// Next runs this once while the server boots.
export function register() {
  try {
    getJwtSecretKey();
    if (process.env.NEXT_RUNTIME === 'nodejs' && !process.env.RUNTIME_DATABASE_URL) {
      throw new Error('RUNTIME_DATABASE_URL tanımlı değil. .env dosyasına bakın (npm run setup üretir).');
    }
  } catch (error) {
    // A throw alone leaves Next listening and answering 500, so the Node server has to exit.
    if (process.env.NEXT_RUNTIME === 'nodejs') {
      console.error((error as Error).message);
      process.exit(1);
    }
    throw error;
  }
}
