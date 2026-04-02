import { useState, useRef, useEffect } from 'react';
import { ChatMessageType } from '@/types';
import { ChatMessage } from '@/components/chat/ChatMessage';
import { ChatInput } from '@/components/chat/ChatInput';
import { TypingIndicator } from '@/components/chat/TypingIndicator';
import { DUMMY_CHAT_MESSAGES } from '@/data/dummy';

export function Chat() {
  const [messages, setMessages] = useState<ChatMessageType[]>(DUMMY_CHAT_MESSAGES);
  const [typing, setTyping] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typing]);

  function handleSend(content: string) {
    const userMsg: ChatMessageType = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    };
    setMessages(prev => [...prev, userMsg]);
    setTyping(true);

    // Simulate AI response
    setTimeout(() => {
      const aiMsg: ChatMessageType = {
        id: `msg-${Date.now() + 1}`,
        role: 'ai',
        content: "Got it. I'll take note of that. (AI response will be wired up later.)",
        timestamp: new Date().toISOString(),
      };
      setMessages(prev => [...prev, aiMsg]);
      setTyping(false);
    }, 1500);
  }

  return (
    // Chat bypasses PageWrapper — full-height
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex-shrink-0 px-6 py-4 border-b border-stone-100 bg-white">
        <h1 className="text-base font-semibold text-stone-900">ADAM</h1>
        <p className="text-xs text-stone-400">Your AI productivity companion</p>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
        {messages.map(msg => (
          <ChatMessage key={msg.id} message={msg} />
        ))}
        {typing && <TypingIndicator />}
        <div ref={bottomRef} />
      </div>

      <ChatInput onSend={handleSend} disabled={typing} />
    </div>
  );
}
