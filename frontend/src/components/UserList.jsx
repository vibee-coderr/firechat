import { MessageCircle } from 'lucide-react';
import OnlineStatus from './OnlineStatus.jsx';
import LoadingSpinner from './LoadingSpinner.jsx';

function initials(user) {
  const source = user?.email || user?.uid || '?';
  return source.trim().charAt(0).toUpperCase() || '?';
}

export default function UserList({
  users = [],
  loading = false,
  error = null,
  selectedUser = null,
  onSelectUser,
  onlineUsers = new Set(),
}) {
  if (loading) {
    return <LoadingSpinner label="Loading users…" className="py-8" />;
  }

  if (error) {
    return (
      <div className="m-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (users.length === 0) {
    return (
      <div className="m-3 rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
        <MessageCircle className="mx-auto h-6 w-6 text-slate-300" aria-hidden="true" />
        <p className="mt-2 text-sm font-medium text-slate-600">No other users yet</p>
        <p className="mt-1 text-xs text-slate-400">
          Ask a friend to register, then they'll appear here.
        </p>
      </div>
    );
  }

  return (
    <ul className="space-y-1 px-2 py-2" role="list">
      {users.map((user) => {
        const isSelected = selectedUser?.uid === user.uid;
        const isOnline = onlineUsers.has(user.uid) || user.isOnline;
        return (
          <li key={user.uid}>
            <button
              type="button"
              onClick={() => onSelectUser(user)}
              aria-current={isSelected ? 'true' : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                isSelected
                  ? 'bg-brand-50 ring-1 ring-brand-200'
                  : 'hover:bg-slate-100'
              }`}
            >
              <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
                {initials(user)}
                <span
                  className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white ${
                    isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                  aria-hidden="true"
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-slate-800">
                  {user.email || user.uid}
                </span>
                <span className="block truncate text-xs text-slate-400">
                  {isOnline ? 'Online' : 'Offline'}
                </span>
              </span>
              <OnlineStatus isOnline={isOnline} className="shrink-0" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
