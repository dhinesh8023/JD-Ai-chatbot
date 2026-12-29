import './widget-entry';

function readFormValues() {
  const title = (document.getElementById('cfg-title') as HTMLInputElement).value.trim();
  const position = (document.getElementById('cfg-position') as HTMLSelectElement).value as
    | 'bottom-right'
    | 'bottom-left';
  const theme = (document.getElementById('cfg-theme') as HTMLSelectElement).value as
    | 'dark'
    | 'light';
  const primaryColor = (document.getElementById('cfg-color') as HTMLInputElement).value;
  const defaultLanguage = (document.getElementById('cfg-lang') as HTMLSelectElement).value;
  const widgetKey = (document.getElementById('cfg-key') as HTMLInputElement).value.trim();
  const welcomeMessage = (document.getElementById('cfg-welcome') as HTMLInputElement).value.trim();
  const rawSug = (document.getElementById('cfg-suggestions') as HTMLInputElement).value;
  const initialSuggestions = rawSug
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    apiBase: 'http://127.0.0.1:5000',
    widgetKey: widgetKey || 'jd-widget-demo',
    position,
    theme,
    primaryColor,
    chatbotTitle: title || 'JD-AI Assistant',
    welcomeMessage,
    initialSuggestions,
    defaultLanguage,
    rawSug,
  };
}

function updateSnippetAndWidget(openAfter = false) {
  const vals = readFormValues();
  const snippet = `<script\n  src="http://127.0.0.1:5175/jd-ai-widget.js"\n  data-api-base="${vals.apiBase}"\n  data-widget-key="${vals.widgetKey}"\n  data-position="${vals.position}"\n  data-theme="${vals.theme}"\n  data-primary-color="${vals.primaryColor}"\n  data-title="${vals.chatbotTitle}"\n  data-welcome="${vals.welcomeMessage}"\n  data-default-language="${vals.defaultLanguage}"\n  data-suggestions="${vals.rawSug}"\n  defer\n></script>`;

  const out = document.getElementById('snippet-out');
  if (out) out.textContent = snippet;

  window.JDAIWidget?.init({
    apiBase: vals.apiBase,
    widgetKey: vals.widgetKey,
    position: vals.position,
    theme: vals.theme,
    primaryColor: vals.primaryColor,
    chatbotTitle: vals.chatbotTitle,
    welcomeMessage: vals.welcomeMessage,
    initialSuggestions: vals.initialSuggestions,
    defaultLanguage: vals.defaultLanguage,
  });

  if (openAfter) {
    window.JDAIWidget?.open();
  }
}

document.getElementById('apply-btn')?.addEventListener('click', () => {
  updateSnippetAndWidget(true);
});

document.getElementById('open-btn')?.addEventListener('click', () => {
  window.JDAIWidget?.open();
});

updateSnippetAndWidget(false);
