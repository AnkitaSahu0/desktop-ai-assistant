import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './hooks/useAuth';
import { useWebSocket } from './hooks/useWebSocket';
import { AppSettings, Conversation, Message } from './types';
import { api, getBaseUrl } from './services/api';
import { generateClientAIResponse } from './services/clientGenerator';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { ChatArea } from './components/ChatArea';
import { ChatInput } from './components/ChatInput';
import { AuthModal } from './components/AuthModal';
import { SettingsModal } from './components/SettingsModal';
import { AlertCircle, AlertTriangle } from 'lucide-react';

export const App: React.FC = () => {
  const { user, isAuthenticated, isLoading: authLoading, isDemoMode } = useAuth();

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
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [streamingText, setStreamingText] = useState<string>('');
  const [isClientStreaming, setIsClientStreaming] = useState<boolean>(false);
  const [isLoadingConversations, setIsLoadingConversations] = useState<boolean>(false);
  const [notification, setNotification] = useState<{ type: 'error' | 'warning'; text: string } | null>(null);

  const clientStreamTimerRef = useRef<NodeJS.Timeout | null>(null);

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
      if (isDemoMode) {
        const localConvsStr = localStorage.getItem('demo_conversations');
        const localList: Conversation[] = localConvsStr ? JSON.parse(localConvsStr) : [];
        if (localList.length === 0) {
          const defaultConv: Conversation = {
            id: 'demo-conv-1',
            title: 'Getting Started',
            user_id: user?.id || 'demo',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          localList.push(defaultConv);
          localStorage.setItem('demo_conversations', JSON.stringify(localList));
        }
        setConversations(localList);
        if (!activeConversationId && localList.length > 0) {
          setActiveConversationId(localList[0].id);
        }
      } else {
        const list = await api.listConversations();
        setConversations(list);
        if (list.length > 0 && !activeConversationId) {
          setActiveConversationId(list[0].id);
        }
      }
    } catch (err: any) {
      console.warn('Failed to load conversations from backend, using local storage:', err);
    } finally {
      setIsLoadingConversations(false);
    }
  }, [isAuthenticated, isDemoMode, user, activeConversationId]);

  // Load messages for active conversation
  const loadActiveConversationMessages = useCallback(async (convId: string) => {
    if (isDemoMode) {
      const stored = localStorage.getItem(`demo_msgs_${convId}`);
      if (stored) {
        try {
          setMessages(JSON.parse(stored));
        } catch {
          setMessages([]);
        }
      } else {
        setMessages([]);
      }
    } else {
      try {
        const details = await api.getConversation(convId);
        setMessages(details.messages);
      } catch (err: any) {
        console.warn(`Failed to load messages for conversation ${convId}:`, err);
      }
    }
  }, [isDemoMode]);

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
  const token = isAuthenticated && !isDemoMode ? localStorage.getItem('access_token') : null;
  const handleRateLimited = useCallback((msg: string, retryAfter: number) => {
    showBanner(msg, 'warning');
  }, []);
  const handleWSError = useCallback((err: string) => {
    console.warn('WS error notice:', err);
  }, []);

  const {
    connectionState,
    reconnectAttempt,
    isStreaming: isWSStreaming,
    sendMessage,
    stopGeneration: stopWSGeneration,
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

  const effectiveIsStreaming = isWSStreaming || isClientStreaming;
  const effectiveConnectionState = isDemoMode ? 'connected' : connectionState;

  // Start new conversation
  const handleNewConversation = async () => {
    if (isDemoMode) {
      const newConv: Conversation = {
        id: `demo-conv-${Date.now()}`,
        title: 'New Conversation',
        user_id: user?.id || 'demo',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const updated = [newConv, ...conversations];
      setConversations(updated);
      localStorage.setItem('demo_conversations', JSON.stringify(updated));
      setActiveConversationId(newConv.id);
      setMessages([]);
    } else {
      try {
        const newConv = await api.createConversation('New Conversation');
        setConversations((prev) => [newConv, ...prev]);
        setActiveConversationId(newConv.id);
        setMessages([]);
      } catch (err: any) {
        showBanner(err.message || 'Failed to create conversation');
      }
    }
  };

  // Delete conversation
  const handleDeleteConversation = async (id: string) => {
    if (isDemoMode) {
      const remaining = conversations.filter((c) => c.id !== id);
      setConversations(remaining);
      localStorage.setItem('demo_conversations', JSON.stringify(remaining));
      localStorage.removeItem(`demo_msgs_${id}`);
      if (activeConversationId === id) {
        setActiveConversationId(remaining.length > 0 ? remaining[0].id : null);
      }
    } else {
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
    }
  };

  // Rename conversation
  const handleRenameConversation = async (newTitle: string) => {
    if (!activeConversationId) return;
    if (isDemoMode) {
      const updated = conversations.map((c) => (c.id === activeConversationId ? { ...c, title: newTitle } : c));
      setConversations(updated);
      localStorage.setItem('demo_conversations', JSON.stringify(updated));
    } else {
      try {
        const updated = await api.updateConversationTitle(activeConversationId, newTitle);
        setConversations((prev) =>
          prev.map((c) => (c.id === activeConversationId ? { ...c, title: updated.title } : c))
        );
      } catch (err: any) {
        showBanner(err.message || 'Failed to rename conversation');
      }
    }
  };

  // Send message
  const handleSendMessage = (content: string) => {
    const clientMsgId = `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const currentConvId = activeConversationId || (isDemoMode ? 'demo-conv-1' : '');

    // Optimistically add user message to UI
    const userMessage: Message = {
      id: `temp-${Date.now()}`,
      conversation_id: currentConvId,
      sender: 'user',
      content,
      status: 'completed',
      client_msg_id: clientMsgId,
      created_at: new Date().toISOString(),
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    if (isDemoMode) {
      localStorage.setItem(`demo_msgs_${currentConvId}`, JSON.stringify(newMessages));
    }

    // If in Demo Mode or WebSocket offline: stream response client-side
    if (isDemoMode || connectionState !== 'connected') {
      setIsClientStreaming(true);
      setStreamingText('');

      const fullResponse = generateClientAIResponse(content);
      const words = fullResponse.split(' ');
      let currentIndex = 0;
      let accumulated = '';

      clientStreamTimerRef.current = setInterval(() => {
        if (currentIndex < words.length) {
          accumulated += (currentIndex > 0 ? ' ' : '') + words[currentIndex];
          setStreamingText(accumulated);
          currentIndex++;
        } else {
          if (clientStreamTimerRef.current) clearInterval(clientStreamTimerRef.current);
          setIsClientStreaming(false);
          setStreamingText('');

          const assistantMsg: Message = {
            id: `assistant-${Date.now()}`,
            conversation_id: currentConvId,
            sender: 'assistant',
            content: fullResponse,
            status: 'completed',
            provider: settings.provider,
            model: settings.model,
            created_at: new Date().toISOString(),
          };

          setMessages((prev) => {
            const finalMsgs = [...prev, assistantMsg];
            if (isDemoMode) {
              localStorage.setItem(`demo_msgs_${currentConvId}`, JSON.stringify(finalMsgs));
            }
            return finalMsgs;
          });
        }
      }, 25);
      return;
    }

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

  const stopGeneration = (convId?: string) => {
    if (clientStreamTimerRef.current) {
      clearInterval(clientStreamTimerRef.current);
      clientStreamTimerRef.current = null;
      setIsClientStreaming(false);
      setStreamingText((prev) => {
        if (prev) {
          const stoppedMsg: Message = {
            id: `stopped-${Date.now()}`,
            conversation_id: convId || activeConversationId || '',
            sender: 'assistant',
            content: prev,
            status: 'cancelled',
            created_at: new Date().toISOString(),
          };
          setMessages((msgs) => [...msgs, stoppedMsg]);
        }
        return '';
      });
    } else {
      stopWSGeneration(convId);
    }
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
    <div className="flex h-screen w-screen bg-slate-950 text-slate-100 overflow-hidden font-sans relative">
      {!isAuthenticated && <AuthModal />}

      {/* Responsive Sidebar (Desktop + Mobile slide-over drawer) */}
      <Sidebar
        conversations={conversations}
        activeId={activeConversationId}
        onSelectConversation={(id) => setActiveConversationId(id)}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        isLoading={isLoadingConversations}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full min-w-0 bg-slate-950">
        <Header
          currentConversation={activeConversation}
          connectionState={effectiveConnectionState}
          reconnectAttempt={reconnectAttempt}
          provider={settings.provider}
          model={settings.model}
          isMobileSidebarOpen={isMobileSidebarOpen}
          onToggleMobileSidebar={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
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
          isStreaming={effectiveIsStreaming}
          streamingContent={streamingText}
          onSendStarterPrompt={handleSendMessage}
        />

        {/* Input Bar */}
        <ChatInput
          onSendMessage={handleSendMessage}
          onStopGeneration={() => stopGeneration(activeConversationId || undefined)}
          isStreaming={effectiveIsStreaming}
          disabled={false}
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
