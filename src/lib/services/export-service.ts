import { prisma } from '@/lib/prisma';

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
