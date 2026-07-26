import { prisma, withTenantTransaction } from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';

export interface CreateSupplierInput {
  tenantId: string;
  userId: string;
  company: string;
  contact?: string;
  taxOffice?: string;
  taxNo?: string;
  phone?: string;
  email?: string;
  address?: string;
  iban?: string;
}

export async function createSupplier(input: CreateSupplierInput) {
  return withTenantTransaction(input.tenantId, async (tx) => {
    const supplier = await tx.supplier.create({
      data: {
        tenantId: input.tenantId,
        company: input.company,
        contact: input.contact,
        taxOffice: input.taxOffice,
        taxNo: input.taxNo,
        phone: input.phone,
        email: input.email,
        address: input.address,
        iban: input.iban,
        status: true,
      },
    });

    await createAuditLog({
      tenantId: input.tenantId,
      userId: input.userId,
      action: 'SUPPLIER_CREATE',
      entity: 'Supplier',
      entityId: supplier.id,
      details: { company: supplier.company },
    });

    return supplier;
  });
}

export async function listSuppliers(tenantId: string) {
  return withTenantTransaction(tenantId, async (tx) => {
    return tx.supplier.findMany({
      where: { tenantId, status: true },
      orderBy: { company: 'asc' },
    });
  });
}
