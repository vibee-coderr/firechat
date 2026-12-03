/**
 * React hook wrapping `websocketService`.
 *
 * Connects on mount with a token provider, tracks `connected`, disconnects
 * on unmount. Event subscriptions are done by callers via
 * `websocketService.on(...)`; this hook exposes the service.
 */

import { useCallback, useEffect, useState } from 'react';
import { websocketService } from '../services/websocketService.js';

export function useWebSocket(tokenProvider) {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const onOpen = () => setConnected(true);
    const onClose = () => setConnected(false);

    websocketService.on('_open', onOpen);
    websocketService.on('_close', onClose);

    websocketService.connect(tokenProvider);

    return () => {
      websocketService.off('_open', onOpen);
      websocketService.off('_close', onClose);
      websocketService.disconnect();
    };
    // tokenProvider should be stable (useCallback).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendMessage = useCallback(
    (chatId, text) => websocketService.sendMessage(chatId, text),
    []
  );
  const sendTyping = useCallback(
    (chatId, isTyping) => websocketService.sendTyping(chatId, isTyping),
    []
  );

  return { connected, websocketService, sendMessage, sendTyping };
}

export default useWebSocket;
