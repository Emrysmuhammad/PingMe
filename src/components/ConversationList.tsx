import { useEffect, useState } from 'react';
import { useAuth } from '../lib/auth';
import { fetchConversations, formatTime } from '../lib/chat';
import type { ConversationWithDetails } from '../lib/supabase';
import { Avatar } from './Avatar';
import { MessageCircle, Plus, Search, Loader2 } from 'lucide-react';

export function ConversationList({
  activeId,
  onSelect,
  onNewChat,
  refreshKey,
}: {
  activeId: string | null;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  refreshKey: number;
}) {
  const { user, profile } = useAuth();
  const [conversations, setConversations] = useState<ConversationWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setLoading(true);
    fetchConversations(user.id)
      .then((c) => !cancelled && setConversations(c))
      .catch((e) => console.error('fetchConversations', e))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [user, refreshKey]);

  const getDisplay = (conv: ConversationWithDetails) => {
    if (conv.is_group) return { name: conv.name || 'Group', avatar: null, isOnline: false };
    const other = conv.members.find((m) => m.user_id !== user?.id);
    const p = other?.profile;
    return { name: p?.display_name || p?.username || 'Unknown', avatar: p, isOnline: p?.is_online ?? false };
  };

  const filtered = filter.trim()
    ? conversations.filter((c) =>
        getDisplay(c).name.toLowerCase().includes(filter.toLowerCase())
      )
    : conversations;

  return (
    <div className="flex flex-col h-full bg-white">
      <div className="px-4 pt-4 pb-3 border-b border-gray-100">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-sm">
              <MessageCircle className="w-5 h-5 text-white" strokeWidth={2.5} />
            </div>
            <span className="font-bold text-gray-900 text-lg">PingMe</span>
          </div>
          <button
            onClick={onNewChat}
            className="w-9 h-9 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-600 flex items-center justify-center transition-colors"
            title="New chat"
          >
            <Plus className="w-5 h-5" strokeWidth={2.5} />
          </button>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search chats..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-gray-50 border border-transparent focus:bg-white focus:border-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 text-sm transition-all"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading && (
          <div className="flex items-center justify-center py-10 text-gray-400">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        )}
        {!loading && filtered.length === 0 && (
          <div className="px-4 py-10 text-center">
            <p className="text-sm text-gray-400 mb-3">No conversations yet</p>
            <button
              onClick={onNewChat}
              className="text-sm text-emerald-600 font-medium hover:text-emerald-700"
            >
              Start your first chat
            </button>
          </div>
        )}
        {!loading &&
          filtered.map((conv) => {
            const d = getDisplay(conv);
            const isActive = conv.id === activeId;
            const last = conv.last_message;
            return (
              <button
                key={conv.id}
                onClick={() => onSelect(conv.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 transition-colors text-left border-l-2 ${
                  isActive
                    ? 'bg-emerald-50 border-emerald-500'
                    : 'border-transparent hover:bg-gray-50'
                }`}
              >
                <Avatar
                  profile={d.avatar}
                  name={d.name}
                  size={48}
                  showOnline={!conv.is_group}
                  isOnline={d.isOnline}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className={`font-medium truncate ${isActive ? 'text-emerald-900' : 'text-gray-900'}`}>
                      {d.name}
                    </p>
                    {last && (
                      <span className="text-xs text-gray-400 shrink-0">
                        {formatTime(last.created_at)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-sm text-gray-500 truncate">
                      {last
                        ? `${last.sender_id === user?.id ? 'You: ' : ''}${last.content}`
                        : 'No messages yet'}
                    </p>
                    {(conv.unread_count ?? 0) > 0 && (
                      <span className="bg-emerald-500 text-white text-xs font-semibold rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center shrink-0">
                        {conv.unread_count}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
      </div>

      <div className="px-4 py-3 border-t border-gray-100 flex items-center gap-3">
        <Avatar profile={profile} name={profile?.display_name || profile?.username || ''} size={36} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-900 truncate">
            {profile?.display_name || profile?.username}
          </p>
          <p className="text-xs text-emerald-600 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Online
          </p>
        </div>
      </div>
    </div>
  );
}
