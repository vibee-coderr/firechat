import { useCallback, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { MAX_MESSAGE_LENGTH } from '../utils/chat.js';

/**
 * Message composer. Sends via `onSend(text)`. Emits typing indicators via
 * `onTyping(isTyping)` with a short debounce.
 */
export default function MessageInput({
  onSend,
  onTyping,
  disabled = false,
  placeholder = 'Type a message…',
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const typingTimeout = useRef(null);
  const isTyping = useRef(false);

  const stopTyping = useCallback(() => {
    if (typingTimeout.current) {
      clearTimeout(typingTimeout.current);
      typingTimeout.current = null;
    }
    if (isTyping.current) {
      isTyping.current = false;
      onTyping?.(false);
    }
  }, [onTyping]);

  const startTyping = useCallback(() => {
    if (!isTyping.current) {
      isTyping.current = true;
      onTyping?.(true);
    }
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(stopTyping, 1500);
  }, [onTyping, stopTyping]);

  function handleChange(event) {
    setText(event.target.value);
    if (event.target.value.trim()) startTyping();
    else stopTyping();
  }

  async function handleSend() {
    const value = text.trim();
    if (!value || sending || disabled) return;
    if (value.length > MAX_MESSAGE_LENGTH) return;

    setSending(true);
    stopTyping();
    try {
      await onSend(value);
      setText('');
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  }

  const remaining = MAX_MESSAGE_LENGTH - text.length;
  const canSend = !!text.trim() && !sending && !disabled && text.length <= MAX_MESSAGE_LENGTH;

  return (
    <div className="border-t border-slate-200 bg-white px-4 py-3">
      <div className="mx-auto flex max-w-3xl items-end gap-2">
        <div className="relative flex-1">
          <textarea
            value={text}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            disabled={disabled || sending}
            placeholder={placeholder}
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            aria-label="Message"
            className="max-h-32 min-h-[44px] w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100 disabled:opacity-60"
          />
          {remaining <= 200 && (
            <span
              className={`pointer-events-none absolute bottom-1.5 right-2 text-[10px] ${
                remaining < 0 ? 'text-red-500' : 'text-slate-400'
              }`}
            >
              {remaining}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleSend}
          disabled={!canSend}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-soft transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          aria-label="Send message"
          title="Send (Enter)"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <p className="mx-auto mt-1 max-w-3xl text-[11px] text-slate-400">
        Enter to send · Shift + Enter for a new line
      </p>
    </div>
  );
}
