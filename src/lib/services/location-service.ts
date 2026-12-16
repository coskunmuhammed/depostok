import { prisma, withTenantTransaction } from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { AppError } from '@/lib/errors/app-error';
import { ShelfPurpose, shelfPurposeColumns } from '@/lib/location-kind';

export interface CreateWarehouseInput {
  tenantId: string;
  userId: string;
  branchId: string;
  name: string;
  code: string;
  type?: 'MAIN_WAREHOUSE' | 'STORE' | 'OUTLET' | 'TRANSIT';
  address?: string;
}

export interface CreateLocationInput {
  tenantId: string;
  userId: string;
  warehouseId: string;
  zone: string;
  aisle: string;
  rack: string;
  shelf: string;
  bin?: string;
  barcode?: string;
  purpose?: ShelfPurpose;
}

export async function createWarehouse(input: CreateWarehouseInput) {
  return withTenantTransaction(input.tenantId, async (tx) => {
    // Cross-tenant check: Verify branch belongs to same tenant
    const branch = await tx.branch.findFirst({
      where: { id: input.branchId, tenantId: input.tenantId },
    });
    if (!branch) {
      throw new AppError('Geçersiz şube veya yetkisiz tenant erişimi.');
    }

    const warehouse = await tx.warehouse.create({
      data: {
        tenantId: input.tenantId,
        branchId: input.branchId,
        name: input.name,
        code: input.code,
        type: input.type || 'MAIN_WAREHOUSE',
        address: input.address,
      },
    });

    await createAuditLog({
      tenantId: input.tenantId,
      userId: input.userId,
      action: 'WAREHOUSE_CREATE',
      entity: 'Warehouse',
      entityId: warehouse.id,
      details: { name: warehouse.name, code: warehouse.code },
    });

    return warehouse;
  });
}

export async function createShelfLocation(input: CreateLocationInput) {
  return withTenantTransaction(input.tenantId, async (tx) => {
    // Cross-tenant check: Verify warehouse belongs to same tenant
    const warehouse = await tx.warehouse.findFirst({
      where: { id: input.warehouseId, tenantId: input.tenantId },
    });
    if (!warehouse) {
      throw new AppError('Geçersiz depo veya yetkisiz tenant erişimi.');
    }

    const code = `${input.zone}-${input.aisle}-${input.rack}-${input.shelf}${input.bin ? '-' + input.bin : ''}`;
    // Location barcodes are unique per tenant, and two warehouses may use the same shelf codes.
    const barcode = input.barcode || `LOC-${warehouse.code}-${code}`;

    // Duplicate check in same warehouse
    const existing = await tx.location.findFirst({
      where: { warehouseId: input.warehouseId, code },
    });
    if (existing) {
      throw new AppError(`Bu depoda '${code}' kodlu raf zaten mevcut.`);
    }

    const location = await tx.location.create({
      data: {
        tenantId: input.tenantId,
        warehouseId: input.warehouseId,
        zone: input.zone,
        aisle: input.aisle,
        rack: input.rack,
        shelf: input.shelf,
        bin: input.bin,
        code,
        barcode,
        ...shelfPurposeColumns(input.purpose ?? 'GENERAL'),
      },
    });

    await createAuditLog({
      tenantId: input.tenantId,
      userId: input.userId,
      action: 'LOCATION_CREATE',
      entity: 'Location',
      entityId: location.id,
      details: { code: location.code, barcode: location.barcode, purpose: location.locationPurpose },
    });

    return location;
  });
}

export async function listLocationsByWarehouse(tenantId: string, warehouseId: string) {
  return withTenantTransaction(tenantId, async (tx) => {
    return tx.location.findMany({
      where: { tenantId, warehouseId },
      orderBy: { code: 'asc' },
    });
  });
}
