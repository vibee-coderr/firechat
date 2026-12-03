/** Chat helpers shared between frontend and backend conventions. */

/**
 * Consistent one-to-one conversation ID: sorted UIDs joined with "_".
 * Matches backend `generate_chat_id`. No duplicate conversations per pair.
 */
export function generateChatId(uid1, uid2) {
  if (!uid1 || !uid2) throw new Error('Both user IDs are required.');
  if (uid1 === uid2) throw new Error('Cannot chat with yourself.');
  return [uid1, uid2].sort().join('_');
}

/** Deduplicate by message id and sort chronologically. */
export function mergeMessages(existing = [], incoming = []) {
  const byId = new Map();
  for (const message of [...existing, ...incoming]) {
    if (!message || !message.id) continue;
    byId.set(message.id, message);
  }
  return [...byId.values()].sort((a, b) => {
    const ta = a.createdAt || '';
    const tb = b.createdAt || '';
    if (ta !== tb) return ta < tb ? -1 : 1;
    return (a.id || '').localeCompare(b.id || '');
  });
}

/** Format a timestamp for display. */
export function formatMessageTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const MAX_MESSAGE_LENGTH = 4000;
