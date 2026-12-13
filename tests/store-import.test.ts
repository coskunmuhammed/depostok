// Intent (the captain's ask): products, sizes, colours, barcodes and prices load from Excel or CSV with
// a preview and a per-row error list; running a file again adds nothing twice; opening stock loads the
// same way. Real route handlers on the runtime database role, so row level security applies.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { NextRequest } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { requireEnv } from './support/env';
import { signJWTToken } from '@/lib/auth';
import { DEFAULT_ROLE_PERMISSIONS } from '@/lib/permissions';
import * as productImport from '@/app/api/v1/import/products/route';
import * as stockImport from '@/app/api/v1/import/opening-stock/route';
import { buildXlsx } from '@/lib/import/template';

const owner = new PrismaClient({ datasources: { db: { url: requireEnv('DATABASE_URL') } } });
const run = `${Date.now()}`;

async function createStore(label: string) {
  const tenant = await owner.tenant.create({ data: { name: `Aktarım ${label}`, code: `IMP-${label}-${run}` } });
  const tenantId = tenant.id;
  const company = await owner.company.create({ data: { tenantId, name: 'Ege Giyim Ltd.' } });
  const branch = await owner.branch.create({ data: { tenantId, companyId: company.id, name: 'Merkez', code: 'MERKEZ' } });
  const warehouse = await owner.warehouse.create({
    data: { tenantId, branchId: branch.id, name: 'Mağaza', code: 'MGZ', type: 'STORE' },
  });
  const location = await owner.location.create({
    data: {
      tenantId, warehouseId: warehouse.id, zone: 'A', aisle: '01', rack: '01', shelf: '01',
      code: 'A-01-01-01', barcode: `IMP-LOC-${label}-${run}`,
    },
  });
  const cookieFor = async (roleName: 'ADMIN' | 'CASHIER') => {
    const role = await owner.role.create({ data: { tenantId, name: roleName } });
    const permissions = await owner.permission.findMany({ where: { code: { in: DEFAULT_ROLE_PERMISSIONS[roleName] } } });
    await owner.rolePermission.createMany({ data: permissions.map((p) => ({ roleId: role.id, permissionId: p.id })) });
    const user = await owner.user.create({
      data: {
        tenantId, name: roleName, email: `${roleName}-${label}-${run}@ege.test`, passwordHash: 'x',
        mustChangePassword: false, userRoles: { create: { roleId: role.id } },
      },
    });
    const token = await signJWTToken({
      userId: user.id, tenantId, email: user.email, name: user.name, roles: [roleName], permissions: [], mustChangePassword: false,
    });
    return `didim_session=${token}`;
  };
  return { tenantId, location, admin: await cookieFor('ADMIN'), cashier: await cookieFor('CASHIER') };
}

let store: Awaited<ReturnType<typeof createStore>>;

async function upload(route: typeof productImport | typeof stockImport, file: Uint8Array | string, mode: 'preview' | 'apply', cookie = store.admin) {
  const form = new FormData();
  form.set('file', new File([typeof file === 'string' ? file : Buffer.from(file)], 'dosya'));
  form.set('mode', mode);
  const response = await route.POST(new NextRequest('http://localhost/api', { method: 'POST', headers: { cookie }, body: form }), { params: Promise.resolve({}) });
  return { status: response.status, body: await response.json() };
}

const counts = async () => {
  const where = { tenantId: store.tenantId };
  return {
    products: await owner.product.count({ where }),
    variants: await owner.productVariant.count({ where }),
    barcodes: await owner.barcode.count({ where }),
    brands: await owner.brand.count({ where }),
    movements: await owner.stockMovement.count({ where }),
  };
};

const HEADER = 'Ürün Kodu;Ürün Adı;Marka;Kategori;Beden;Renk;Barkod;Alış Fiyatı;Satış Fiyatı;KDV %';
// As Excel writes it on a Turkish computer: ";" separated, decimal comma, thousands dot.
const CATALOG = [
  HEADER,
  'KG-100;Keten Gömlek;Sahil;Gömlek;S;Beyaz;8690000000012;210,50;1.250,00;10',
  'KG-100;Keten Gömlek;Sahil;Gömlek;M;Beyaz;;210,50;1.350,00;10',
  'SR-200;"Şort; pamuklu";Sahil;Alt Giyim;M;Koyu Mavi;;90;249,90;',
  'SR-200;"Şort; pamuklu";Sahil;Alt Giyim;M;Koyu Gri;;90;249,90;',
].join('\r\n');

beforeAll(async () => {
  store = await createStore('A');
});

afterAll(async () => {
  await owner.$disconnect();
});

describe('product import', () => {
  it('previews without writing anything', async () => {
    const { body } = await upload(productImport, CATALOG, 'preview');
    expect(body.data.counts).toMatchObject({ create: 4, error: 0 });
    expect(body.data.applied).toBe(false);
    expect(await counts()).toMatchObject({ products: 0, variants: 0, barcodes: 0 });
  });

  it('lists every bad row by its line and writes nothing', async () => {
    const file = [
      HEADER,
      'KG-100;Keten Gömlek;;;S;Beyaz;;210;500;',
      'KG-101;;;;S;Beyaz;;210;bedava;',
      'KG-102;Atlet;;;S;Beyaz;8690000000011;10;20;',
      'KG-100;Keten Gömlek;;;s;BEYAZ;;210;500;',
    ].join('\n');
    const { body } = await upload(productImport, file, 'apply');
    const errors = body.data.rows.filter((r: any) => r.status === 'error');
    expect(errors.map((r: any) => r.line)).toEqual([3, 4, 5]);
    expect(errors[0].messages).toEqual(['Ürün Adı boş.', 'Satış Fiyatı geçerli bir tutar değil: "bedava".']);
    expect(errors[1].messages).toEqual(['13 haneli barkodun kontrol basamağı hatalı (EAN-13).']);
    expect(errors[2].messages).toEqual(['Aynı ürün, beden ve renk 2. satırda da var.']);
    expect(await counts()).toMatchObject({ products: 0, variants: 0, barcodes: 0 });
  });

  it('creates products, variants, barcodes and prices, and adds nothing when the file is sent again', async () => {
    const first = await upload(productImport, CATALOG, 'apply');
    expect(first.body.data.counts).toMatchObject({ create: 4, error: 0 });
    expect(await counts()).toMatchObject({ products: 2, variants: 4, barcodes: 4, brands: 1 });

    const shirt = await owner.product.findFirstOrThrow({
      where: { tenantId: store.tenantId, mainSku: 'KG-100' },
      include: { variants: { include: { barcodes: true }, orderBy: { size: 'desc' } } },
    });
    expect(Number(shirt.salePrice)).toBe(1250);
    expect(Number(shirt.purchasePrice)).toBe(210.5);
    expect(Number(shirt.vatRate)).toBe(10);
    const [small, medium] = shirt.variants;
    expect([small.salePrice, Number(medium.salePrice)]).toEqual([null, 1350]);
    expect(small.barcodes.map((b) => b.code)).toEqual(['8690000000012']);
    expect(medium.barcodes[0].code).toMatch(/^29\d{11}$/);

    const shorts = await owner.productVariant.findMany({ where: { tenantId: store.tenantId, product: { mainSku: 'SR-200' } } });
    expect(shorts.map((v) => v.variantSku).sort()).toEqual(['SR-200-KOY-M', 'SR-200-KOY-M-2']);

    // Two submissions at the same moment, as a double click sends them.
    const again = await Promise.all([upload(productImport, CATALOG, 'apply'), upload(productImport, CATALOG, 'apply')]);
    for (const { body } of again) expect(body.data.counts).toMatchObject({ create: 0, update: 0, unchanged: 4 });
    expect(await counts()).toMatchObject({ products: 2, variants: 4, barcodes: 4, brands: 1 });
  });

  it('updates a changed price once and records it', async () => {
    const changed = CATALOG.replace('1.350,00', '1.400,00');
    const { body } = await upload(productImport, changed, 'apply');
    expect(body.data.counts).toMatchObject({ update: 1, unchanged: 3 });
    const history = await owner.priceHistory.findMany({ where: { tenantId: store.tenantId } });
    expect(history.map((h) => [Number(h.oldPrice), Number(h.newPrice)])).toEqual([[1350, 1400]]);
  });

  it('keeps the price of variants a partial file does not mention', async () => {
    // S carries no price of its own, so it would follow if M's new price moved the product's.
    const file = [HEADER, 'KG-100;Keten Gömlek;;;M;Beyaz;;210,50;1.000;'].join('\n');
    await upload(productImport, file, 'apply');
    const variants = await owner.productVariant.findMany({
      where: { tenantId: store.tenantId, product: { mainSku: 'KG-100' } },
      include: { product: true },
      orderBy: { size: 'desc' },
    });
    expect(variants.map((v) => Number(v.salePrice ?? v.product.salePrice))).toEqual([1250, 1000]);
  });

  it('takes "SIYAH" from an export for the "Siyah" already on file', async () => {
    const row = (color: string, brand: string) => [HEADER, `PL-400;Polo;${brand};;S;${color};;10;20;`].join('\n');
    await upload(productImport, row('Siyah', 'Delik'), 'apply');
    const before = await counts();
    const { body } = await upload(productImport, row('SIYAH', 'DELIK'), 'apply');
    expect(body.data.counts).toMatchObject({ create: 0, unchanged: 1 });
    expect(await counts()).toEqual(before);
  });

  it('shows a product change on a row that only adds a variant', async () => {
    const file = [HEADER, 'PL-400;Polo Yaka;Delik;;M;Siyah;;10;20;'].join('\n');
    const { body } = await upload(productImport, file, 'preview');
    expect(body.data.rows[0]).toMatchObject({
      status: 'create',
      messages: ['Yeni çeşit, barkod otomatik verilecek', 'Ürün adı: Polo → Polo Yaka'],
    });
  });

  it('refuses a barcode that belongs to another variant', async () => {
    const file = [HEADER, 'AT-300;Atlet;;;S;Beyaz;8690000000012;10;20;'].join('\n');
    const { body } = await upload(productImport, file, 'apply');
    expect(body.data.rows[0]).toMatchObject({ status: 'error', messages: ['Bu barkod başka bir ürün çeşidinde kayıtlı.'] });
  });

  it('reads an Excel workbook and a Windows-1254 CSV', async () => {
    const xlsx = buildXlsx([HEADER.split(';'), ['ŞL-1', 'Şal', '', '', 'STD', 'Kırmızı', '8690000000029', '50', '120', '']]);
    expect((await upload(productImport, xlsx, 'apply')).body.data.counts).toMatchObject({ create: 1 });

    // "Ürün Kodu;..." with Ü, ş, ı and İ as single Windows-1254 bytes.
    const bytes: Record<string, number> = { Ü: 0xdc, ü: 0xfc, ş: 0xfe, Ş: 0xde, ı: 0xfd, İ: 0xdd, ö: 0xf6, ç: 0xe7 };
    const text = [HEADER, 'ÇR-1;Çorap;;;STD;Gri;;5;15;'].join('\r\n');
    const encoded = Uint8Array.from(Array.from(text), (char) => bytes[char] ?? (char === 'Ç' ? 0xc7 : char.charCodeAt(0)));
    expect((await upload(productImport, encoded, 'apply')).body.data.counts).toMatchObject({ create: 1 });
    const sock = await owner.product.findFirstOrThrow({ where: { tenantId: store.tenantId, mainSku: 'ÇR-1' } });
    expect(sock.name).toBe('Çorap');
  });

  it('unpacks no more of a workbook than the size the 50 MB limit counted', async () => {
    const bytes = Buffer.from(buildXlsx([HEADER.split(';'), ['ZP-1', 'Zip', '', '', 'STD', 'Gri', '', '1', '2', '']]));
    // A crafted file declares a tiny sheet in the zip directory and unpacks to far more.
    let patched = 0;
    for (let at = 0; (at = bytes.indexOf('PK\u0001\u0002', at)) >= 0; at += 46) {
      const name = bytes.toString('utf8', at + 46, at + 46 + bytes.readUInt16LE(at + 28));
      if (name === 'xl/worksheets/sheet1.xml') patched = bytes.writeUInt32LE(100, at + 24);
    }
    expect(patched).toBeGreaterThan(0);
    const { status } = await upload(productImport, bytes, 'preview');
    expect(status).toBe(400);
  });

  it('is refused to a cashier', async () => {
    const { status } = await upload(productImport, CATALOG, 'apply', store.cashier);
    expect(status).toBe(403);
  });
});

describe('opening stock import', () => {
  const sheet = (...rows: string[]) => ['Ürün Kodu;Beden;Renk;Barkod;Depo Kodu;Raf Kodu;Adet', ...rows].join('\n');
  const COUNTED = sheet('KG-100;S;Beyaz;;MGZ;A-01-01-01;7', ';;;8690000000029;mgz;a-01-01-01;3', 'SR-200;M;Koyu Mavi;;MGZ;A-01-01-01;');
  const onShelf = async () =>
    (await owner.stockBalance.findMany({ where: { tenantId: store.tenantId }, orderBy: { quantity: 'desc' } })).map((b) => b.quantity);

  it('puts the counted quantities on the shelf once, through the stock ledger', async () => {
    const first = await upload(stockImport, COUNTED, 'apply');
    expect(first.body.data.counts).toMatchObject({ create: 2, skip: 1, error: 0 });
    expect(await onShelf()).toEqual([7, 3]);

    const again = await Promise.all([upload(stockImport, COUNTED, 'apply'), upload(stockImport, COUNTED, 'apply')]);
    for (const { body } of again) expect(body.data.counts).toMatchObject({ create: 0, unchanged: 2 });
    expect(await onShelf()).toEqual([7, 3]);
    expect((await counts()).movements).toBe(1);
  });

  it('reads a count sheet a spreadsheet has saved: numbers for barcodes, "i" for a code typed "I"', async () => {
    const warehouse = await owner.warehouse.findFirstOrThrow({ where: { tenantId: store.tenantId } });
    await owner.location.create({
      data: {
        tenantId: store.tenantId, warehouseId: warehouse.id, zone: 'I', aisle: '01', rack: '01', shelf: '01',
        code: 'I-01-01-01', barcode: `IMP-LOC-I-${run}`,
      },
    });
    const file = sheet('KG-100;M;Beyaz;2,9E+12;MGZ;i-01-01-01;4', ';;;8,69E+12;MGZ;İ-01-01-01;4');
    const { body } = await upload(stockImport, file, 'preview');
    expect(body.data.rows[0]).toMatchObject({ status: 'create', messages: ['4 adet girilecek.'] });
    expect(body.data.rows[1].messages).toEqual(['Barkod bilimsel sayıya dönüşmüş. Sütunu "Metin" yapıp barkodu yeniden yazın.']);
  });

  it('refuses another quantity for an entered shelf and an unknown row, writing nothing', async () => {
    const file = sheet('KG-100;S;Beyaz;;MGZ;A-01-01-01;9', 'KG-100;M;Beyaz;;MGZ;Z-99;4', 'SR-200;M;Koyu Gri;;MGZ;A-01-01-01;2');
    const { body } = await upload(stockImport, file, 'apply');
    expect(body.data.rows.map((r: any) => r.status)).toEqual(['error', 'error', 'create']);
    expect(body.data.rows[0].messages[0]).toBe('Açılış stoğu daha önce 7 adet girildi. Farkı sayım veya stok düzeltmeyle girin.');
    expect(body.data.rows[1].messages).toEqual(['Raf bulunamadı: MGZ / Z-99.']);
    expect(await onShelf()).toEqual([7, 3]);
  });
});
