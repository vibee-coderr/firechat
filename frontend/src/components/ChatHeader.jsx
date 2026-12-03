import { Menu } from 'lucide-react';
import OnlineStatus from './OnlineStatus.jsx';

function initials(user) {
  const source = user?.email || user?.uid || '?';
  return source.trim().charAt(0).toUpperCase() || '?';
}

export default function ChatHeader({
  user = null,
  isOnline = false,
  isTyping = false,
  connected = false,
  onOpenSidebar,
}) {
  return (
    <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
      <button
        type="button"
        onClick={onOpenSidebar}
        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 md:hidden"
        aria-label="Open conversations"
      >
        <Menu className="h-5 w-5" />
      </button>

      {user ? (
        <>
          <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
            {initials(user)}
            <span
              className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white ${
                isOnline ? 'bg-emerald-500' : 'bg-slate-300'
              }`}
              aria-hidden="true"
            />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-sm font-semibold text-slate-900">
              {user.email || user.uid}
            </h2>
            <div className="mt-0.5 flex items-center gap-2 text-xs">
              <OnlineStatus isOnline={isOnline} showLabel />
              {isTyping && (
                <span className="font-medium text-brand-600" aria-live="polite">
                  · typing…
                </span>
              )}
            </div>
          </div>
        </>
      ) : (
        <div className="flex-1">
          <h2 className="text-sm font-semibold text-slate-900">Select a conversation</h2>
          <p className="text-xs text-slate-400">Choose someone from the list to start chatting.</p>
        </div>
      )}

      {!connected && (
        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-600">
          Connecting…
        </span>
      )}
    </header>
  );
}
