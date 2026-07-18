import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../lib/auth';
import {
  fetchMessages,
  sendMessage,
  markConversationRead,
  formatTime,
  formatLastSeen,
} from '../lib/chat';
import type { Message, Profile, ConversationWithDetails } from '../lib/supabase';
import { supabase } from '../lib/supabase';
import { Avatar } from './Avatar';
import { Send, ArrowLeft, Loader2, Info } from 'lucide-react';

export function ChatWindow({
  conversationId,
  onBack,
  onShowInfo,
}: {
  conversationId: string;
  onBack: () => void;
  onShowInfo: () => void;
}) {
  const { user, profile } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [members, setMembers] = useState<Profile[]>([]);
  const [conv, setConv] = useState<ConversationWithDetails | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Load conversation + members
  useEffect(() => {
    if (!conversationId) return;
    let cancelled = false;
    (async () => {
      const { data: c } = await supabase
        .from('conversations')
        .select('*')
        .eq('id', conversationId)
        .maybeSingle();
      if (cancelled) return;
      setConv(c as ConversationWithDetails);

      const { data: membs } = await supabase
        .from('conversation_members')
        .select('user_id')
        .eq('conversation_id', conversationId);
      if (!membs || cancelled) return;
      const ids = membs.map((m) => m.user_id);
      const { data: profs } = await supabase
        .from('profiles')
        .select('*')
        .in('id', ids);
      setMembers((profs as Profile[]) ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  // Load messages + subscribe
  useEffect(() => {
    if (!conversationId || !user) return;
    let cancelled = false;
    setLoading(true);
    fetchMessages(conversationId)
      .then((m) => {
        if (cancelled) return;
        setMessages(m);
        markConversationRead(conversationId, user.id);
      })
      .finally(() => !cancelled && setLoading(false));

    const channel = supabase
      .channel(`messages:${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        async (payload) => {
          const newMsg = payload.new as Message;
          if (newMsg.sender_id === user.id) return;
          const { data: sender } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', newMsg.sender_id)
            .maybeSingle();
          setMessages((prev) => [...prev, { ...newMsg, sender: sender as Profile }]);
          markConversationRead(conversationId, user.id);
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [conversationId, user]);

  // Scroll to bottom on new messages
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = text.trim();
    if (!content || busy || !user) return;
    setBusy(true);
    setText('');
    try {
      const msg = await sendMessage(conversationId, user.id, content);
      setMessages((prev) => [...prev, { ...msg, sender: profile as Profile }]);
    } catch (err) {
      console.error('sendMessage', err);
      setText(content);
    } finally {
      setBusy(false);
    }
  };

  const otherMember = members.find((m) => m.id !== user?.id);
  const headerName = conv?.is_group
    ? conv.name || 'Group'
    : otherMember?.display_name || otherMember?.username || 'Unknown';
  const headerAvatar = conv?.is_group ? null : otherMember;
  const subtitle = conv?.is_group
    ? `${members.length} members`
    : otherMember?.is_online
    ? 'online'
    : otherMember?.last_seen
    ? `last seen ${formatLastSeen(otherMember.last_seen)}`
    : 'offline';

  return (
    <div className="flex flex-col h-full bg-[#e5ddd5]/40">
      {/* Header */}
      <div className="px-4 py-3 bg-white border-b border-gray-100 flex items-center gap-3 shrink-0">
        <button
          onClick={onBack}
          className="md:hidden text-gray-500 hover:text-gray-700 p-1"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <Avatar
          profile={headerAvatar}
          name={headerName}
          size={40}
          showOnline={!conv?.is_group}
          isOnline={otherMember?.is_online}
        />
        <div className="flex-1 min-w-0 cursor-pointer" onClick={onShowInfo}>
          <p className="font-semibold text-gray-900 truncate">{headerName}</p>
          <p className="text-xs text-emerald-600 truncate">{subtitle}</p>
        </div>
        <button
          onClick={onShowInfo}
          className="text-gray-400 hover:text-gray-600 p-1"
        >
          <Info className="w-5 h-5" />
        </button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-2">
        {loading && (
          <div className="flex items-center justify-center py-8 text-gray-400">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        )}
        {!loading && messages.length === 0 && (
          <div className="text-center text-gray-400 text-sm py-10">
            No messages yet. Say hello!
          </div>
        )}
        {!loading &&
          messages.map((m, idx) => {
            const mine = m.sender_id === user?.id;
            const prev = messages[idx - 1];
            const showSender =
              conv?.is_group && !mine && (!prev || prev.sender_id !== m.sender_id);
            return (
              <div
                key={m.id}
                className={`flex ${mine ? 'justify-end' : 'justify-start'} ${showSender ? 'mt-3' : ''}`}
              >
                <div
                  className={`max-w-[75%] px-3.5 py-2 rounded-2xl shadow-sm ${
                    mine
                      ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-br-md'
                      : 'bg-white text-gray-900 rounded-bl-md'
                  }`}
                >
                  {showSender && (
                    <p className="text-xs font-semibold text-emerald-600 mb-0.5">
                      {m.sender?.display_name || m.sender?.username || 'Unknown'}
                    </p>
                  )}
                  <p className="text-sm whitespace-pre-wrap break-words">{m.content}</p>
                  <p className={`text-[10px] mt-0.5 text-right ${mine ? 'text-white/70' : 'text-gray-400'}`}>
                    {formatTime(m.created_at)}
                  </p>
                </div>
              </div>
            );
          })}
      </div>

      {/* Composer */}
      <form onSubmit={handleSend} className="px-4 py-3 bg-white border-t border-gray-100 flex items-center gap-2 shrink-0">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a message..."
          className="flex-1 px-4 py-2.5 rounded-full bg-gray-50 border border-transparent focus:bg-white focus:border-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 text-sm transition-all"
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          className="w-11 h-11 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center hover:shadow-lg hover:shadow-emerald-500/30 transition-all disabled:opacity-50 shrink-0"
        >
          {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
        </button>
      </form>
    </div>
  );
}
