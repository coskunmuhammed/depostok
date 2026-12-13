export type RowStatus = 'create' | 'update' | 'unchanged' | 'skip' | 'error';

export interface ImportRow {
  line: number;
  label: string;
  status: RowStatus;
  messages: string[];
}

export interface ImportReport {
  applied: boolean;
  counts: Record<RowStatus, number>;
  rows: ImportRow[];
}

export function buildReport(rows: ImportRow[], applied: boolean): ImportReport {
  const counts = { create: 0, update: 0, unchanged: 0, skip: 0, error: 0 };
  for (const row of rows) counts[row.status]++;
  return { applied, counts, rows };
}
