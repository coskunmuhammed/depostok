import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { AuthContext, userAccessInclude } from '@/lib/auth-context';
import { isManagerUser } from '@/lib/manager';
import { AppError } from '@/lib/errors/app-error';

const PIN_FORMAT = /^\d{4,8}$/;

/** Sets (or, with null, removes) the PIN a manager types to approve at the till. */
export async function setManagerPin(auth: AuthContext, userId: string, pin: string | null) {
  if (pin !== null && !PIN_FORMAT.test(pin)) throw new AppError('PIN 4-8 rakamdan oluşmalıdır.');

  await prisma.$transaction(async (tx) => {
    // An approval is recorded only when exactly one manager owns the PIN, so two saves must not race.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`manager-pin:${auth.tenantId}`}))`;

    const user = await tx.user.findFirst({
      where: { id: userId, tenantId: auth.tenantId },
      include: userAccessInclude,
    });
    if (!user) throw new AppError('Kullanıcı bulunamadı.', 404);

    if (pin !== null) {
      if (user.status !== 'ACTIVE' || !isManagerUser(user)) {
        throw new AppError('PIN yalnızca aktif bir yöneticiye atanabilir.');
      }
      // Everyone holding a PIN, not only today's managers: a role can be given back later.
      const others = await tx.user.findMany({
        where: { tenantId: auth.tenantId, id: { not: userId }, pinHash: { not: null } },
        select: { pinHash: true },
      });
      for (const other of others) {
        if (await bcrypt.compare(pin, other.pinHash!)) throw new AppError('Bu PIN kullanılamaz. Başka bir PIN seçin.');
      }
    }

    await tx.user.update({
      where: { id: userId },
      data: { pinHash: pin === null ? null : await bcrypt.hash(pin, 10) },
    });
    await tx.auditLog.create({
      data: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: pin === null ? 'MANAGER_PIN_REMOVE' : 'MANAGER_PIN_SET',
        entity: 'User',
        entityId: userId,
        details: {},
      },
    });
  }, { timeout: 20000 });
}
