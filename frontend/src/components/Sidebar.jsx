import { LogOut, MessageCircle, Wifi, WifiOff } from 'lucide-react';
import UserList from './UserList.jsx';

export default function Sidebar({
  users = [],
  usersLoading = false,
  usersError = null,
  selectedUser = null,
  onSelectUser,
  onlineUsers = new Set(),
  currentUser = null,
  onLogout,
  connected = false,
  open = true,
  onClose,
}) {
  return (
    <aside
      className={`
        fixed inset-y-0 left-0 z-30 flex w-80 flex-col border-r border-slate-200 bg-white
        transition-transform duration-200 md:static md:translate-x-0
        ${open ? 'translate-x-0' : '-translate-x-full'}
      `}
      aria-label="Conversations"
    >
      {/* Brand */}
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-soft">
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-base font-bold tracking-tight text-slate-900">FireChat</h1>
            <p className="text-xs text-slate-400">Real-time messaging</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 md:hidden"
          aria-label="Close sidebar"
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>

      {/* Connection status */}
      <div className="flex items-center justify-between px-4 py-2 text-xs">
        <span className="text-slate-400">People</span>
        <span
          className={`inline-flex items-center gap-1 font-medium ${
            connected ? 'text-emerald-600' : 'text-slate-400'
          }`}
        >
          {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
          {connected ? 'Connected' : 'Connecting…'}
        </span>
      </div>

      {/* User list */}
      <div className="flex-1 overflow-y-auto">
        <UserList
          users={users}
          loading={usersLoading}
          error={usersError}
          selectedUser={selectedUser}
          onSelectUser={onSelectUser}
          onlineUsers={onlineUsers}
        />
      </div>

      {/* Current user + logout */}
      <div className="border-t border-slate-100 p-3">
        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-800">
              {currentUser?.email || currentUser?.uid || 'You'}
            </p>
            <p className="text-xs text-slate-400">Signed in</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="rounded-lg p-2 text-slate-500 transition hover:bg-white hover:text-red-600"
            aria-label="Log out"
            title="Log out"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}
