'use client';

import React, { useEffect, useState } from 'react';
import { useApi, matchesSearch } from '@/lib/client/use-api';
import { FormError } from '@/components/ui/FormError';
import { MOVEMENT_LABELS, TRANSFER_TYPES } from '@/lib/movement-labels';
import { MOVEMENT_STATUS_LABELS, labelFor } from '@/lib/status-labels';
import { TransferWizard } from './TransferWizard';
import { AppShell } from '@/components/ui/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable, Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Drawer } from '@/components/ui/Drawer';
import { formatDate } from '@/lib/formatters';
import { Plus, Eye } from 'lucide-react';

interface TransferRecord {
  id: string;
  transferNumber: string;
  type: string;
  sourceWarehouse: string;
  targetWarehouse: string;
  itemCount: number;
  status: string;
  createdBy: string;
  createdAt: string;
  lines: any[];
}

function toRecord(movement: any): TransferRecord {
  return {
    id: movement.id,
    transferNumber: movement.movementNumber,
    type: movement.type,
    sourceWarehouse: movement.sourceWarehouse?.name || '-',
    targetWarehouse: movement.targetWarehouse?.name || '-',
    itemCount: movement.items.reduce((sum: number, i: any) => sum + i.quantity, 0),
    status: movement.status,
    createdBy: movement.createdBy?.name || '-',
    createdAt: movement.createdAt,
    lines: movement.items,
  };
}

export default function TransfersPage() {
  const { data, error, isLoading, reload } = useApi<any[]>(
    `/api/v1/stock/movements?type=${TRANSFER_TYPES.join(',')}&limit=100`
  );
  const [search, setSearch] = useState('');
  const [selectedTransfer, setSelectedTransfer] = useState<TransferRecord | null>(null);
  const [isWizardOpen, setIsWizardOpen] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('action') === 'new') setIsWizardOpen(true);
  }, []);

  const transfers = (data || []).map(toRecord);
  const visible = transfers.filter((t) => matchesSearch(search, t.transferNumber, t.sourceWarehouse, t.targetWarehouse));

  const columns: Column<TransferRecord>[] = [
    {
      key: 'transferNumber',
      header: 'Transfer No',
      accessor: (item) => <span className="font-mono font-bold text-slate-900">{item.transferNumber}</span>,
      sortable: true,
    },
    {
      key: 'sourceWarehouse',
      header: 'Kaynak Depo',
      accessor: (item) => <span className="font-semibold text-slate-800">{item.sourceWarehouse}</span>,
    },
    {
      key: 'targetWarehouse',
      header: 'Hedef Depo',
      accessor: (item) => <span className="font-semibold text-slate-800">{item.targetWarehouse}</span>,
    },
    {
      key: 'itemCount',
      header: 'Ürün Adedi',
      accessor: (item) => <span className="font-bold text-slate-900">{item.itemCount} Adet</span>,
      align: 'right',
    },
    {
      key: 'status',
      header: 'Durum',
      accessor: (item) => <StatusBadge status={item.status} label={labelFor(MOVEMENT_STATUS_LABELS, item.status)} />,
      align: 'center',
    },
    {
      key: 'createdBy',
      header: 'Oluşturan',
      accessor: (item) => <span className="text-slate-600">{item.createdBy}</span>,
    },
    {
      key: 'createdAt',
      header: 'Tarih',
      accessor: (item) => <span className="text-slate-500">{formatDate(item.createdAt, true)}</span>,
    },
    {
      key: 'actions',
      header: 'İşlemler',
      accessor: (item) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={() => setSelectedTransfer(item)}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
            title="Transfer Detayı"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
      align: 'right',
    },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Depolar & Raflar Arası Transferler"
        subtitle="Depolar ve raflar arası stok sevkiyatı ve transfer kayıtları (son 100)."
        breadcrumbs={[{ label: 'Transferler' }]}
        actions={
          <button
            type="button"
            onClick={() => setIsWizardOpen(true)}
            className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Yeni Transfer Oluştur</span>
          </button>
        }
      />

      <FormError message={error} />

      <DataTable
        columns={columns}
        data={visible}
        isLoading={isLoading && !data}
        onSearchChange={setSearch}
        keyExtractor={(item) => item.id}
        exportFileName="didim-transfer-listesi"
        searchPlaceholder="Transfer no veya depo arayın (Enter)"
      />

      {isWizardOpen && <TransferWizard onClose={() => setIsWizardOpen(false)} onSaved={reload} />}

      {selectedTransfer && (
        <Drawer isOpen onClose={() => setSelectedTransfer(null)} title={`Transfer Detayı — ${selectedTransfer.transferNumber}`}>
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 border rounded-lg space-y-1">
              <div><strong>İşlem:</strong> {MOVEMENT_LABELS[selectedTransfer.type]}</div>
              <div><strong>Kaynak:</strong> {selectedTransfer.sourceWarehouse}</div>
              <div><strong>Hedef:</strong> {selectedTransfer.targetWarehouse}</div>
              <div><strong>Oluşturan:</strong> {selectedTransfer.createdBy}</div>
              <div><strong>Tarih:</strong> {formatDate(selectedTransfer.createdAt, true)}</div>
            </div>
            <ul className="divide-y divide-slate-100">
              {selectedTransfer.lines.map((line) => (
                <li key={line.id} className="py-2">
                  <div className="font-bold text-slate-900">
                    {line.variant.product.name} ({line.variant.color} - {line.variant.size}) — {line.quantity} Adet
                  </div>
                  <div className="font-mono text-slate-500">
                    {line.sourceLocation?.code} → {line.targetLocation?.code}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </Drawer>
      )}
    </AppShell>
  );
}
