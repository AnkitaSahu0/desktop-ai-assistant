import React, { useState } from 'react';
import { ConnectionState, Conversation } from '../types';
import { ConnectionStatus } from './ConnectionStatus';
import { useAuth } from '../hooks/useAuth';
import { Settings, Cpu, LogOut, Edit2, Check, Menu, X } from 'lucide-react';

interface HeaderProps {
  currentConversation: Conversation | null;
  connectionState: ConnectionState;
  reconnectAttempt: number;
  provider: string;
  model: string;
  isMobileSidebarOpen?: boolean;
  onToggleMobileSidebar?: () => void;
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
  isMobileSidebarOpen,
  onToggleMobileSidebar,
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
    <header className="h-14 border-b border-slate-800 bg-slate-900/80 backdrop-blur-md px-3 sm:px-4 flex items-center justify-between z-10 select-none">
      {/* Left: Mobile Hamburger & Active Conversation Info */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {/* Mobile Sidebar Hamburger */}
        {onToggleMobileSidebar && (
          <button
            onClick={onToggleMobileSidebar}
            title={isMobileSidebarOpen ? 'Close Menu' : 'Open Menu'}
            className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors shrink-0"
          >
            {isMobileSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        )}

        {currentConversation ? (
          <div className="flex items-center gap-2 min-w-0">
            {isEditingTitle ? (
              <div className="flex items-center gap-1.5 min-w-0">
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && saveEdit()}
                  autoFocus
                  className="bg-slate-950 border border-indigo-500 rounded px-2 py-0.5 text-xs sm:text-sm text-slate-100 focus:outline-none w-32 sm:w-48"
                />
                <button
                  onClick={saveEdit}
                  className="p-1 text-emerald-400 hover:bg-slate-800 rounded shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2 group cursor-pointer min-w-0" onClick={startEdit}>
                <h1 className="text-xs sm:text-sm font-semibold text-slate-100 truncate max-w-[130px] sm:max-w-xs md:max-w-md">
                  {currentConversation.title}
                </h1>
                <Edit2 className="w-3 h-3 text-slate-500 opacity-60 sm:opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </div>
            )}
          </div>
        ) : (
          <div className="text-xs sm:text-sm font-semibold text-slate-300 truncate">
            Desktop AI Assistant
          </div>
        )}

        {/* Model Badge (Hidden on very small screens) */}
        <div className="hidden lg:flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-800/80 border border-slate-700/60 text-[11px] font-mono text-slate-400 shrink-0">
          <Cpu className="w-3 h-3 text-indigo-400" />
          <span className="capitalize">{provider}</span>
          <span className="text-slate-600">/</span>
          <span className="text-indigo-300">{model}</span>
        </div>
      </div>

      {/* Right: Status, Settings & User */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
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
          <div className="flex items-center gap-1.5 sm:gap-2 pl-1.5 sm:pl-2 border-l border-slate-800">
            <div
              title={`Logged in as ${user.username} (${user.email})`}
              className="flex items-center gap-1.5 text-xs text-slate-300"
            >
              <div className="w-6 h-6 rounded-full bg-indigo-600/40 border border-indigo-500/50 flex items-center justify-center text-indigo-200 font-semibold text-[10px] shrink-0 shadow-sm">
                {user.username.charAt(0).toUpperCase()}
              </div>
              <span className="hidden sm:inline font-medium text-slate-300 max-w-[90px] truncate">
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
