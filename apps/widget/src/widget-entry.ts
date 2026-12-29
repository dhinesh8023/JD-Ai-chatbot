import { buildWidgetStyles } from './widget-styles';

export interface JDAIWidgetOptions {
  apiBase?: string;
  widgetKey?: string;
  position?: 'bottom-right' | 'bottom-left';
  primaryColor?: string;
  theme?: 'dark' | 'light';
  chatbotTitle?: string;
  welcomeMessage?: string;
  initialSuggestions?: string[];
  defaultLanguage?: string;
  defaultMode?: 'auto' | 'personal' | 'professional';
}

interface WidgetMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  detectedLanguage?: string;
  effectiveMode?: string;
  sources?: Array<{ id: string; title: string; verificationStatus: string }>;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0?: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}
interface SpeechRecognitionErrorLike extends Event {
  error: string;
}
interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    JDAIWidgetConfig?: JDAIWidgetOptions;
    JDAIWidget?: {
      init: (opts?: JDAIWidgetOptions) => void;
      open: () => void;
      close: () => void;
      destroy: () => void;
    };
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  }
}

const DEFAULT_SUGGESTIONS = [
  'Who is Dhinesh Jayavel?',
  'What technologies does he know?',
  'Tell me about his projects.',
  'Dhinesh enna projects pannirukaaru?',
];

function readScriptConfig(): JDAIWidgetOptions {
  const scriptEl =
    document.currentScript instanceof HTMLScriptElement
      ? document.currentScript
      : (document.querySelector('script[src*="jd-ai-widget.js"]') as HTMLScriptElement | null);

  const d = scriptEl?.dataset;
  const globalCfg = window.JDAIWidgetConfig ?? {};

  const rawSuggestions = d?.suggestions
    ? d.suggestions
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

  let inferredApiBase = '';
  if (scriptEl?.src) {
    try {
      const scriptUrl = new URL(scriptEl.src, window.location.href);
      // If script is served directly by JD-AI backend (/jd-ai-widget.js), default API calls to its origin
      if (scriptUrl.port !== '5175') {
        inferredApiBase = scriptUrl.origin;
      }
    } catch {
      // ignore invalid script URL
    }
  }
  if (!inferredApiBase) {
    const isLocalHost =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    inferredApiBase = isLocalHost ? 'http://127.0.0.1:5000' : window.location.origin;
  }

  return {
    apiBase: (d?.apiBase ?? globalCfg.apiBase ?? inferredApiBase).replace(/\/$/, ''),
    widgetKey: d?.widgetKey ?? globalCfg.widgetKey ?? 'jd-widget-demo',
    position:
      d?.position === 'bottom-left' || globalCfg.position === 'bottom-left'
        ? 'bottom-left'
        : 'bottom-right',
    primaryColor: d?.primaryColor ?? globalCfg.primaryColor ?? '#d946ef',
    theme: d?.theme === 'light' || globalCfg.theme === 'light' ? 'light' : 'dark',
    chatbotTitle: d?.title ?? globalCfg.chatbotTitle ?? 'JD-AI Assistant',
    welcomeMessage:
      d?.welcome ??
      globalCfg.welcomeMessage ??
      "Hey! I'm JD-AI, the digital twin of Dhinesh Jayavel. Ask me about skills, projects, education, or experience.",
    initialSuggestions:
      rawSuggestions ?? globalCfg.initialSuggestions ?? DEFAULT_SUGGESTIONS,
    defaultLanguage: d?.defaultLanguage ?? globalCfg.defaultLanguage ?? 'auto',
    defaultMode:
      d?.defaultMode === 'personal' || d?.defaultMode === 'professional'
        ? d.defaultMode
        : (globalCfg.defaultMode ?? 'auto'),
  };
}

function resolveSpeechLocale(lang: string): string {
  if (lang === 'ta') return 'ta-IN';
  if (lang === 'hi') return 'hi-IN';
  return 'en-IN';
}

function createWidgetInstance(opts: JDAIWidgetOptions) {
  const existing = document.getElementById('jd-ai-widget-host');
  if (existing) existing.remove();

  const config: Required<JDAIWidgetOptions> = {
    apiBase: (opts.apiBase ?? 'http://127.0.0.1:5000').replace(/\/$/, ''),
    widgetKey: opts.widgetKey ?? 'jd-widget-demo',
    position: opts.position ?? 'bottom-right',
    primaryColor: opts.primaryColor ?? '#d946ef',
    theme: opts.theme ?? 'dark',
    chatbotTitle: opts.chatbotTitle ?? 'JD-AI Assistant',
    welcomeMessage:
      opts.welcomeMessage ??
      "Hey! I'm JD-AI, the digital twin of Dhinesh Jayavel. Ask me anything!",
    initialSuggestions: opts.initialSuggestions ?? DEFAULT_SUGGESTIONS,
    defaultLanguage: opts.defaultLanguage ?? 'auto',
    defaultMode: opts.defaultMode ?? 'auto',
  };

  const sessionStorageKey = `jd_ai_widget_session_${config.widgetKey}`;
  let sessionId = '';
  try {
    sessionId = localStorage.getItem(sessionStorageKey) || crypto.randomUUID();
    localStorage.setItem(sessionStorageKey, sessionId);
  } catch {
    sessionId = `widget-${Math.random().toString(36).slice(2, 10)}`;
  }

  let conversationId: string | undefined;
  let isOpen = false;
  let isSending = false;
  let autoSpeak = false;
  let mode: 'auto' | 'personal' | 'professional' = config.defaultMode;
  let language = config.defaultLanguage;
  let errorBanner: string | null = null;
  let voiceListening = false;
  let voiceDraft: string | null = null;
  let activeRecognition: SpeechRecognitionLike | null = null;
  let messages: WidgetMessage[] = [];
  let supportedLanguages = [
    { id: 'auto', label: 'Auto Detect' },
    { id: 'en', label: 'English' },
    { id: 'ta', label: 'Tamil (தமிழ்)' },
    { id: 'thanglish', label: 'Thanglish' },
    { id: 'hi', label: 'Hindi (हिन्दी)' },
  ];

  const host = document.createElement('div');
  host.id = 'jd-ai-widget-host';
  const shadow = host.attachShadow({ mode: 'open' });
  document.body.appendChild(host);

  const styleEl = document.createElement('style');
  styleEl.textContent = buildWidgetStyles({
    primaryColor: config.primaryColor,
    theme: config.theme,
    position: config.position,
  });
  shadow.appendChild(styleEl);

  const root = document.createElement('div');
  shadow.appendChild(root);

  function stopSpeaking() {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  function speakText(text: string, langHint?: string) {
    if (!('speechSynthesis' in window)) {
      errorBanner = 'Text-to-speech is not supported in this browser.';
      render();
      return;
    }
    stopSpeaking();
    const cleaned = text.replace(/[*`#]/g, '').trim();
    if (!cleaned) return;
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = resolveSpeechLocale(langHint ?? language);
    utterance.onerror = () => {
      errorBanner = 'Unable to play synthesized voice audio in this browser.';
      render();
    };
    window.speechSynthesis.speak(utterance);
  }

  async function syncRemoteConfig() {
    try {
      const res = await fetch(
        `${config.apiBase}/api/widget/config?widgetKey=${encodeURIComponent(config.widgetKey)}`,
        {
          headers: { 'X-JD-Widget-Key': config.widgetKey },
        }
      );
      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        if (res.status === 403) {
          errorBanner = errData?.error?.message ?? 'Widget origin or key unauthorized.';
          render();
        }
        return;
      }
      const cfgType = res.headers.get('content-type') ?? '';
      if (!cfgType.includes('application/json')) return;
      const data = (await res.json().catch(() => null)) as {
        supportedLanguages?: Array<{ id: string; label: string }>;
        publicChatEnabled?: boolean;
      } | null;
      if (!data) return;
      if (Array.isArray(data.supportedLanguages) && data.supportedLanguages.length > 0) {
        supportedLanguages = data.supportedLanguages;
      }
      if (data.publicChatEnabled === false) {
        errorBanner = 'Public chat is currently paused by the administrator.';
      }
      render();
    } catch {
      // Backend may be offline until visitor sends a message
    }
  }

  async function sendQuestion(rawText: string) {
    const text = rawText.trim();
    if (!text || isSending) return;
    errorBanner = null;
    voiceDraft = null;
    isSending = true;

    messages.push({
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
    });

    const assistantId = `a-${Date.now()}`;
    let streamAdded = false;
    render();

    try {
      const res = await fetch(`${config.apiBase}/api/widget/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-JD-Widget-Key': config.widgetKey,
        },
        body: JSON.stringify({
          message: text,
          conversationId,
          sessionId,
          mode,
          language,
          widgetKey: config.widgetKey,
        }),
      });

      if (!res.ok || !res.body) {
        const payload = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(
          payload?.error?.message ?? `Widget API failed (${res.status}).`
        );
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const block of events) {
          const dataLine = block
            .split('\n')
            .find((l) => l.startsWith('data:'));
          if (!dataLine) continue;
          const evt = JSON.parse(dataLine.slice(5).trim()) as {
            type: string;
            conversationId?: string;
            delta?: string;
            message?: string;
            response?: {
              conversation: { id: string };
              message: WidgetMessage;
            };
          };

          if (evt.type === 'meta' && evt.conversationId) {
            conversationId = evt.conversationId;
          } else if (evt.type === 'chunk' && evt.delta) {
            if (!streamAdded) {
              messages.push({ id: assistantId, role: 'assistant', content: '' });
              streamAdded = true;
            }
            const target = messages.find((m) => m.id === assistantId);
            if (target) target.content += evt.delta;
            render();
          } else if (evt.type === 'done' && evt.response) {
            conversationId = evt.response.conversation.id;
            messages = messages.filter((m) => m.id !== assistantId);
            messages.push(evt.response.message);
            if (autoSpeak) {
              speakText(
                evt.response.message.content,
                evt.response.message.detectedLanguage
              );
            }
          } else if (evt.type === 'error') {
            throw new Error(evt.message || 'Unable to process message.');
          }
        }
      }
    } catch (err) {
      errorBanner =
        err instanceof Error
          ? err.message
          : 'Unable to reach JD-AI backend. Please try again.';
    } finally {
      isSending = false;
      render();
    }
  }

  function startVoiceInput() {
    errorBanner = null;
    const Ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!Ctor) {
      errorBanner =
        'Voice input is not supported in this browser. Try Chrome or Edge, or type your message below.';
      render();
      return;
    }
    try {
      const rec = new Ctor();
      activeRecognition = rec;
      rec.lang = resolveSpeechLocale(language);
      rec.continuous = false;
      rec.interimResults = true;
      let captured = '';

      voiceListening = true;
      render();

      rec.onresult = (ev) => {
        let txt = '';
        for (let i = 0; i < ev.results.length; i += 1) {
          txt += ` ${ev.results[i]?.[0]?.transcript ?? ''}`;
        }
        captured = txt.trim();
        voiceDraft = captured;
        render();
      };

      rec.onerror = (ev) => {
        voiceListening = false;
        activeRecognition = null;
        if (ev.error === 'not-allowed') {
          errorBanner = 'Microphone permission denied. Allow mic access and try again.';
        } else if (ev.error === 'no-speech') {
          errorBanner = 'No speech detected. Please speak clearly and try again.';
        } else if (ev.error !== 'aborted') {
          errorBanner = `Voice recognition error (${ev.error}).`;
        }
        render();
      };

      rec.onend = () => {
        voiceListening = false;
        activeRecognition = null;
        if (captured) {
          voiceDraft = captured;
        }
        render();
      };

      rec.start();
    } catch {
      voiceListening = false;
      errorBanner = 'Unable to start microphone input.';
      render();
    }
  }

  function render() {
    root.innerHTML = '';

    // Launcher button
    const launcher = document.createElement('button');
    launcher.type = 'button';
    launcher.className = 'jd-launcher';
    launcher.setAttribute('aria-label', isOpen ? 'Close JD-AI chat' : 'Open JD-AI chat');
    launcher.innerHTML = `<span class="jd-launcher-dot"></span><span>${
      isOpen ? 'Close JD-AI' : config.chatbotTitle
    }</span>`;
    launcher.onclick = () => {
      isOpen = !isOpen;
      render();
    };
    root.appendChild(launcher);

    // Chat window
    const win = document.createElement('section');
    win.className = 'jd-window';
    win.setAttribute('role', 'dialog');
    win.setAttribute('aria-label', config.chatbotTitle);
    if (!isOpen) win.setAttribute('hidden', 'true');

    // Header
    const header = document.createElement('div');
    header.className = 'jd-header';
    header.innerHTML = `
      <div class="jd-brand">
        <div class="jd-logo">JD</div>
        <div class="jd-title-wrap">
          <h3 class="jd-title"></h3>
          <p class="jd-subtitle">Digital Twin of Dhinesh Jayavel</p>
        </div>
      </div>
      <div class="jd-header-actions">
        <button type="button" class="jd-icon-btn ${autoSpeak ? 'active' : ''}" data-act="tts-toggle" title="Toggle Auto-Speak">🔊 ${autoSpeak ? 'On' : 'Off'}</button>
        <button type="button" class="jd-icon-btn" data-act="new" title="New Chat">New</button>
        <button type="button" class="jd-icon-btn" data-act="close" aria-label="Close widget">✕</button>
      </div>
    `;
    (header.querySelector('.jd-title') as HTMLElement).textContent = config.chatbotTitle;
    header.querySelector('[data-act="tts-toggle"]')!.addEventListener('click', () => {
      autoSpeak = !autoSpeak;
      if (!autoSpeak) stopSpeaking();
      render();
    });
    header.querySelector('[data-act="new"]')!.addEventListener('click', () => {
      messages = [];
      conversationId = undefined;
      errorBanner = null;
      voiceDraft = null;
      stopSpeaking();
      render();
    });
    header.querySelector('[data-act="close"]')!.addEventListener('click', () => {
      isOpen = false;
      render();
    });
    win.appendChild(header);

    // Personality & Language bar
    const controls = document.createElement('div');
    controls.className = 'jd-controls';
    const modeGroup = document.createElement('div');
    modeGroup.className = 'jd-mode-group';
    (['auto', 'personal', 'professional'] as const).forEach((m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `jd-mode-btn ${mode === m ? 'active' : ''}`;
      btn.textContent = m === 'auto' ? 'Auto' : m === 'personal' ? 'Personal' : 'Pro';
      btn.onclick = () => {
        mode = m;
        render();
      };
      modeGroup.appendChild(btn);
    });
    controls.appendChild(modeGroup);

    const langSelect = document.createElement('select');
    langSelect.className = 'jd-select';
    langSelect.setAttribute('aria-label', 'Widget language selector');
    supportedLanguages.forEach((l) => {
      const opt = document.createElement('option');
      opt.value = l.id;
      opt.textContent = l.label;
      if (l.id === language) opt.selected = true;
      langSelect.appendChild(opt);
    });
    langSelect.onchange = () => {
      language = langSelect.value;
    };
    controls.appendChild(langSelect);
    win.appendChild(controls);

    // Messages
    const msgContainer = document.createElement('div');
    msgContainer.className = 'jd-messages';

    if (messages.length === 0) {
      const welcome = document.createElement('div');
      welcome.className = 'jd-welcome';
      const h4 = document.createElement('h4');
      h4.textContent = config.chatbotTitle;
      const p = document.createElement('p');
      p.textContent = config.welcomeMessage;
      welcome.appendChild(h4);
      welcome.appendChild(p);

      const sugWrap = document.createElement('div');
      sugWrap.className = 'jd-suggestions';
      config.initialSuggestions.forEach((q) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'jd-chip';
        chip.textContent = q;
        chip.onclick = () => void sendQuestion(q);
        sugWrap.appendChild(chip);
      });
      welcome.appendChild(sugWrap);
      msgContainer.appendChild(welcome);
    } else {
      messages.forEach((m) => {
        const bubble = document.createElement('div');
        bubble.className = `jd-msg ${m.role}`;
        const bodyText = document.createElement('div');
        bodyText.textContent = m.content;
        bubble.appendChild(bodyText);

        if (m.role === 'assistant') {
          if (m.sources && m.sources.length > 0) {
            const srcWrap = document.createElement('div');
            srcWrap.className = 'jd-sources';
            m.sources.slice(0, 3).forEach((s) => {
              const tag = document.createElement('span');
              tag.className = 'jd-source-tag';
              tag.textContent = `${s.id}: ${s.title}`;
              srcWrap.appendChild(tag);
            });
            bubble.appendChild(srcWrap);
          }

          const meta = document.createElement('div');
          meta.className = 'jd-msg-meta';
          const info = document.createElement('span');
          info.textContent = `${m.detectedLanguage ?? language} • ${m.effectiveMode ?? mode}`;
          const speakBtn = document.createElement('button');
          speakBtn.type = 'button';
          speakBtn.className = 'jd-icon-btn';
          speakBtn.textContent = 'Speak';
          speakBtn.onclick = () => speakText(m.content, m.detectedLanguage);
          meta.appendChild(info);
          meta.appendChild(speakBtn);
          bubble.appendChild(meta);
        }

        msgContainer.appendChild(bubble);
      });
    }

    if (isSending) {
      const typing = document.createElement('div');
      typing.className = 'jd-typing';
      typing.textContent = 'JD-AI is thinking & retrieving context...';
      msgContainer.appendChild(typing);
    }

    win.appendChild(msgContainer);
    msgContainer.scrollTop = msgContainer.scrollHeight;

    // Error banner
    if (errorBanner) {
      const errDiv = document.createElement('div');
      errDiv.className = 'jd-banner error';
      const errText = document.createElement('span');
      errText.textContent = errorBanner;
      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'jd-icon-btn';
      dismissBtn.textContent = 'Dismiss';
      dismissBtn.onclick = () => {
        errorBanner = null;
        render();
      };
      const actions = document.createElement('div');
      actions.className = 'jd-banner-actions';
      actions.appendChild(dismissBtn);
      errDiv.appendChild(errText);
      errDiv.appendChild(actions);
      win.appendChild(errDiv);
    }

    // Voice listening or preview banner
    if (voiceListening || voiceDraft !== null) {
      const vDiv = document.createElement('div');
      vDiv.className = 'jd-banner voice';
      if (voiceListening) {
        const label = document.createElement('span');
        label.textContent = `Listening (${resolveSpeechLocale(language)})... ${voiceDraft ?? ''}`;
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'jd-icon-btn';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.onclick = () => {
          activeRecognition?.abort();
          voiceListening = false;
          voiceDraft = null;
          render();
        };
        const stopBtn = document.createElement('button');
        stopBtn.type = 'button';
        stopBtn.className = 'jd-icon-btn';
        stopBtn.textContent = 'Stop';
        stopBtn.onclick = () => activeRecognition?.stop();
        const actions = document.createElement('div');
        actions.className = 'jd-banner-actions';
        actions.appendChild(cancelBtn);
        actions.appendChild(stopBtn);
        vDiv.appendChild(label);
        vDiv.appendChild(actions);
      } else if (voiceDraft !== null) {
        const previewInput = document.createElement('input');
        previewInput.type = 'text';
        previewInput.className = 'jd-input';
        previewInput.value = voiceDraft;
        previewInput.oninput = () => {
          voiceDraft = previewInput.value;
        };
        const discardBtn = document.createElement('button');
        discardBtn.type = 'button';
        discardBtn.className = 'jd-icon-btn';
        discardBtn.textContent = 'Discard';
        discardBtn.onclick = () => {
          voiceDraft = null;
          render();
        };
        const sendVoiceBtn = document.createElement('button');
        sendVoiceBtn.type = 'button';
        sendVoiceBtn.className = 'jd-send-btn';
        sendVoiceBtn.textContent = 'Send Voice';
        sendVoiceBtn.onclick = () => {
          if (voiceDraft) void sendQuestion(voiceDraft);
        };
        const actions = document.createElement('div');
        actions.className = 'jd-banner-actions';
        actions.appendChild(discardBtn);
        actions.appendChild(sendVoiceBtn);
        vDiv.appendChild(previewInput);
        vDiv.appendChild(actions);
      }
      win.appendChild(vDiv);
    }

    // Composer
    const form = document.createElement('form');
    form.className = 'jd-composer';
    const micBtn = document.createElement('button');
    micBtn.type = 'button';
    micBtn.className = `jd-icon-btn ${voiceListening ? 'active' : ''}`;
    micBtn.setAttribute('aria-label', 'Voice input');
    micBtn.textContent = voiceListening ? '⏹' : '🎤';
    micBtn.onclick = () => {
      if (voiceListening) activeRecognition?.stop();
      else startVoiceInput();
    };

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'jd-input';
    input.placeholder = 'Ask in English, Tamil, or Thanglish...';
    input.disabled = isSending;

    const sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.className = 'jd-send-btn';
    sendBtn.textContent = 'Send';
    sendBtn.disabled = isSending;

    form.onsubmit = (e) => {
      e.preventDefault();
      if (!input.value.trim()) return;
      const q = input.value;
      input.value = '';
      void sendQuestion(q);
    };

    form.appendChild(micBtn);
    form.appendChild(input);
    form.appendChild(sendBtn);
    win.appendChild(form);

    root.appendChild(win);
  }

  render();
  void syncRemoteConfig();

  return {
    open: () => {
      isOpen = true;
      render();
    },
    close: () => {
      isOpen = false;
      render();
    },
    destroy: () => {
      stopSpeaking();
      activeRecognition?.abort();
      host.remove();
    },
  };
}

let currentApi: ReturnType<typeof createWidgetInstance> | null = null;

function mountFromOptions(opts?: JDAIWidgetOptions) {
  const merged = { ...readScriptConfig(), ...(opts ?? {}) };
  currentApi = createWidgetInstance(merged);
}

window.JDAIWidget = {
  init: (opts?: JDAIWidgetOptions) => mountFromOptions(opts),
  open: () => currentApi?.open(),
  close: () => currentApi?.close(),
  destroy: () => {
    currentApi?.destroy();
    currentApi = null;
  },
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => mountFromOptions());
} else {
  mountFromOptions();
}
