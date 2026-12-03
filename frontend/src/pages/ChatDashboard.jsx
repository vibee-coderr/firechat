/**
 * Main chat dashboard.
 *
 * - Lists registered users (via FastAPI) and lets you pick one for a
 *   one-to-one conversation. chatId = sorted([myUid, otherUid]).join("_").
 * - Loads chat history via FastAPI (never Firestore directly).
 * - Connects a persistent WebSocket; renders incoming + outgoing messages.
 * - Only the selected conversation's messages are shown.
 * - Deduplicates messages by id; merges real-time + history.
 * - Typing indicators + online/offline presence; error + loading states.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, WifiOff } from 'lucide-react';

import { useAuth } from '../hooks/useAuth.js';
import { useWebSocket } from '../hooks/useWebSocket.js';
import { websocketService } from '../services/websocketService.js';
import { listUsers, getMessages, getApiErrorMessage } from '../services/api.js';
import {
  generateChatId,
  mergeMessages,
  MAX_MESSAGE_LENGTH,
} from '../utils/chat.js';

import Sidebar from '../components/Sidebar.jsx';
import ChatHeader from '../components/ChatHeader.jsx';
import MessageList from '../components/MessageList.jsx';
import MessageInput from '../components/MessageInput.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

export default function ChatDashboard() {
  const { user, logout, getIdToken, syncError } = useAuth();

  // ---- Users ----------------------------------------------------------
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState(null);

  // ---- Conversation selection ----------------------------------------
  const [selectedUser, setSelectedUser] = useState(null);

  // ---- Messages keyed by chatId --------------------------------------
  const [messagesByChat, setMessagesByChat] = useState({});
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(null);

  // ---- Presence / typing ---------------------------------------------
  const [onlineUsers, setOnlineUsers] = useState(() => new Set());
  const [typingByChat, setTypingByChat] = useState({});
  const [socketError, setSocketError] = useState(null);

  // ---- Mobile sidebar -------------------------------------------------
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const myUid = user?.uid ?? null;

  const tokenProvider = useCallback(
    () => (getIdToken ? getIdToken(false) : Promise.resolve(null)),
    [getIdToken]
  );

  const { connected } = useWebSocket(tokenProvider);

  const selectedChatId = useMemo(() => {
    if (!myUid || !selectedUser?.uid) return null;
    return generateChatId(myUid, selectedUser.uid);
  }, [myUid, selectedUser?.uid]);

  const activeSelectedUser = useMemo(() => {
    if (!selectedUser) return null;
    return users.find((u) => u.uid === selectedUser.uid) ?? selectedUser;
  }, [users, selectedUser]);

  const otherUid = activeSelectedUser?.uid ?? selectedUser?.uid ?? null;

  const messages = selectedChatId ? messagesByChat[selectedChatId] || [] : [];

  const isOtherTyping = useMemo(() => {
    if (!selectedChatId) return false;
    const state = typingByChat[selectedChatId];
    return !!(state && state.isTyping && state.userId !== myUid);
  }, [typingByChat, selectedChatId, myUid]);

  const isOtherOnline = useMemo(() => {
    if (!otherUid) return false;
    return onlineUsers.has(otherUid) || !!activeSelectedUser?.isOnline;
  }, [onlineUsers, otherUid, activeSelectedUser]);

  // ---- Load users -----------------------------------------------------
  useEffect(() => {
    let active = true;
    async function loadUsers() {
      setUsersLoading(true);
      setUsersError(null);
      try {
        const data = await listUsers();
        if (!active) return;
        setUsers(data);
        setOnlineUsers((prev) => {
          const next = new Set(prev);
          for (const u of data) {
            if (u.isOnline) next.add(u.uid);
            else next.delete(u.uid);
          }
          return next;
        });
      } catch (error) {
        if (active) setUsersError(getApiErrorMessage(error));
      } finally {
        if (active) setUsersLoading(false);
      }
    }
    loadUsers();
    return () => {
      active = false;
    };
  }, []);

  // ---- Real-time event subscriptions ---------------------------------
  useEffect(() => {
    const onMessage = (msg) => {
      if (!msg || !msg.id || !msg.chatId) return;
      setMessagesByChat((prev) => {
        const list = prev[msg.chatId] || [];
        if (list.some((m) => m.id === msg.id)) return prev; // avoid duplicates
        return { ...prev, [msg.chatId]: mergeMessages(list, [msg]) };
      });
    };

    const onTyping = (event) => {
      if (!event?.chatId) return;
      setTypingByChat((prev) => ({
        ...prev,
        [event.chatId]: { userId: event.userId, isTyping: !!event.isTyping },
      }));
    };

    const onPresence = (event) => {
      if (!event?.userId) return;
      const online = event.status === 'online';
      setOnlineUsers((prev) => {
        const next = new Set(prev);
        if (online) next.add(event.userId);
        else next.delete(event.userId);
        return next;
      });
      setUsers((prev) =>
        prev.map((u) => (u.uid === event.userId ? { ...u, isOnline: online } : u))
      );
    };

    const onError = (event) => {
      setSocketError(event?.message || 'WebSocket error.');
    };

    const offMessage = websocketService.on('message', onMessage);
    const offTyping = websocketService.on('typing', onTyping);
    const offPresence = websocketService.on('presence', onPresence);
    const offError = websocketService.on('error', onError);

    return () => {
      offMessage();
      offTyping();
      offPresence();
      offError();
    };
  }, []);

  // ---- Chat history on conversation switch ---------------------------
  useEffect(() => {
    if (!selectedChatId) return undefined;
    let active = true;

    // Clear typing for this chat when entering.
    setTypingByChat((prev) => {
      const next = { ...prev };
      delete next[selectedChatId];
      return next;
    });

    setHistoryLoading(true);
    setHistoryError(null);

    getMessages(selectedChatId, 50)
      .then((history) => {
        if (!active) return;
        setMessagesByChat((prev) => {
          const existing = prev[selectedChatId] || [];
          return { ...prev, [selectedChatId]: mergeMessages(existing, history) };
        });
      })
      .catch((error) => {
        if (active) setHistoryError(getApiErrorMessage(error));
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedChatId]);

  // ---- Actions --------------------------------------------------------
  const handleSelectUser = useCallback((nextUser) => {
    setSelectedUser(nextUser);
    setSocketError(null);
    setSidebarOpen(false);
  }, []);

  const handleSendMessage = useCallback(
    async (text) => {
      if (!selectedChatId) return;
      const trimmed = text.trim();
      if (!trimmed) return;
      if (trimmed.length > MAX_MESSAGE_LENGTH) {
        setSocketError(`Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`);
        return;
      }
      const ok = websocketService.sendMessage(selectedChatId, trimmed);
      if (!ok) {
        setSocketError('Not connected to the chat server. Please wait or retry.');
      } else {
        setSocketError(null);
      }
    },
    [selectedChatId]
  );

  const handleTyping = useCallback(
    (isTyping) => {
      if (!selectedChatId) return;
      websocketService.sendTyping(selectedChatId, isTyping);
    },
    [selectedChatId]
  );

  const handleLogout = useCallback(async () => {
    websocketService.disconnect();
    await logout();
  }, [logout]);

  // ---- Render ---------------------------------------------------------
  return (
    <div className="flex h-full min-h-0 bg-slate-50">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-slate-900/30 md:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <Sidebar
        users={users}
        usersLoading={usersLoading}
        usersError={usersError}
        selectedUser={selectedUser}
        onSelectUser={handleSelectUser}
        onlineUsers={onlineUsers}
        currentUser={user}
        onLogout={handleLogout}
        connected={connected}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <ChatHeader
          user={activeSelectedUser}
          isOnline={isOtherOnline}
          isTyping={isOtherTyping}
          connected={connected}
          onOpenSidebar={() => setSidebarOpen(true)}
        />

        {/* Banners */}
        {(syncError || socketError || historyError) && (
          <div className="space-y-1 border-b border-red-100 bg-red-50 px-4 py-2">
            {(syncError || socketError || historyError) && (
              <div className="flex items-start gap-2 text-sm text-red-700" role="alert">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{socketError || historyError || syncError}</span>
              </div>
            )}
          </div>
        )}

        {!connected && (
          <div className="flex items-center justify-center gap-2 border-b border-amber-100 bg-amber-50 px-4 py-1.5 text-xs font-medium text-amber-700">
            <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
            Connecting to chat server…
          </div>
        )}

        {selectedUser ? (
          <>
            {historyLoading && messages.length === 0 ? (
              <div className="flex flex-1 items-center justify-center bg-slate-50">
                <LoadingSpinner label="Loading messages…" />
              </div>
            ) : (
              <MessageList
                messages={messages}
                currentUserId={myUid}
                loading={historyLoading}
              />
            )}

            {isOtherTyping && (
              <div className="px-4 py-1 text-xs font-medium text-brand-600" aria-live="polite">
                {activeSelectedUser?.email || 'They'} is typing…
              </div>
            )}

            <MessageInput
              onSend={handleSendMessage}
              onTyping={handleTyping}
              disabled={!connected || !selectedChatId}
              placeholder={
                connected ? 'Type a message…' : 'Connecting to chat server…'
              }
            />
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center bg-slate-50 px-4">
            <div className="max-w-sm text-center">
              <h2 className="text-lg font-semibold text-slate-800">
                Select a conversation
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Choose someone from the list to start a one-to-one chat. Only
                your selected conversation's messages are shown.
              </p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
