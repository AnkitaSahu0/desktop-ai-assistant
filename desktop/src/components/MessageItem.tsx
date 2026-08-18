import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Message } from '../types';
import { Bot, User, Copy, Check, AlertCircle, StopCircle } from 'lucide-react';

interface MessageItemProps {
  message: Message;
  isStreamingCurrent?: boolean;
}

export const MessageItem: React.FC<MessageItemProps> = ({ message, isStreamingCurrent }) => {
  const isUser = message.sender === 'user';
  const isSystem = message.sender === 'system';

  if (isSystem) {
    return (
      <div className="flex justify-center my-2 px-2">
        <div className="px-3 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-[11px] sm:text-xs text-slate-400 text-center">
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex items-start gap-2 sm:gap-3.5 my-3 sm:my-4 px-1 sm:px-2 select-text ${
        isUser ? 'justify-end' : 'justify-start'
      }`}
    >
      {/* Assistant Avatar */}
      {!isUser && (
        <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0 mt-0.5 shadow-sm">
          <Bot className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </div>
      )}

      {/* Bubble Container */}
      <div
        className={`relative max-w-[92%] sm:max-w-[82%] md:max-w-[75%] rounded-2xl p-3 sm:p-4 shadow-md transition-all ${
          isUser
            ? 'bg-indigo-600 text-white rounded-tr-none'
            : 'bg-slate-900 border border-slate-800 text-slate-100 rounded-tl-none'
        }`}
      >
        {/* Message Content with Markdown */}
        <div className="text-xs sm:text-sm leading-relaxed overflow-x-auto space-y-2">
          {isUser ? (
            <p className="whitespace-pre-wrap">{message.content}</p>
          ) : (
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                code({ node, className, children, ...props }) {
                  const match = /language-(\w+)/.exec(className || '');
                  const codeString = String(children).replace(/\n$/, '');
                  const isInline = !match && !codeString.includes('\n');

                  if (isInline) {
                    return (
                      <code
                        className="px-1.5 py-0.5 rounded bg-slate-950/70 border border-slate-800 text-indigo-300 font-mono text-[11px] sm:text-xs"
                        {...props}
                      >
                        {children}
                      </code>
                    );
                  }

                  return (
                    <CodeBlock language={match ? match[1] : 'code'} value={codeString} />
                  );
                },
                p({ children }) {
                  return <p className="mb-2 last:mb-0">{children}</p>;
                },
                ul({ children }) {
                  return <ul className="list-disc list-inside space-y-1 my-2">{children}</ul>;
                },
                ol({ children }) {
                  return <ol className="list-decimal list-inside space-y-1 my-2">{children}</ol>;
                },
                a({ href, children }) {
                  return (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-indigo-400 hover:text-indigo-300 underline font-medium break-all"
                    >
                      {children}
                    </a>
                  );
                },
              }}
            >
              {message.content || (isStreamingCurrent ? '...' : '')}
            </ReactMarkdown>
          )}

          {/* Streaming blinking cursor */}
          {isStreamingCurrent && (
            <span className="inline-block w-2 h-4 bg-indigo-400 ml-1 translate-y-0.5 animate-pulse" />
          )}
        </div>

        {/* Footer Badges & Status */}
        <div
          className={`flex items-center gap-2 mt-2 pt-1 text-[10px] font-mono select-none ${
            isUser ? 'text-indigo-200/80 justify-end' : 'text-slate-500 justify-start'
          }`}
        >
          {message.status === 'cancelled' && (
            <span className="flex items-center gap-1 text-amber-400">
              <StopCircle className="w-3 h-3" />
              <span>Stopped</span>
            </span>
          )}

          {message.status === 'error' && (
            <span className="flex items-center gap-1 text-rose-400">
              <AlertCircle className="w-3 h-3" />
              <span>Error</span>
            </span>
          )}

          {message.tokens_used ? (
            <span>~{message.tokens_used} tokens</span>
          ) : null}

          {message.provider && (
            <span className="capitalize">{message.provider}</span>
          )}
        </div>
      </div>

      {/* User Avatar */}
      {isUser && (
        <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300 shrink-0 mt-0.5 shadow-sm">
          <User className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </div>
      )}
    </div>
  );
};

// Sub-component: Formatted Code Block with Copy
const CodeBlock: React.FC<{ language: string; value: string }> = ({ language, value }) => {
  const [copied, setCopied] = useState<boolean>(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative my-2.5 sm:my-3 rounded-xl overflow-hidden border border-slate-800 bg-slate-950 max-w-full">
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900 border-b border-slate-800 text-[10px] sm:text-[11px] font-mono text-slate-400">
        <span className="uppercase font-semibold tracking-wide">{language}</span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1 text-slate-400 hover:text-slate-200 transition-colors p-1"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-2.5 sm:p-3.5 overflow-x-auto text-[11px] sm:text-xs text-slate-200 leading-relaxed font-mono">
        <code>{value}</code>
      </pre>
    </div>
  );
};
