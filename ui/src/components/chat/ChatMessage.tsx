import { ChatMessageType } from '@/types';
import { cn } from '@/lib/utils';
import { ActionCard } from './ActionCard';

interface ChatMessageProps {
  message: ChatMessageType;
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isAI = message.role === 'ai';

  return (
    <div className={cn('flex gap-3', isAI ? 'justify-start' : 'justify-end')}>
      {isAI && (
        <div className="w-7 h-7 rounded-full bg-[#EA580C]/10 flex items-center justify-center flex-shrink-0 mt-0.5">
          <span className="text-[10px] font-bold text-[#EA580C]">A</span>
        </div>
      )}
      <div className={cn('max-w-[70%]', isAI ? '' : '')}>
        <div
          className={cn(
            'px-4 py-2.5 rounded-2xl text-sm leading-relaxed',
            isAI
              ? 'bg-white border border-stone-200 text-stone-800 rounded-tl-sm'
              : 'bg-[#111827] text-white rounded-tr-sm'
          )}
        >
          {message.content}
        </div>
        {message.actionCard && (
          <div className="mt-2">
            <ActionCard data={message.actionCard} />
          </div>
        )}
        <p className="text-[10px] text-stone-300 mt-1 px-1">
          {new Date(message.timestamp).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>
    </div>
  );
}
