import { prisma } from '@/lib/prisma';

export function escapeCsvCell(value: any): string {
  if (value === null || value === undefined) return '""';
  let str = String(value);

  // Formula Injection Prevention: Prepend single quote if starts with dangerous characters
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  return `"${str.replace(/"/g, '""')}"`;
}

export function generateCsvString(headers: string[], rows: any[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const rowLines = rows.map((row) => row.map(escapeCsvCell).join(','));

  // Prepend UTF-8 BOM for Excel compatibility with Turkish characters
  return '\uFEFF' + [headerLine, ...rowLines].join('\r\n');
}

export async function createReportJob(params: {
  tenantId: string;
  userId: string;
  reportType: string;
  format?: string;
  parameters?: any;
}) {
  return prisma.reportJob.create({
    data: {
      tenantId: params.tenantId,
      userId: params.userId,
      reportType: params.reportType,
      format: params.format || 'PDF',
      status: 'PENDING',
      parameters: params.parameters || undefined,
    },
  });
}
