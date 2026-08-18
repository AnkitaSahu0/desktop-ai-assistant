import React, { useState } from 'react';
import { ConnectionState, Conversation } from '../types';
import { ConnectionStatus } from './ConnectionStatus';
import { useAuth } from '../hooks/useAuth';
import { Settings, Cpu, User, LogOut, Edit2, Check } from 'lucide-react';

interface HeaderProps {
  currentConversation: Conversation | null;
  connectionState: ConnectionState;
  reconnectAttempt: number;
  provider: string;
  model: string;
  onOpenSettings: () => void;
  onReconnect: () => void;
  onRenameConversation?: (newTitle: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentConversation,
  connectionState,
  reconnectAttempt,
  provider,
  model,
  onOpenSettings,
  onReconnect,
  onRenameConversation,
}) => {
  const { user, logout } = useAuth();
  const [isEditingTitle, setIsEditingTitle] = useState<boolean>(false);
  const [titleInput, setTitleInput] = useState<string>('');

  const startEdit = () => {
    if (!currentConversation) return;
    setTitleInput(currentConversation.title);
    setIsEditingTitle(true);
  };

  const saveEdit = () => {
    if (titleInput.trim() && onRenameConversation && currentConversation) {
      onRenameConversation(titleInput.trim());
    }
    setIsEditingTitle(false);
  };

  return (
    <header className="h-14 border-b border-slate-800 bg-slate-900/60 backdrop-blur-md px-4 flex items-center justify-between z-10 select-none">
      {/* Left: Active Conversation Info */}
      <div className="flex items-center gap-3 min-w-0">
        {currentConversation ? (
          <div className="flex items-center gap-2 min-w-0">
            {isEditingTitle ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && saveEdit()}
                  autoFocus
                  className="bg-slate-950 border border-indigo-500 rounded px-2 py-0.5 text-sm text-slate-100 focus:outline-none"
                />
                <button
                  onClick={saveEdit}
                  className="p-1 text-emerald-400 hover:bg-slate-800 rounded"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 group cursor-pointer" onClick={startEdit}>
                <h1 className="text-sm font-semibold text-slate-100 truncate max-w-xs md:max-w-md">
                  {currentConversation.title}
                </h1>
                <Edit2 className="w-3 h-3 text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            )}
          </div>
        ) : (
          <div className="text-sm font-semibold text-slate-300">Desktop AI Assistant</div>
        )}

        {/* Model Badge */}
        <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-800/80 border border-slate-700/60 text-[11px] font-mono text-slate-400">
          <Cpu className="w-3 h-3 text-indigo-400" />
          <span className="capitalize">{provider}</span>
          <span className="text-slate-600">/</span>
          <span className="text-indigo-300">{model}</span>
        </div>
      </div>

      {/* Right: Status, Settings & User */}
      <div className="flex items-center gap-3">
        <ConnectionStatus
          status={connectionState}
          reconnectAttempt={reconnectAttempt}
          onReconnect={onReconnect}
        />

        <button
          onClick={onOpenSettings}
          title="Settings"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
        >
          <Settings className="w-4 h-4" />
        </button>

        {user && (
          <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
            <div
              title={`Logged in as ${user.username} (${user.email})`}
              className="flex items-center gap-1.5 text-xs text-slate-300"
            >
              <div className="w-6 h-6 rounded-full bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center text-indigo-300 font-semibold text-[10px]">
                {user.username.charAt(0).toUpperCase()}
              </div>
              <span className="hidden md:inline font-medium text-slate-300 max-w-[100px] truncate">
                {user.username}
              </span>
            </div>

            <button
              onClick={logout}
              title="Sign Out"
              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
