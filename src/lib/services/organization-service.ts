// Company, branch, warehouse and register definitions.
import { z } from 'zod';
import { WarehouseType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { AuthContext } from '@/lib/auth-context';
import { createAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors/app-error';
import { fold } from '@/lib/import/product-import';

const name = z.string({ required_error: 'Ad zorunludur.' }).trim().min(2, 'Ad en az 2 karakter olmalıdır.').max(120);
// Codes are matched against imported files, so they are stored in one casing.
const code = z
  .string({ required_error: 'Kod zorunludur.' })
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9ÇĞİÖŞÜ_-]{2,30}$/, 'Kod 2-30 karakter olmalı; harf, rakam, tire ve alt çizgi kullanın.');
const optional = z.string().trim().max(300).optional().transform((v) => v || null);

export const companySchema = z.object({
  name,
  taxOffice: optional,
  taxNumber: optional,
  phone: optional,
  email: optional,
  address: optional,
});
export const branchSchema = z.object({ companyId: z.string({ required_error: 'Firma seçin.' }), name, code, address: optional });
export const warehouseSchema = z.object({
  branchId: z.string({ required_error: 'Şube seçin.' }),
  name,
  code,
  type: z.nativeEnum(WarehouseType).default('MAIN_WAREHOUSE'),
  address: optional,
});

export async function getOrganization(auth: AuthContext) {
  const where = { tenantId: auth.tenantId };
  const [companies, branches, warehouses, registers] = await Promise.all([
    prisma.company.findMany({ where, orderBy: { createdAt: 'asc' } }),
    prisma.branch.findMany({ where, orderBy: { code: 'asc' } }),
    prisma.warehouse.findMany({
      where,
      include: { locations: { orderBy: { code: 'asc' } } },
      orderBy: { code: 'asc' },
    }),
    prisma.cashRegister.findMany({ where, orderBy: { code: 'asc' } }),
  ]);
  return { companies, branches, warehouses, registers };
}

function audit(auth: AuthContext, action: string, entity: string, entityId: string, details: Record<string, unknown>) {
  return createAuditLog({ tenantId: auth.tenantId, userId: auth.userId, action, entity, entityId, details });
}

// Row level security does not check foreign keys, so a parent's tenant is checked here.
async function assertCompany(auth: AuthContext, id: string) {
  const found = await prisma.company.findFirst({ where: { id, tenantId: auth.tenantId } });
  if (!found) throw new AppError('Firma bulunamadı.', 404);
}

async function assertBranch(auth: AuthContext, id: string) {
  const found = await prisma.branch.findFirst({ where: { id, tenantId: auth.tenantId } });
  if (!found) throw new AppError('Şube bulunamadı.', 404);
}

export async function createCompany(auth: AuthContext, body: unknown) {
  const data = companySchema.parse(body);
  const company = await prisma.company.create({ data: { ...data, tenantId: auth.tenantId } });
  await audit(auth, 'COMPANY_CREATE', 'Company', company.id, { name: company.name });
  return company;
}

export async function updateCompany(auth: AuthContext, id: string, body: unknown) {
  const data = companySchema.parse(body);
  await assertCompany(auth, id);
  const company = await prisma.company.update({ where: { id }, data });
  await audit(auth, 'COMPANY_UPDATE', 'Company', id, data);
  return company;
}

export async function createBranch(auth: AuthContext, body: unknown) {
  const data = branchSchema.parse(body);
  await assertCompany(auth, data.companyId);
  if (await prisma.branch.findFirst({ where: { tenantId: auth.tenantId, code: data.code } })) {
    throw new AppError(`'${data.code}' kodlu şube zaten mevcut.`, 409);
  }
  const branch = await prisma.branch.create({ data: { ...data, tenantId: auth.tenantId } });
  await audit(auth, 'BRANCH_CREATE', 'Branch', branch.id, { code: branch.code, name: branch.name });
  return branch;
}

export async function updateBranch(auth: AuthContext, id: string, body: unknown) {
  const data = branchSchema.pick({ name: true, address: true }).parse(body);
  await assertBranch(auth, id);
  const branch = await prisma.branch.update({ where: { id }, data });
  await audit(auth, 'BRANCH_UPDATE', 'Branch', id, data);
  return branch;
}

export async function createWarehouseDefinition(auth: AuthContext, body: unknown) {
  const data = warehouseSchema.parse(body);
  await assertBranch(auth, data.branchId);
  // An imported file finds a warehouse by its folded code, so two codes must not fold to one.
  const codes = await prisma.warehouse.findMany({ where: { tenantId: auth.tenantId }, select: { code: true } });
  if (codes.some((w) => fold(w.code) === fold(data.code))) {
    throw new AppError(`'${data.code}' kodlu depo zaten mevcut.`, 409);
  }
  const warehouse = await prisma.warehouse.create({ data: { ...data, tenantId: auth.tenantId } });
  await audit(auth, 'WAREHOUSE_CREATE', 'Warehouse', warehouse.id, { code: warehouse.code, name: warehouse.name });
  return warehouse;
}

export async function updateWarehouse(auth: AuthContext, id: string, body: unknown) {
  const data = z.object({ name, type: z.nativeEnum(WarehouseType), address: optional }).parse(body);
  if (!(await prisma.warehouse.findFirst({ where: { id, tenantId: auth.tenantId } }))) {
    throw new AppError('Depo bulunamadı.', 404);
  }
  const warehouse = await prisma.warehouse.update({ where: { id }, data });
  await audit(auth, 'WAREHOUSE_UPDATE', 'Warehouse', id, data);
  return warehouse;
}

export async function updateRegister(auth: AuthContext, id: string, body: unknown) {
  const data = z.object({ name }).parse(body);
  if (!(await prisma.cashRegister.findFirst({ where: { id, tenantId: auth.tenantId } }))) {
    throw new AppError('Kasa bulunamadı.', 404);
  }
  const register = await prisma.cashRegister.update({ where: { id }, data });
  await audit(auth, 'CASH_REGISTER_UPDATE', 'CashRegister', id, data);
  return register;
}
