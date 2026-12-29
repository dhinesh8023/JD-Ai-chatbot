export function buildWidgetStyles(params: {
  primaryColor: string;
  theme: 'dark' | 'light';
  position: 'bottom-right' | 'bottom-left';
}): string {
  const isDark = params.theme === 'dark';
  const sideRule =
    params.position === 'bottom-left' ? 'left: 18px; right: auto;' : 'right: 18px; left: auto;';
  const panelSideRule =
    params.position === 'bottom-left' ? 'left: 18px; right: auto;' : 'right: 18px; left: auto;';

  return `
:host {
  all: initial;
  font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --jd-primary: ${params.primaryColor};
  --jd-bg: ${isDark ? '#0b0b12' : '#ffffff'};
  --jd-surface: ${isDark ? '#141420' : '#f4f4f8'};
  --jd-surface-2: ${isDark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.05)'};
  --jd-border: ${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.12)'};
  --jd-text: ${isDark ? '#f4f4f5' : '#111827'};
  --jd-muted: ${isDark ? '#a1a1aa' : '#6b7280'};
  --jd-user-text: #ffffff;
}

* {
  box-sizing: border-box;
}

.jd-launcher {
  position: fixed;
  bottom: 18px;
  ${sideRule}
  z-index: 2147483000;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 52px;
  padding: 0 18px;
  border: 1px solid rgba(255,255,255,0.22);
  border-radius: 9999px;
  background: linear-gradient(135deg, var(--jd-primary), #7c3aed);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.38);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.jd-launcher:hover {
  transform: translateY(-2px);
  box-shadow: 0 16px 36px rgba(124, 58, 237, 0.45);
}

.jd-launcher-dot {
  width: 8px;
  height: 8px;
  border-radius: 9999px;
  background: #34d399;
  box-shadow: 0 0 8px #34d399;
}

.jd-window {
  position: fixed;
  bottom: 82px;
  ${panelSideRule}
  z-index: 2147483001;
  width: min(392px, calc(100vw - 24px));
  height: min(610px, calc(100dvh - 104px));
  display: flex;
  flex-direction: column;
  border-radius: 20px;
  border: 1px solid var(--jd-border);
  background: var(--jd-bg);
  color: var(--jd-text);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
  overflow: hidden;
}

.jd-window[hidden] {
  display: none;
}

.jd-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--jd-border);
  background: ${
    isDark
      ? 'linear-gradient(135deg, rgba(124,58,237,0.22), rgba(236,72,153,0.14))'
      : 'linear-gradient(135deg, rgba(124,58,237,0.1), rgba(236,72,153,0.08))'
  };
}

.jd-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.jd-logo {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--jd-primary), #f59e0b);
  color: #fff;
  font-weight: 700;
  font-size: 13px;
}

.jd-title-wrap {
  min-width: 0;
}

.jd-title {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.jd-subtitle {
  margin: 1px 0 0;
  font-size: 11px;
  color: var(--jd-muted);
}

.jd-header-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.jd-icon-btn {
  border: 1px solid var(--jd-border);
  background: var(--jd-surface-2);
  color: var(--jd-text);
  border-radius: 8px;
  padding: 5px 8px;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
}

.jd-icon-btn.active {
  border-color: var(--jd-primary);
  background: rgba(217, 70, 239, 0.22);
}

.jd-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--jd-border);
  background: var(--jd-surface);
}

.jd-mode-group {
  display: inline-flex;
  gap: 4px;
}

.jd-mode-btn {
  border: 1px solid var(--jd-border);
  background: transparent;
  color: var(--jd-muted);
  border-radius: 8px;
  padding: 4px 8px;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
}

.jd-mode-btn.active {
  border-color: var(--jd-primary);
  background: var(--jd-primary);
  color: #ffffff;
}

.jd-select {
  border: 1px solid var(--jd-border);
  background: var(--jd-bg);
  color: var(--jd-text);
  border-radius: 8px;
  padding: 4px 8px;
  font-size: 11px;
  max-width: 140px;
}

.jd-messages {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.jd-welcome {
  border: 1px solid var(--jd-border);
  border-radius: 14px;
  padding: 14px;
  background: var(--jd-surface);
  font-size: 12.5px;
  line-height: 1.5;
}

.jd-welcome h4 {
  margin: 0 0 6px;
  font-size: 13.5px;
}

.jd-welcome p {
  margin: 0;
  color: var(--jd-muted);
}

.jd-suggestions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.jd-chip {
  border: 1px solid var(--jd-border);
  background: var(--jd-surface-2);
  color: var(--jd-text);
  border-radius: 10px;
  padding: 6px 10px;
  font-size: 11.5px;
  text-align: left;
  cursor: pointer;
}

.jd-chip:hover {
  border-color: var(--jd-primary);
}

.jd-msg {
  max-width: 88%;
  border-radius: 14px;
  padding: 9px 12px;
  font-size: 12.5px;
  line-height: 1.48;
  word-wrap: break-word;
  white-space: pre-wrap;
}

.jd-msg.user {
  align-self: flex-end;
  background: linear-gradient(135deg, var(--jd-primary), #7c3aed);
  color: var(--jd-user-text);
}

.jd-msg.assistant {
  align-self: flex-start;
  border: 1px solid var(--jd-border);
  background: var(--jd-surface);
}

.jd-msg-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 6px;
  padding-top: 5px;
  border-top: 1px solid var(--jd-border);
  font-size: 10px;
  color: var(--jd-muted);
}

.jd-sources {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.jd-source-tag {
  font-size: 10px;
  border: 1px solid var(--jd-border);
  border-radius: 6px;
  padding: 2px 6px;
  color: var(--jd-muted);
}

.jd-typing {
  align-self: flex-start;
  border: 1px solid var(--jd-border);
  background: var(--jd-surface);
  border-radius: 12px;
  padding: 7px 11px;
  font-size: 11.5px;
  color: var(--jd-muted);
}

.jd-banner {
  margin: 0 10px 8px;
  padding: 8px 10px;
  border-radius: 10px;
  font-size: 11.5px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.jd-banner.error {
  border: 1px solid rgba(244, 63, 94, 0.45);
  background: rgba(244, 63, 94, 0.14);
  color: ${isDark ? '#fecdd3' : '#9f1239'};
}

.jd-banner.voice {
  border: 1px solid rgba(16, 185, 129, 0.45);
  background: rgba(16, 185, 129, 0.12);
}

.jd-banner-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

.jd-composer {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px;
  border-top: 1px solid var(--jd-border);
  background: var(--jd-surface);
}

.jd-input {
  flex: 1;
  min-width: 0;
  border: 1px solid var(--jd-border);
  background: var(--jd-bg);
  color: var(--jd-text);
  border-radius: 10px;
  padding: 8px 10px;
  font-size: 13px;
  outline: none;
}

.jd-input:focus {
  border-color: var(--jd-primary);
}

.jd-send-btn {
  border: none;
  border-radius: 10px;
  background: linear-gradient(135deg, var(--jd-primary), #7c3aed);
  color: #ffffff;
  padding: 8px 12px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.jd-send-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@media (prefers-reduced-motion: reduce) {
  .jd-launcher,
  .jd-window,
  .jd-dot,
  .jd-send-btn,
  .jd-chip {
    transition: none !important;
    animation: none !important;
  }
}

@media (max-width: 520px) {
  .jd-launcher {
    bottom: max(12px, env(safe-area-inset-bottom));
    ${params.position === 'bottom-left' ? 'left: 12px;' : 'right: 12px;'}
    height: 48px;
    padding: 0 14px;
    font-size: 12px;
  }
  .jd-window {
    left: 8px;
    right: 8px;
    width: auto;
    bottom: max(68px, calc(env(safe-area-inset-bottom) + 60px));
    height: min(76dvh, calc(100dvh - 82px));
    border-radius: 18px;
  }
  .jd-input {
    font-size: 15px;
    min-height: 40px;
  }
  .jd-send-btn {
    min-height: 40px;
    padding: 8px 14px;
  }
}

@media (max-width: 360px) {
  .jd-window {
    left: 6px;
    right: 6px;
    bottom: 62px;
    height: min(80dvh, calc(100dvh - 72px));
  }
  .jd-header {
    padding: 10px 10px;
  }
  .jd-composer {
    padding: 8px;
    gap: 5px;
  }
}
`;
}
