import { prisma } from '../src/lib/prisma';
import { comparePassword } from '../src/lib/auth';

async function test() {
  try {
    const user = await prisma.user.findFirst({ where: { email: 'admin@didimkiyi.com' } });
    console.log('Found user:', user?.email, user?.id);
    if (user) {
      const match = await comparePassword('DidimAdminPassword2026!', user.passwordHash);
      console.log('Password match result:', match);
    } else {
      console.log('User not found!');
    }
  } catch (err) {
    console.error('Test Error:', err);
  } finally {
    await prisma.$disconnect();
  }
}

test();
