import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from './hooks/useAuth';
import { useWebSocket } from './hooks/useWebSocket';
import { AppSettings, Conversation, Message } from './types';
import { api, getBaseUrl } from './services/api';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { ChatArea } from './components/ChatArea';
import { ChatInput } from './components/ChatInput';
import { AuthModal } from './components/AuthModal';
import { SettingsModal } from './components/SettingsModal';
import { AlertCircle, AlertTriangle } from 'lucide-react';

export const App: React.FC = () => {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();

  // Application Settings
  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem('desktop_ai_settings');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {}
    }
    return {
      serverUrl: getBaseUrl(),
      provider: 'mock',
      model: 'mock-assistant-v1',
      apiKey: '',
      systemPrompt: 'You are a helpful, expert AI software engineering assistant.',
      temperature: 0.7,
    };
  });

  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [streamingText, setStreamingText] = useState<string>('');
  const [isLoadingConversations, setIsLoadingConversations] = useState<boolean>(false);
  const [notification, setNotification] = useState<{ type: 'error' | 'warning'; text: string } | null>(null);

  // Show transient banner
  const showBanner = (text: string, type: 'error' | 'warning' = 'error', durationMs = 6000) => {
    setNotification({ text, type });
    setTimeout(() => setNotification(null), durationMs);
  };

  // Load conversations list
  const loadConversations = useCallback(async () => {
    if (!isAuthenticated) return;
    setIsLoadingConversations(true);
    try {
      const list = await api.listConversations();
      setConversations(list);
      if (list.length > 0 && !activeConversationId) {
        setActiveConversationId(list[0].id);
      }
    } catch (err: any) {
      console.warn('Failed to load conversations:', err);
    } finally {
      setIsLoadingConversations(false);
    }
  }, [isAuthenticated, activeConversationId]);

  // Load messages for active conversation
  const loadActiveConversationMessages = useCallback(async (convId: string) => {
    try {
      const details = await api.getConversation(convId);
      setMessages(details.messages);
    } catch (err: any) {
      console.warn(`Failed to load messages for conversation ${convId}:`, err);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      loadConversations();
    } else {
      setConversations([]);
      setMessages([]);
      setActiveConversationId(null);
    }
  }, [isAuthenticated, loadConversations]);

  useEffect(() => {
    if (activeConversationId) {
      loadActiveConversationMessages(activeConversationId);
    } else {
      setMessages([]);
    }
  }, [activeConversationId, loadActiveConversationMessages]);

  // Handle stream chunk from WebSocket
  const handleStreamChunk = useCallback((convId: string, chunk: string, accumulated: string) => {
    setStreamingText(accumulated);
  }, []);

  // Handle stream completion from WebSocket
  const handleStreamComplete = useCallback((convId: string, messageId: string, fullContent: string) => {
    setStreamingText('');
    setMessages((prev) => [
      ...prev,
      {
        id: messageId,
        conversation_id: convId,
        sender: 'assistant',
        content: fullContent,
        status: 'completed',
        provider: settings.provider,
        model: settings.model,
        created_at: new Date().toISOString(),
      },
    ]);
    loadConversations();
  }, [settings.provider, settings.model, loadConversations]);

  // Handle stream abortion
  const handleStreamAborted = useCallback((convId: string) => {
    setStreamingText((prev) => {
      if (prev) {
        setMessages((msgs) => [
          ...msgs,
          {
            id: `aborted-${Date.now()}`,
            conversation_id: convId,
            sender: 'assistant',
            content: prev,
            status: 'cancelled',
            created_at: new Date().toISOString(),
          },
        ]);
      }
      return '';
    });
  }, []);

  // Handle sync events from other windows / sessions
  const handleSyncEvent = useCallback((eventType: string, data: any) => {
    console.log('[Multi-Session Sync] Event received:', eventType, data);
    loadConversations();
    if (activeConversationId && data.conversation_id === activeConversationId) {
      loadActiveConversationMessages(activeConversationId);
    }
  }, [activeConversationId, loadConversations, loadActiveConversationMessages]);

  // WebSocket Hook integration
  const token = isAuthenticated ? localStorage.getItem('access_token') : null;
  const handleRateLimited = useCallback((msg: string, retryAfter: number) => {
    showBanner(msg, 'warning');
  }, []);
  const handleWSError = useCallback((err: string) => {
    showBanner(err, 'error');
  }, []);

  const {
    connectionState,
    reconnectAttempt,
    isStreaming,
    sendMessage,
    stopGeneration,
    reconnectNow,
  } = useWebSocket({
    token,
    onStreamChunk: handleStreamChunk,
    onStreamComplete: handleStreamComplete,
    onStreamAborted: handleStreamAborted,
    onRateLimited: handleRateLimited,
    onError: handleWSError,
    onSyncEvent: handleSyncEvent,
  });

  // Start new conversation
  const handleNewConversation = async () => {
    try {
      const newConv = await api.createConversation('New Conversation');
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(newConv.id);
      setMessages([]);
    } catch (err: any) {
      showBanner(err.message || 'Failed to create conversation');
    }
  };

  // Delete conversation
  const handleDeleteConversation = async (id: string) => {
    try {
      await api.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        const remaining = conversations.filter((c) => c.id !== id);
        setActiveConversationId(remaining.length > 0 ? remaining[0].id : null);
      }
    } catch (err: any) {
      showBanner(err.message || 'Failed to delete conversation');
    }
  };

  // Rename conversation
  const handleRenameConversation = async (newTitle: string) => {
    if (!activeConversationId) return;
    try {
      const updated = await api.updateConversationTitle(activeConversationId, newTitle);
      setConversations((prev) =>
        prev.map((c) => (c.id === activeConversationId ? { ...c, title: updated.title } : c))
      );
    } catch (err: any) {
      showBanner(err.message || 'Failed to rename conversation');
    }
  };

  // Send message
  const handleSendMessage = (content: string) => {
    const clientMsgId = `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

    // Optimistically add user message to UI
    const userMessage: Message = {
      id: `temp-${Date.now()}`,
      conversation_id: activeConversationId || '',
      sender: 'user',
      content,
      status: 'completed',
      client_msg_id: clientMsgId,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMessage]);

    // Send over WebSocket
    sendMessage({
      type: 'chat',
      conversation_id: activeConversationId || undefined,
      content,
      client_msg_id: clientMsgId,
      provider: settings.provider,
      model: settings.model,
      system_prompt: settings.systemPrompt,
      temperature: settings.temperature,
      api_key_override: settings.apiKey || undefined,
    });
  };

  const handleSaveSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);
    localStorage.setItem('desktop_ai_settings', JSON.stringify(newSettings));
  };

  const activeConversation = conversations.find((c) => c.id === activeConversationId) || null;

  if (authLoading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-950 text-slate-400">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-sm font-medium">Initializing Desktop Assistant...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen bg-slate-950 text-slate-100 overflow-hidden font-sans">
      {!isAuthenticated && <AuthModal />}

      {/* Main Sidebar */}
      <Sidebar
        conversations={conversations}
        activeId={activeConversationId}
        onSelectConversation={(id) => setActiveConversationId(id)}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        isLoading={isLoadingConversations}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full min-w-0 bg-slate-950">
        <Header
          currentConversation={activeConversation}
          connectionState={connectionState}
          reconnectAttempt={reconnectAttempt}
          provider={settings.provider}
          model={settings.model}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onReconnect={reconnectNow}
          onRenameConversation={handleRenameConversation}
        />

        {/* Transient Banner (Error / Rate limit) */}
        {notification && (
          <div
            className={`px-4 py-2 text-xs flex items-center gap-2 border-b transition-all ${
              notification.type === 'warning'
                ? 'bg-amber-950/70 border-amber-800/60 text-amber-200'
                : 'bg-rose-950/70 border-rose-800/60 text-rose-200'
            }`}
          >
            {notification.type === 'warning' ? (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{notification.text}</span>
          </div>
        )}

        {/* Chat History & Stream Container */}
        <ChatArea
          messages={messages}
          isStreaming={isStreaming}
          streamingContent={streamingText}
          onSendStarterPrompt={handleSendMessage}
        />

        {/* Input Bar */}
        <ChatInput
          onSendMessage={handleSendMessage}
          onStopGeneration={() => stopGeneration(activeConversationId || undefined)}
          isStreaming={isStreaming}
          disabled={connectionState === 'disconnected'}
        />
      </div>

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onSaveSettings={handleSaveSettings}
      />
    </div>
  );
};
