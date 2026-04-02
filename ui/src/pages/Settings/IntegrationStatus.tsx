import { Integration } from '@/types';
import { formatDate } from '@/lib/utils';

interface IntegrationStatusProps {
  integration: Integration;
}

export function IntegrationStatus({ integration }: IntegrationStatusProps) {
  const isConnected = integration.status === 'connected';

  return (
    <div className="flex items-center justify-between px-5 py-3.5">
      <div>
        <p className="text-sm text-stone-800">{integration.name}</p>
        {integration.lastSyncAt && (
          <p className="text-xs text-stone-400 mt-0.5">Last sync: {formatDate(integration.lastSyncAt)}</p>
        )}
      </div>
      <div className="flex items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
            isConnected ? 'text-green-600' : 'text-stone-400'
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-green-500' : 'bg-stone-300'}`} />
          {isConnected ? 'Connected' : 'Disconnected'}
        </span>
        <button className="text-xs text-stone-400 hover:text-stone-700 ml-2 transition-colors">
          {isConnected ? 'Disconnect' : 'Connect'}
        </button>
      </div>
    </div>
  );
}
