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
        const colourClass = tx.direction === 'in' ? 'text-green-700' : 'text-stone-800';
        return (
          <span className={cn('text-sm', colourClass, pending && 'italic', voided && 'line-through opacity-50')}>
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
          return <span className="text-sm text-stone-300">—</span>;
        }
        const envelope = envelopeById.get(tx.envelope);
        if (!envelope) {
          return <span className="text-sm text-stone-300">—</span>;
        }
        return (
          <div className="flex flex-col">
            <span className="text-sm text-stone-700">{envelope.name}</span>
            <span className="text-[11px] uppercase tracking-wide text-stone-400">{envelope.category}</span>
          </div>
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
            <span className="text-xs border border-amber-300 text-amber-700 rounded px-1.5 py-0.5">
              pending
            </span>
          );
        }
        if (v === 'voided') {
          return (
            <span className="text-xs border border-stone-300 text-stone-400 rounded px-1.5 py-0.5">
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
        return v ? <span className="text-sm text-stone-600">{v}</span> : <span className="text-sm text-stone-300">—</span>;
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
              <span className="text-xs border border-amber-300 text-amber-700 rounded px-1.5 py-0.5">
                trigger
              </span>
            )}
            {tx.is_cash_advance && (
              <span className="text-xs border border-red-300 text-red-700 rounded px-1.5 py-0.5">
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
        <span className="text-xs text-stone-400">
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
          <p className="text-sm text-stone-400">No transactions yet this cycle.</p>
        ) : (
          <div className="overflow-hidden rounded-[16px] border border-stone-200 bg-white">
            <table className="w-full border-separate border-spacing-0">
              <thead>
                {table.getHeaderGroups().map(hg => (
                  <tr key={hg.id}>
                    {hg.headers.map(h => (
                      <th
                        key={h.id}
                        className="border-b border-stone-200 bg-stone-50 px-4 py-2.5 text-left text-[11px] font-bold uppercase tracking-[0.15em] text-stone-400 first:pl-4 last:pr-4"
                      >
                        {h.isPlaceholder ? null : h.column.getCanSort() ? (
                          <button
                            type="button"
                            onClick={h.column.getToggleSortingHandler()}
                            className="inline-flex items-center gap-1 transition-colors hover:text-stone-600"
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
                      className="transition-colors cursor-pointer hover:bg-stone-50"
                    >
                      {row.getVisibleCells().map(cell => (
                        <td
                          key={cell.id}
                          className="border-b border-stone-100 last:border-b-0 px-4 py-2.5 align-middle"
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
        )}

        {(hasMore || canCollapse) && (
          <button
            onClick={() => setExpanded(v => !v)}
            className="mt-2 text-xs text-stone-400 hover:text-stone-700"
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
