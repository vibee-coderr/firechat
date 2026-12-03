/**
 * Online/offline indicator. `isOnline` -> green dot, else gray.
 */

export default function OnlineStatus({
  isOnline = false,
  label,
  showLabel = false,
  className = '',
}) {
  const text = label ?? (isOnline ? 'Online' : 'Offline');
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span
        className={`h-2 w-2 rounded-full ${
          isOnline ? 'bg-emerald-500' : 'bg-slate-300'
        }`}
        aria-hidden="true"
      />
      {showLabel && (
        <span className={`text-xs ${isOnline ? 'text-emerald-600' : 'text-slate-400'}`}>
          {text}
        </span>
      )}
      <span className="sr-only">{text}</span>
    </span>
  );
}
