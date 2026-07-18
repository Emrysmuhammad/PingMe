import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './lib/auth';
import { AuthScreen } from './components/AuthScreen';
import { ConversationList } from './components/ConversationList';
import { ChatWindow } from './components/ChatWindow';
import { NewChatModal } from './components/NewChatModal';
import { ProfilePanel } from './components/ProfilePanel';
import { supabase } from './lib/supabase';
import type { ConversationWithDetails } from './lib/supabase';
import { Loader2, MessageCircle } from 'lucide-react';

function AppShell() {
  const { user, profile, loading, signOut } = useAuth();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [activeConv, setActiveConv] = useState<ConversationWithDetails | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Real-time: refresh conversation list when any conversation a user is in updates
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel('conversations-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        () => setRefreshKey((k) => k + 1)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversation_members' },
        () => setRefreshKey((k) => k + 1)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversations' },
        () => setRefreshKey((k) => k + 1)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        () => setRefreshKey((k) => k + 1)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  // Load active conversation details for info panel
  useEffect(() => {
    if (!activeId || !user) {
      setActiveConv(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data: c } = await supabase
        .from('conversations')
        .select('*')
        .eq('id', activeId)
        .maybeSingle();
      if (cancelled || !c) return;
      const { data: membs } = await supabase
        .from('conversation_members')
        .select('conversation_id, user_id, role, joined_at')
        .eq('conversation_id', activeId);
      if (cancelled || !membs) return;
      const ids = membs.map((m) => m.user_id);
      const { data: profs } = await supabase
        .from('profiles')
        .select('*')
        .in('id', ids);
      const profiles = (profs ?? []) as Profile[];
      setActiveConv({
        ...c,
        members: membs.map((m) => ({ ...m, profile: profiles.find((p) => p.id === m.user_id) })),
      } as ConversationWithDetails);
    })();
    return () => {
      cancelled = true;
    };
  }, [activeId, user, refreshKey]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-50 to-teal-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/30">
            <MessageCircle className="w-7 h-7 text-white" strokeWidth={2.5} />
          </div>
          <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
        </div>
      </div>
    );
  }

  if (!user || !profile) {
    return <AuthScreen />;
  }

  return (
    <div className="h-screen w-screen flex bg-gray-100 overflow-hidden">
      {/* Sidebar */}
      <div
        className={`${
          activeId ? 'hidden md:flex' : 'flex'
        } w-full md:w-[360px] lg:w-[400px] shrink-0 border-r border-gray-200`}
      >
        <ConversationList
          activeId={activeId}
          onSelect={setActiveId}
          onNewChat={() => setShowNewChat(true)}
          refreshKey={refreshKey}
        />
      </div>

      {/* Chat area */}
      <div
        className={`${
          activeId ? 'flex' : 'hidden md:flex'
        } flex-1 min-w-0`}
      >
        {activeId ? (
          <ChatWindow
            conversationId={activeId}
            onBack={() => setActiveId(null)}
            onShowInfo={() => setShowInfo(true)}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center bg-gradient-to-br from-emerald-50/50 to-teal-50/50 text-center px-6">
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-xl shadow-emerald-500/30 mb-6">
              <MessageCircle className="w-10 h-10 text-white" strokeWidth={2} />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Welcome to PingMe</h1>
            <p className="text-gray-500 max-w-sm">
              Select a conversation or start a new one. Your messages are private and end-to-end secure.
            </p>
            <button
              onClick={() => setShowNewChat(true)}
              className="mt-6 bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-medium px-6 py-2.5 rounded-xl hover:shadow-lg hover:shadow-emerald-500/30 transition-all"
            >
              Start a new chat
            </button>
          </div>
        )}
      </div>

      {/* Profile button (floating, top-right) */}
      <button
        onClick={() => setShowProfile(true)}
        className="fixed top-4 right-4 z-20 w-10 h-10 rounded-full bg-white shadow-md border border-gray-100 flex items-center justify-center hover:shadow-lg transition-shadow"
        title="Profile"
      >
        <span className="text-gray-700 text-sm font-semibold">
          {(profile.display_name || profile.username).slice(0, 1).toUpperCase()}
        </span>
      </button>

      {showNewChat && (
        <NewChatModal
          onClose={() => setShowNewChat(false)}
          onConversationCreated={(id) => {
            setActiveId(id);
            setRefreshKey((k) => k + 1);
          }}
        />
      )}

      {(showProfile || showInfo) && (
        <ProfilePanel
          conversation={showInfo ? activeConv : null}
          onClose={() => {
            setShowProfile(false);
            setShowInfo(false);
          }}
          onSignOut={signOut}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
