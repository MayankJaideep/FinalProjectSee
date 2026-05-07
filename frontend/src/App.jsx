import React, { useEffect, useMemo, useState } from 'react';
import { LayoutDashboard, MessageSquare, Upload, Clock, Scale, Gavel, CalendarClock, Settings, Plus, History, Pencil, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import ChatInterface from './components/ChatInterface';
import Dashboard from './components/Dashboard';
import PDFUploader from './components/PDFUploader';
import Chronology from './components/Chronology';
import LandingPage from './components/LandingPage';
import ArgumentBuilder from './components/ArgumentBuilder';

import ErrorBoundary from './components/ErrorBoundary';
import { AISettingsPage } from './components/AISettingsPage';
import { resolveActiveAiConfig } from './lib/aiKeyStore';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const CHAT_SESSIONS_KEY = 'lumina_chat_sessions_v1';
const ACTIVE_CHAT_ID_KEY = 'lumina_active_chat_id_v1';
const LEGACY_CHAT_HISTORY_KEY = 'lumina_chat_history';
const DEFAULT_ASSISTANT_MESSAGE = {
  role: 'assistant',
  content: 'Hello! I am Lumina Copilot. How can I help you with your legal research today?',
  isSystem: false,
};

function createChatSession(messages = [DEFAULT_ASSISTANT_MESSAGE]) {
  const now = new Date().toISOString();
  return {
    id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    title: 'New research thread',
    titleManuallyEdited: false,
    createdAt: now,
    updatedAt: now,
    messages,
  };
}

function deriveChatTitle(messages = []) {
  const firstUser = messages.find((message) => message.role === 'user' && !message.isSystem)?.content?.trim();
  if (firstUser) {
    const compact = firstUser.replace(/\s+/g, ' ');
    return compact.length > 38 ? `${compact.slice(0, 38)}...` : compact;
  }
  return 'New research thread';
}

function loadInitialChatState() {
  if (typeof window === 'undefined') {
    const fallback = createChatSession();
    return { sessions: [fallback], activeId: fallback.id };
  }

  try {
    const raw = localStorage.getItem(CHAT_SESSIONS_KEY);
    const activeId = localStorage.getItem(ACTIVE_CHAT_ID_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const normalized = parsed.map((session) => ({
          ...session,
          title: session.title || deriveChatTitle(session.messages),
          titleManuallyEdited: Boolean(session.titleManuallyEdited),
          updatedAt: session.updatedAt || session.createdAt || new Date().toISOString(),
          messages: Array.isArray(session.messages) && session.messages.length > 0 ? session.messages : [DEFAULT_ASSISTANT_MESSAGE],
        }));
        const resolvedId = normalized.some((session) => session.id === activeId) ? activeId : normalized[0].id;
        return { sessions: normalized, activeId: resolvedId };
      }
    }
  } catch {}

  try {
    const legacy = localStorage.getItem(LEGACY_CHAT_HISTORY_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const migrated = createChatSession(parsed);
        migrated.title = deriveChatTitle(parsed);
        return { sessions: [migrated], activeId: migrated.id };
      }
    }
  } catch {}

  const initial = createChatSession();
  return { sessions: [initial], activeId: initial.id };
}

function formatRelativeTime(value) {
  const diffMinutes = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60000));
  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const hours = Math.round(diffMinutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

function App() {
  const [activeTab, setActiveTab] = useState('landing');
  const initialChatState = useMemo(() => loadInitialChatState(), []);
  const [chatSessions, setChatSessions] = useState(initialChatState.sessions);
  const [activeChatId, setActiveChatId] = useState(initialChatState.activeId);

  const tabs = [
    { id: 'chat', label: 'Research Assistant', icon: MessageSquare },
    { id: 'dashboard', label: 'Prediction Dashboard', icon: LayoutDashboard },
    { id: 'chronology', label: 'Case Timeline', icon: Clock },
    { id: 'upload', label: 'Knowledge Base', icon: Upload },
    { id: 'argument', label: 'Argument Builder', icon: Gavel },

    { id: 'settings', label: 'API Settings', icon: Settings },
  ];

  const [health, setHealth] = useState({
    status: 'checking',
    vector_db: 'checking',
    bm25_loaded: false,
    ml_model_loaded: false,
    docs_indexed: 0,
    llm: 'checking'
  });

  useEffect(() => {
    localStorage.setItem(CHAT_SESSIONS_KEY, JSON.stringify(chatSessions));
    localStorage.setItem(ACTIVE_CHAT_ID_KEY, activeChatId);
    localStorage.removeItem(LEGACY_CHAT_HISTORY_KEY);
  }, [chatSessions, activeChatId]);

  useEffect(() => {
    const fetchHealth = async () => {
      const activeAi = resolveActiveAiConfig();
      if (activeAi) {
        setHealth({
          status: 'ok',
          vector_db: 'client',
          bm25_loaded: false,
          ml_model_loaded: false,
          docs_indexed: 0,
          llm: `${activeAi.provider}/${activeAi.model}`,
        });
        return;
      }

      try {
        const res = await axios.get(`${API_URL}/health`);
        setHealth(res.data);
      } catch (err) {
        setHealth(prev => ({ ...prev, status: 'error' }));
      }
    };
    fetchHealth();
    const interval = setInterval(fetchHealth, 30000);
    return () => clearInterval(interval);
  }, []);

  const activeChatSession = chatSessions.find((session) => session.id === activeChatId) || chatSessions[0];

  const updateActiveChatMessages = (messagesOrUpdater) => {
    setChatSessions((previous) => previous.map((session) => {
      if (session.id !== activeChatId) return session;
      const nextMessages = typeof messagesOrUpdater === 'function'
        ? messagesOrUpdater(session.messages)
        : messagesOrUpdater;
      return {
        ...session,
        messages: nextMessages,
        title: session.titleManuallyEdited ? session.title : deriveChatTitle(nextMessages),
        updatedAt: new Date().toISOString(),
      };
    }));
  };

  const createNewChat = () => {
    const session = createChatSession();
    setChatSessions((previous) => [session, ...previous]);
    setActiveChatId(session.id);
    setActiveTab('chat');
  };

  const renameChatSession = (sessionId) => {
    const existing = chatSessions.find((session) => session.id === sessionId);
    if (!existing) return;

    const nextTitle = window.prompt('Rename chat', existing.title)?.trim();
    if (!nextTitle) return;

    setChatSessions((previous) => previous.map((session) => (
      session.id === sessionId
        ? {
            ...session,
            title: nextTitle,
            titleManuallyEdited: true,
            updatedAt: new Date().toISOString(),
          }
        : session
    )));
  };

  const deleteChatSession = (sessionId) => {
    const existing = chatSessions.find((session) => session.id === sessionId);
    if (!existing) return;
    if (!window.confirm(`Delete "${existing.title}"?`)) return;

    setChatSessions((previous) => {
      if (previous.length === 1) {
        const replacement = createChatSession();
        setActiveChatId(replacement.id);
        return [replacement];
      }

      const filtered = previous.filter((session) => session.id !== sessionId);
      if (activeChatId === sessionId && filtered.length > 0) {
        setActiveChatId(filtered[0].id);
      }
      return filtered;
    });
  };

  const orderedChatSessions = [...chatSessions].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

  if (activeTab === 'landing') {
    return <LandingPage onGetStarted={() => setActiveTab('chat')} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50/80 via-white to-purple-50/80 text-nyaya-text font-sans selection:bg-nyaya-accent/30 selection:text-white">
      <div className="fixed top-0 left-0 h-full w-72 bg-gradient-to-b from-nyaya-surface to-indigo-50/50 border-r border-nyaya-border shadow-[4px_0_24px_rgba(0,0,0,0.5)] z-30 flex flex-col overflow-hidden">
        <div className="p-8 border-b border-nyaya-border/50 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-nyaya-text flex items-center justify-center shadow-glow">
              <Scale size={18} className="text-nyaya-bg" />
            </div>
            <h1 className="text-xl font-black tracking-tight text-nyaya-text">
              Lumina<span className="text-nyaya-muted">.ai</span>
            </h1>
          </div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-nyaya-muted/70 mt-3">Copilot Engine</p>
        </div>

        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-5 py-5 space-y-4">
            <nav className="space-y-2.5">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl transition-all duration-300 relative group
                      ${isActive
                        ? 'bg-nyaya-bg border border-nyaya-border/50 text-nyaya-text shadow-sm'
                        : 'text-nyaya-muted hover:bg-nyaya-bg hover:text-nyaya-text border border-transparent hover:border-nyaya-border/30'
                      }`}
                  >
                    <Icon size={20} className={isActive ? 'text-nyaya-primary' : 'text-nyaya-muted group-hover:text-nyaya-primary transition-colors'} />
                    <span className={`text-[15px] ${isActive ? 'font-bold' : 'font-medium'}`}>{tab.label}</span>
                    {isActive && (
                      <motion.div layoutId="activeTabIndicator" className="absolute left-0 w-1 h-8 bg-nyaya-primary rounded-r-full shadow-glow" />
                    )}
                  </button>
                );
              })}
            </nav>

            {activeTab === 'chat' && (
              <div className="rounded-[1.75rem] border border-nyaya-border/50 bg-nyaya-bg/70 backdrop-blur-sm p-4 shadow-inner">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div>
                    <div className="text-[11px] font-black uppercase tracking-[0.18em] text-nyaya-muted/80">Chat History</div>
                    <div className="text-xs text-nyaya-muted mt-1">Switch between saved research threads.</div>
                  </div>
                  <button
                    onClick={createNewChat}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-nyaya-border px-3 py-2 text-[12px] font-bold text-nyaya-text hover:border-nyaya-primary/40 hover:text-nyaya-primary transition-colors shadow-sm shrink-0"
                  >
                    <Plus size={14} />
                    New
                  </button>
                </div>

                <div className="max-h-[34vh] overflow-y-auto custom-scrollbar space-y-2 pr-1">
                  {orderedChatSessions.map((session) => {
                    const isSelected = session.id === activeChatId;
                    const userCount = session.messages.filter((message) => message.role === 'user').length;
                    return (
                      <button
                        key={session.id}
                        onClick={() => setActiveChatId(session.id)}
                        className={`w-full text-left rounded-2xl border px-4 py-3 transition-all ${isSelected ? 'bg-white border-nyaya-primary/40 shadow-sm' : 'bg-white/70 border-nyaya-border/60 hover:bg-white hover:border-nyaya-border'}`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className={`text-[13px] font-bold truncate ${isSelected ? 'text-nyaya-text' : 'text-nyaya-text/90'}`}>{session.title}</div>
                            <div className="text-[11px] text-nyaya-muted mt-1 line-clamp-2">
                              {session.messages.slice().reverse().find((message) => !message.isSystem)?.content || 'No messages yet.'}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
                            <button
                              onClick={(event) => {
                                event.stopPropagation();
                                renameChatSession(session.id);
                              }}
                              className="p-1.5 rounded-lg text-nyaya-muted/80 hover:text-nyaya-primary hover:bg-nyaya-bg transition-colors"
                              title="Rename chat"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              onClick={(event) => {
                                event.stopPropagation();
                                deleteChatSession(session.id);
                              }}
                              className="p-1.5 rounded-lg text-nyaya-muted/80 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Delete chat"
                            >
                              <Trash2 size={13} />
                            </button>
                            <History size={14} className={`${isSelected ? 'text-nyaya-primary' : 'text-nyaya-muted/70'} shrink-0`} />
                          </div>
                        </div>
                        <div className="mt-3 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.14em] text-nyaya-muted/70">
                          <span>{userCount} prompt{userCount === 1 ? '' : 's'}</span>
                          <span>{formatRelativeTime(session.updatedAt)}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="p-5 border-t border-nyaya-border/50 shrink-0 bg-gradient-to-b from-white/20 to-transparent">
          <div className="bg-nyaya-bg rounded-2xl p-4 text-[13px] text-nyaya-muted font-medium border border-nyaya-border/50 shadow-inner">
            <div className="flex items-center justify-between mb-3">
              <span className="text-nyaya-muted/80">System Status</span>
              <span className={`flex items-center gap-1.5 font-bold text-[10px] uppercase tracking-widest px-2 py-1 rounded-md border ${health.status === 'ok' ? 'text-emerald-600 bg-emerald-50 border-emerald-200' : (health.status === 'checking' ? 'text-amber-600 bg-amber-50 border-amber-200' : 'text-rose-600 bg-rose-50 border-rose-200')}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${health.status === 'ok' ? 'bg-emerald-500 animate-pulse' : (health.status === 'checking' ? 'bg-amber-500 animate-pulse' : 'bg-rose-500')} shadow-sm`}></span>
                {health.status === 'ok' ? 'Active' : (health.status === 'checking' ? 'Connecting...' : 'Offline')}
              </span>
            </div>

            <AnimatePresence mode="popLayout">
              <motion.div className="space-y-2 mt-2" layout>
                {[
                  { label: 'Vector DB', val: health.vector_db, isGood: health.vector_db === 'milvus_lite' || health.vector_db === 'connected' || health.vector_db === 'client' },
                  { label: 'LLM Provider', val: health.llm, isGood: health.llm !== 'checking' && health.llm !== 'unavailable' && health.llm !== 'error' },
                  { label: 'BM25 Index', val: health.bm25_loaded ? 'Loaded' : 'Waiting', isGood: health.bm25_loaded },
                  { label: 'Predictive Model', val: health.ml_model_loaded ? 'Ready' : 'Offline', isGood: health.ml_model_loaded }
                ].map(item => (
                  <motion.div key={item.label} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center justify-between text-[11px]">
                    <span className="text-nyaya-muted/70 flex items-center gap-1.5">
                      <div className={`w-1.5 h-1.5 rounded-full ${health.status === 'checking' ? 'bg-amber-400' : (item.isGood ? 'bg-emerald-400' : 'bg-rose-400')}`}></div>
                      {item.label}
                    </span>
                    <span className="text-nyaya-text capitalize">{item.val}</span>
                  </motion.div>
                ))}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
          </div>
        </div>

      <div className="pl-72 min-h-screen relative flex flex-col bg-transparent">
        <header className="sticky top-0 bg-white/60 backdrop-blur-xl border-b border-nyaya-border h-20 flex items-center px-10 z-20">
          <h2 className="text-xl font-bold text-nyaya-text tracking-tight">
            {tabs.find(t => t.id === activeTab)?.label}
          </h2>
        </header>

        <main className={`flex-1 max-w-[90rem] mx-auto w-full relative ${activeTab === 'chat' ? 'p-4 lg:p-6' : 'p-8 lg:p-10'}`}>
          <div className="absolute top-[-10%] right-[-5%] w-[40vw] h-[40vw] rounded-full bg-nyaya-accent/10 blur-[120px] mix-blend-multiply pointer-events-none" />
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, scale: 0.98, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: -10 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            >
              <ErrorBoundary>
                {activeTab === 'chat' && activeChatSession && (
                  <ChatInterface
                    messages={activeChatSession.messages}
                    setMessages={updateActiveChatMessages}
                  />
                )}
                {activeTab === 'dashboard' && <Dashboard />}
                {activeTab === 'chronology' && <Chronology />}
                {activeTab === 'upload' && <PDFUploader />}
                {activeTab === 'argument' && <ArgumentBuilder />}

                {activeTab === 'settings' && <AISettingsPage />}
              </ErrorBoundary>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

export default App;
