export interface GeneratedExtensionBundle {
  manifestJson: string;
  indexJs: string;
  styleCss: string;
}

export function generateSillyTavernExtension(serverOrigin: string): GeneratedExtensionBundle {
  const cleanOrigin = serverOrigin.replace(/\/$/, '');
  const wsUrl = cleanOrigin.replace(/^http/, 'ws') + '/ws/bridge';

  const manifestJson = JSON.stringify(
    {
      display_name: 'SinnohLens RP Overlay',
      loading_order: 15,
      js: 'index.js',
      css: 'style.css',
      author: 'SinnohLens',
      version: '1.0.0',
      homePage: cleanOrigin,
      auto_update: false,
    },
    null,
    2,
  );

  const indexJs = `// SinnohLens Real-Time RP Overlay for SillyTavern
// Установка: поместите manifest.json, index.js и style.css в
// SillyTavern/public/scripts/extensions/third-party/sinnohlens-overlay/

(function () {
  const OVERLAY_URL = '${cleanOrigin}/?overlayOnly=1';
  const WS_URL = '${wsUrl}';

  let overlayRoot = null;
  let iframeEl = null;
  let ws = null;
  let isMinimized = false;

  function connectBridge() {
    try {
      ws = new WebSocket(WS_URL);
      ws.addEventListener('open', () => {
        console.log('[SinnohLens] WebSocket bridge connected');
        syncLatestChat(6);
      });
      ws.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'rp_action' && msg.payload?.tagText) {
            injectIntoChatInput(msg.payload.tagText);
          }
        } catch (err) {
          console.warn('[SinnohLens] WS parse error:', err);
        }
      });
      ws.addEventListener('close', () => {
        setTimeout(connectBridge, 4000);
      });
    } catch (err) {
      console.warn('[SinnohLens] WebSocket unavailable, using postMessage:', err);
    }
  }

  function injectIntoChatInput(text) {
    const textarea = document.getElementById('send_textarea');
    if (!textarea) return;
    const prefix = textarea.value.trim() ? textarea.value.trim() + ' ' : '';
    textarea.value = prefix + text;
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function forwardToOverlay(payload) {
    if (iframeEl?.contentWindow) {
      iframeEl.contentWindow.postMessage(
        { source: 'sinnohlens-st-ext', type: 'st_message', payload },
        '*',
      );
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'st_message', payload }));
    }
  }

  function syncLatestChat(limit = 6) {
    const ctx = window.SillyTavern?.getContext?.();
    if (!ctx || !Array.isArray(ctx.chat)) return;
    const recent = ctx.chat.slice(-limit).map((m) => ({
      speaker: m.name || (m.is_user ? 'User' : 'Character'),
      isUser: Boolean(m.is_user),
      text: m.mes || '',
    }));
    if (iframeEl?.contentWindow) {
      iframeEl.contentWindow.postMessage(
        { source: 'sinnohlens-st-ext', type: 'st_sync_chat', payload: { messages: recent } },
        '*',
      );
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'st_sync_chat', payload: { messages: recent } }));
    }
  }

  function createOverlayPanel() {
    if (overlayRoot) return;
    overlayRoot = document.createElement('div');
    overlayRoot.id = 'sinnohlens-st-overlay';
    overlayRoot.innerHTML = \`
      <div class="sinnohlens-bar" id="sinnohlens-drag-handle">
        <span class="sinnohlens-title">SinnohLens · 2.5D RP Overlay</span>
        <div class="sinnohlens-actions">
          <button type="button" id="sinnohlens-sync-btn" title="Синхронизировать чат">Sync</button>
          <button type="button" id="sinnohlens-min-btn" title="Свернуть/развернуть">_</button>
        </div>
      </div>
      <iframe id="sinnohlens-frame" src="\${OVERLAY_URL}" allow="xr-spatial-tracking"></iframe>
    \`;
    document.body.appendChild(overlayRoot);
    iframeEl = document.getElementById('sinnohlens-frame');

    const minBtn = document.getElementById('sinnohlens-min-btn');
    minBtn?.addEventListener('click', () => {
      isMinimized = !isMinimized;
      overlayRoot.classList.toggle('is-minimized', isMinimized);
    });

    const syncBtn = document.getElementById('sinnohlens-sync-btn');
    syncBtn?.addEventListener('click', () => syncLatestChat(6));

    enableDragging(overlayRoot, document.getElementById('sinnohlens-drag-handle'));

    window.addEventListener('message', (event) => {
      if (event.data?.source === 'sinnohlens-overlay' && event.data?.type === 'rp_action') {
        injectIntoChatInput(event.data.payload?.tagText || '');
      }
    });
  }

  function enableDragging(panel, handle) {
    if (!panel || !handle) return;
    let dragging = false;
    let offsetX = 0;
    let offsetY = 0;

    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      const rect = panel.getBoundingClientRect();
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
      panel.style.left = rect.left + 'px';
      panel.style.top = rect.top + 'px';
      handle.setPointerCapture(e.pointerId);
    });

    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      panel.style.left = Math.max(8, Math.min(window.innerWidth - 160, e.clientX - offsetX)) + 'px';
      panel.style.top = Math.max(8, Math.min(window.innerHeight - 60, e.clientY - offsetY)) + 'px';
    });

    handle.addEventListener('pointerup', () => {
      dragging = false;
    });
  }

  function handleMessageEvent(messageIndex) {
    const ctx = window.SillyTavern?.getContext?.();
    const message = ctx?.chat?.[messageIndex];
    if (!message || !message.mes) return;
    forwardToOverlay({
      speaker: message.name || (message.is_user ? 'User' : 'Character'),
      isUser: Boolean(message.is_user),
      text: message.mes,
      chatName: ctx.chatId || '',
    });
  }

  jQuery(async () => {
    createOverlayPanel();
    connectBridge();

    const ctx = window.SillyTavern?.getContext?.();
    if (!ctx) return;

    const { eventSource, event_types } = ctx;
    eventSource.on(event_types.MESSAGE_RECEIVED, handleMessageEvent);
    eventSource.on(event_types.MESSAGE_SENT, handleMessageEvent);
    eventSource.on(event_types.CHAT_CHANGED, () => syncLatestChat(6));
  });
})();
`;

  const styleCss = `#sinnohlens-st-overlay {
  position: fixed;
  top: 56px;
  right: 18px;
  width: 470px;
  height: 620px;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  background: #141c2f;
  border: 2px solid #475569;
  border-radius: 12px;
  box-shadow: 0 20px 44px rgba(2, 6, 23, 0.72);
  overflow: hidden;
  resize: both;
}

#sinnohlens-st-overlay.is-minimized {
  height: 40px !important;
  resize: none;
}

#sinnohlens-st-overlay.is-minimized #sinnohlens-frame {
  display: none;
}

.sinnohlens-bar {
  height: 40px;
  padding: 0 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #1e293b;
  border-bottom: 1px solid #334155;
  color: #f8fafc;
  font-size: 12px;
  font-weight: 600;
  cursor: move;
  user-select: none;
}

.sinnohlens-actions {
  display: flex;
  gap: 6px;
}

.sinnohlens-actions button {
  background: #0f172a;
  color: #e2e8f0;
  border: 1px solid #475569;
  border-radius: 6px;
  padding: 2px 8px;
  font-size: 11px;
  cursor: pointer;
}

.sinnohlens-actions button:hover {
  background: #06b6d4;
  color: #0f172a;
}

#sinnohlens-frame {
  flex: 1;
  width: 100%;
  border: 0;
  background: transparent;
}
`;

  return { manifestJson, indexJs, styleCss };
}
