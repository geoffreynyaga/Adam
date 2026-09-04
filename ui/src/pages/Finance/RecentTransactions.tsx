import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  SortingState,
  useReactTable,
} from '@tanstack/react-table';
import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

import type { Envelope, Transaction } from '@/api/finance.api';
import { cn } from '@/lib/utils';
import { EditTransactionPanel } from './EditTransactionPanel';

interface RecentTransactionsProps {
  transactions: Transaction[];
  envelopes: Envelope[];
}

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 20;

export function RecentTransactions({ transactions, envelopes }: RecentTransactionsProps) {
  const [selected, setSelected] = useState<Transaction | null>(null);
  const [sorting, setSorting] = useState<SortingState>([{ id: 'occurred_at', desc: true }]);
  const [expanded, setExpanded] = useState(false);

  const limit = expanded ? MAX_LIMIT : DEFAULT_LIMIT;
  const data = useMemo(() => transactions.slice(0, limit), [transactions, limit]);
  const envelopeById = useMemo(
    () => new Map(envelopes.map(envelope => [envelope.id, envelope])),
    [envelopes],
  );

  const columns = useMemo<ColumnDef<Transaction>[]>(() => [
    {
      id: 'amount_kes',
      accessorFn: tx => parseFloat(tx.amount_kes),
      header: 'Amount',
      cell: ({ row }) => {
        const tx = row.original;
        const pending = tx.status === 'pending';
        const voided = tx.status === 'voided';
        const colourClass = tx.direction === 'in' ? 'text-green-700' : 'text-ink';
        return (
          <span
            className={cn('text-[13px] font-semibold tracking-[0.01em]', colourClass, pending && 'italic', voided && 'line-through opacity-50')}
            style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
          >
            {tx.direction === 'in' && '+'}{parseFloat(tx.amount_kes).toLocaleString()} KES
          </span>
        );
      },
      sortingFn: 'basic',
    },

    {
      id: 'envelope',
      header: 'Envelope',
      cell: ({ row }) => {
        const tx = row.original;
        if (!tx.envelope) {
          return <span className="text-sm text-mute">—</span>;
        }
        const envelope = envelopeById.get(tx.envelope);
        if (!envelope) {
          return <span className="text-sm text-mute">—</span>;
        }
        return (
          <span
            className="inline-flex rounded-full bg-ink/5 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.04em] text-ink"
            style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
          >
            {envelope.name}
          </span>
        );
      },
      enableSorting: false,
    },
    {
      id: 'status',
      accessorKey: 'status',
      header: 'Status',
      cell: ({ getValue }) => {
        const v = getValue() as string;
        if (v === 'pending') {
          return (
            <span
              className="rounded-full border border-amber-300 px-2 py-0.5 text-[10px] uppercase tracking-[0.06em] text-amber-700"
              style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
            >
              pending
            </span>
          );
        }
        if (v === 'voided') {
          return (
            <span
              className="rounded-full border border-ink/20 px-2 py-0.5 text-[10px] uppercase tracking-[0.06em] text-mute"
              style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
            >
              voided
            </span>
          );
        }
        return null;
      },
      enableSorting: false,
    },
    {
      id: 'counterparty',
      header: 'Counterparty',
      cell: ({ row }) => {
        const tx = row.original;
        const value = tx.counterparty || (tx.counterparty_contact ? String(tx.counterparty_contact) : '');
        const v = String(value ?? '');
        return v
          ? <span className="text-[13px] text-ink">{v}</span>
          : <span className="text-sm text-mute">—</span>;
      },
      enableSorting: false,
    },
    {
      id: 'flags',
      header: '',
      cell: ({ row }) => {
        const tx = row.original;
        return (
          <div className="flex items-center gap-1.5">
            {tx.alcohol_involved && tx.location_class === 'out_of_home' && (
              <span
                className="rounded-full border border-amber-300 px-2 py-0.5 text-[10px] uppercase tracking-[0.06em] text-amber-700"
                style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
              >
                trigger
              </span>
            )}
            {tx.is_cash_advance && (
              <span
                className="rounded-full border border-red-300 px-2 py-0.5 text-[10px] uppercase tracking-[0.06em] text-red-700"
                style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
              >
                cash adv.
              </span>
            )}
          </div>
        );
      },
      enableSorting: false,
    },
    {
      id: 'occurred_at',
      accessorKey: 'occurred_at',
      header: 'Date',
      cell: ({ getValue }) => (
        <span
          className="block text-right text-[10.5px] font-medium tracking-[0.04em] text-mute"
          style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
        >
          {new Date(String(getValue())).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
        </span>
      ),
      sortingFn: 'basic',
    },
  ], [envelopeById]);

  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const rows = table.getRowModel().rows;
  const hasMore = !expanded && transactions.length > DEFAULT_LIMIT;
  const canCollapse = expanded && transactions.length > DEFAULT_LIMIT;

  return (
    <>
      <section>
        {rows.length === 0 ? (
          <p className="text-sm text-mute">No transactions yet this cycle.</p>
        ) : (
          <>
            <div className="divide-y divide-stone-100 overflow-hidden rounded-[16px] border border-ink/15 bg-surface md:hidden">
              {rows.map((row, index) => {
                const tx = row.original;
                const envelope = tx.envelope ? envelopeById.get(tx.envelope) : null;
                const isIn = tx.direction === 'in';
                const amount = `${isIn ? '+' : ''}${parseFloat(tx.amount_kes).toLocaleString()} KES`;
                const counterparty = tx.counterparty || (tx.counterparty_contact ? `#${tx.counterparty_contact}` : '');

                return (
                  <motion.button
                    key={row.id}
                    type="button"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.15, delay: index * 0.02 }}
                    onClick={() => setSelected(tx)}
                    className="block w-full appearance-none border-0 bg-surface px-4 py-3.5 text-left outline-none transition-colors active:bg-surface"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className={cn('truncate text-sm font-semibold', isIn ? 'text-green-700' : 'text-ink')}>
                          {amount}
                        </p>
                        <p className="mt-1 truncate text-xs text-ink-2">
                          {counterparty || envelope?.name || 'No counterparty'}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-[11px] text-mute">
                          {new Date(tx.occurred_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                        </span>
                        {tx.status === 'pending' && (
                          <span className="rounded-full border border-amber-300 px-2 py-0.5 text-[10px] text-amber-700">
                            pending
                          </span>
                        )}
                        {tx.status === 'voided' && (
                          <span className="rounded-full border border-ink/20 px-2 py-0.5 text-[10px] text-mute">
                            voided
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-ink-2">
                      {envelope && (
                        <span className="inline-flex rounded-full border border-ink/15 bg-surface px-2 py-1">
                          {envelope.name}
                        </span>
                      )}
                      {tx.alcohol_involved && tx.location_class === 'out_of_home' && (
                        <span className="inline-flex rounded-full border border-amber-300 px-2 py-1 text-amber-700">
                          trigger
                        </span>
                      )}
                      {tx.is_cash_advance && (
                        <span className="inline-flex rounded-full border border-red-300 px-2 py-1 text-red-700">
                          cash adv.
                        </span>
                      )}
                    </div>
                  </motion.button>
                );
              })}
            </div>

            <div className="hidden overflow-hidden rounded-[16px] border border-ink/15 bg-surface md:block">
              <table className="w-full border-separate border-spacing-0">
              <thead>
                {table.getHeaderGroups().map(hg => (
                  <tr key={hg.id}>
                    {hg.headers.map(h => (
                      <th
                        key={h.id}
                        className="border-b border-ink/15 bg-surface px-4 py-2.5 text-left text-[10px] font-medium uppercase tracking-[0.12em] text-mute first:pl-4 last:pr-4"
                        style={{ fontFamily: 'Zen Kaku Gothic New, ui-monospace, monospace' }}
                      >
                        {h.isPlaceholder ? null : h.column.getCanSort() ? (
                          <button
                            type="button"
                            onClick={h.column.getToggleSortingHandler()}
                            className="inline-flex items-center gap-1 transition-colors hover:text-ink-2"
                          >
                            {flexRender(h.column.columnDef.header, h.getContext())}
                          </button>
                        ) : (
                          <span>{flexRender(h.column.columnDef.header, h.getContext())}</span>
                        )}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <motion.tbody>
                <AnimatePresence>
                  {rows.map((row, index) => (
                    <motion.tr
                      key={row.id}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.15, delay: index * 0.02 }}
                      whileHover={{ x: 3, transition: { duration: 0.12 } }}
                      onClick={() => setSelected(row.original)}
                      className="transition-colors cursor-pointer hover:bg-surface"
                    >
                      {row.getVisibleCells().map(cell => (
                        <td
                          key={cell.id}
                          className="border-b border-ink/10 last:border-b-0 px-4 py-2.5 align-middle"
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </motion.tbody>
              </table>
            </div>
          </>
        )}

        {(hasMore || canCollapse) && (
          <button
            onClick={() => setExpanded(v => !v)}
            className="mt-2 text-[12px] font-medium text-[#D83A2E] hover:text-[#D44A07] md:ml-4"
            style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
          >
            {hasMore
              ? `Show ${Math.min(MAX_LIMIT, transactions.length) - DEFAULT_LIMIT} more`
              : 'Show less'}
          </button>
        )}
      </section>

      <EditTransactionPanel
        transaction={selected}
        envelopes={envelopes}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
