import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { getNextDocumentNumber } from '@/lib/services/sequence-service';
import { AppError } from '@/lib/errors/app-error';

export interface CreateCustomerInput {
  firstName: string;
  lastName: string;
  phone?: string;
  email?: string;
  taxOffice?: string;
  taxNo?: string;
  address?: string;
  notes?: string;
  customerGroupId?: string;
}

/** Row level security does not check a foreign key, so another tenant's group would be accepted. */
async function requireGroup(auth: AuthContext, groupId: string) {
  if (!auth.roles.includes('ADMIN') && !auth.permissions.includes('CUSTOMER_GROUP_MANAGE')) {
    throw new AppError("Müşteriyi gruba almak için 'CUSTOMER_GROUP_MANAGE' yetkisi gereklidir.", 403);
  }
  const group = await prisma.customerGroup.findFirst({
    where: { id: groupId, tenantId: auth.tenantId },
    select: { id: true },
  });
  if (!group) throw new AppError('Müşteri grubu bulunamadı.', 404);
}

export async function setCustomerGroup(auth: AuthContext, customerId: string, groupId: string | null) {
  if (groupId) await requireGroup(auth, groupId);
  else if (!auth.roles.includes('ADMIN') && !auth.permissions.includes('CUSTOMER_GROUP_MANAGE')) {
    throw new AppError("Müşterinin grubunu değiştirmek için 'CUSTOMER_GROUP_MANAGE' yetkisi gereklidir.", 403);
  }

  const updated = await prisma.customer.updateMany({
    where: { id: customerId, tenantId: auth.tenantId },
    data: { customerGroupId: groupId },
  });
  if (updated.count !== 1) throw new AppError('Müşteri bulunamadı.', 404);
  return prisma.customer.findFirst({ where: { id: customerId, tenantId: auth.tenantId } });
}

export async function createCustomer(auth: AuthContext, input: CreateCustomerInput) {
  if (!input.firstName?.trim() || !input.lastName?.trim()) {
    throw new AppError('Müşteri adı ve soyadı zorunludur.');
  }
  if (input.customerGroupId) await requireGroup(auth, input.customerGroupId);

  const customerCode = await getNextDocumentNumber(prisma, auth.tenantId, 'CUST' as any).catch(
    () => `CUST-${Date.now()}`
  );

  return await prisma.customer.create({
    data: {
      tenantId: auth.tenantId,
      customerCode,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone || null,
      email: input.email || null,
      taxOffice: input.taxOffice || null,
      taxNo: input.taxNo || null,
      address: input.address || null,
      notes: input.notes || null,
      customerGroupId: input.customerGroupId || null,
    },
  });
}

export async function searchCustomers(auth: AuthContext, query: string) {
  if (!query || query.trim().length === 0) {
    return await prisma.customer.findMany({
      where: { tenantId: auth.tenantId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }

  const q = query.trim();
  return await prisma.customer.findMany({
    where: {
      tenantId: auth.tenantId,
      OR: [
        { firstName: { contains: q, mode: 'insensitive' } },
        { lastName: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
        { customerCode: { contains: q, mode: 'insensitive' } },
      ],
    },
    take: 20,
  });
}

export async function getCustomerHistory(auth: AuthContext, customerId: string) {
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, tenantId: auth.tenantId },
  });

  if (!customer) {
    throw new AppError('Müşteri bulunamadı.');
  }

  const sales = await prisma.sale.findMany({
    where: { tenantId: auth.tenantId, customerId },
    include: {
      items: true,
      returns: true,
    },
    orderBy: { createdAt: 'desc' },
  });

  const totalSpent = sales.reduce((acc, s) => acc + Number(s.finalAmount || 0), 0);
  const totalSalesCount = sales.length;
  const lastPurchaseDate = sales.length > 0 ? sales[0].createdAt : null;

  // Sanitized Items bought history (hide internal cost price)
  const purchasedItems = sales.flatMap((s) =>
    s.items.map((i) => ({
      saleNumber: s.saleNumber,
      saleDate: s.createdAt,
      productName: i.productNameSnapshot,
      barcode: i.barcodeSnapshot,
      sku: i.variantSkuSnapshot,
      quantity: i.quantity,
      unitPrice: Number(i.unitPrice),
      lineTotal: Number(i.lineTotal),
    }))
  );

  return {
    customer,
    stats: {
      totalSpent,
      totalSalesCount,
      lastPurchaseDate,
    },
    purchasedItems,
    salesHistory: sales.map((s) => ({
      id: s.id,
      saleNumber: s.saleNumber,
      date: s.createdAt,
      finalAmount: Number(s.finalAmount),
      status: s.status,
    })),
  };
}
