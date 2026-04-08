interface TaskEmptyStateProps {
  loading?: boolean;
}

export function TaskEmptyState({ loading = false }: TaskEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-stone-100">
        {loading ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-stone-300 border-t-stone-500" />
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 11 12 14 22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
          </svg>
        )}
      </div>
      <p className="text-sm text-stone-500">
        {loading ? 'Loading tasks…' : "Nothing here. You're clear."}
      </p>
    </div>
  );
}
