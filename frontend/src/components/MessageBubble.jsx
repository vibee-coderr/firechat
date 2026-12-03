import { formatMessageTime } from '../utils/chat.js';

export default function MessageBubble({ message, isOwn = false }) {
  const time = formatMessageTime(message.createdAt);

  return (
    <div className={`flex w-full ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`
          max-w-[78%] rounded-2xl px-3.5 py-2 text-sm shadow-soft
          ${
            isOwn
              ? 'rounded-br-md bg-brand-600 text-white'
              : 'rounded-bl-md border border-slate-200 bg-white text-slate-800'
          }
        `}
      >
        <p className="whitespace-pre-wrap break-words">{message.text}</p>
        <div
          className={`mt-1 text-[10px] ${
            isOwn ? 'text-brand-100' : 'text-slate-400'
          }`}
        >
          {time || ' '}
        </div>
      </div>
    </div>
  );
}
