import React, { useEffect, useRef } from 'react';
import { Message } from '../types';
import { MessageItem } from './MessageItem';
import { Bot, Terminal, ShieldCheck, Zap } from 'lucide-react';

interface ChatAreaProps {
  messages: Message[];
  isStreaming: boolean;
  streamingContent: string;
  onSendStarterPrompt?: (prompt: string) => void;
}

export const ChatArea: React.FC<ChatAreaProps> = ({
  messages,
  isStreaming,
  streamingContent,
  onSendStarterPrompt,
}) => {
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll to bottom when messages or streaming tokens arrive
  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent]);

  const starters = [
    {
      icon: Terminal,
      title: 'Generate Python FastAPI code',
      prompt: 'Write a Python FastAPI WebSocket endpoint with heartbeat ping/pong.',
    },
    {
      icon: Zap,
      title: 'Check Even or Odd in JS',
      prompt: 'Write even odd in js with explanation',
    },
    {
      icon: ShieldCheck,
      title: 'Check Prime in C++',
      prompt: 'Write a prime number checker in C++',
    },
  ];

  if (messages.length === 0 && !isStreaming) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-8 text-center select-none overflow-y-auto">
        <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 mb-3 sm:mb-4 shadow-lg shadow-indigo-600/10">
          <Bot className="w-6 h-6 sm:w-8 sm:h-8" />
        </div>
        <h2 className="text-lg sm:text-2xl font-bold text-slate-100 px-2">How can I assist you today?</h2>
        <p className="text-xs sm:text-sm text-slate-400 max-w-md mt-1.5 mb-6 sm:mb-8 px-4">
          Type your question below or click any of the starter examples to test real-time streaming answers.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 max-w-2xl w-full px-2">
          {starters.map((s, idx) => {
            const Icon = s.icon;
            return (
              <button
                key={idx}
                onClick={() => onSendStarterPrompt && onSendStarterPrompt(s.prompt)}
                className="flex flex-col items-start p-3 sm:p-4 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-indigo-500/50 hover:bg-slate-800/80 transition-all text-left group cursor-pointer shadow-sm active:scale-[0.98]"
              >
                <div className="p-1.5 sm:p-2 rounded-lg bg-indigo-950/60 border border-indigo-800/40 text-indigo-400 mb-2 group-hover:scale-105 transition-transform">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="text-xs font-semibold text-slate-200 group-hover:text-indigo-300">
                  {s.title}
                </div>
                <div className="text-[11px] text-slate-400 mt-1 line-clamp-2">{s.prompt}</div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-2.5 sm:px-4 py-4 sm:py-6">
      <div className="max-w-4xl mx-auto space-y-2">
        {messages.map((msg) => (
          <MessageItem key={msg.id || msg.client_msg_id} message={msg} />
        ))}

        {/* Real-time Streaming message placeholder */}
        {isStreaming && (
          <MessageItem
            message={{
              id: 'streaming-temp',
              conversation_id: '',
              sender: 'assistant',
              content: streamingContent,
              status: 'streaming',
              created_at: new Date().toISOString(),
            }}
            isStreamingCurrent={true}
          />
        )}

        <div ref={scrollEndRef} />
      </div>
    </div>
  );
};
