# JD-AI — Embeddable Chatbot Widget Integration Guide

The JD-AI widget is compiled into a standalone, zero-dependency Shadow DOM script (`jd-ai-widget.js`) so any authorized website can embed Dhinesh Jayavel's Personal AI Twin with a single `<script>` tag.

---

## 1. Quick Integration Snippet

```html
<script
  src="YOUR_WIDGET_URL/jd-ai-widget.js"
  data-api-base="YOUR_BACKEND_API_URL"
  data-widget-key="jd-portfolio-public"
  data-position="bottom-right"
  data-theme="dark"
  data-primary-color="#d946ef"
  data-title="Ask JD-AI"
  data-welcome="Hey! I'm JD-AI, the digital twin of Dhinesh Jayavel."
  data-default-language="auto"
  data-suggestions="Who is Dhinesh Jayavel?|What technologies does he know?|Tell me about his projects."
  defer
></script>
```

> **Security Rule**: `data-widget-key` is a **public site identifier** (`WIDGET_PUBLIC_KEYS`) used with CORS and origin validation (`WIDGET_ALLOWED_ORIGINS`). **Never place LLM, Supabase, or Admin API keys in frontend HTML.**

---

## 2. Customization Options (`data-*` or `window.JDAIWidget.init(...)`)

| Attribute / Key | Default | Description |
| --- | --- | --- |
| `data-api-base` | `http://127.0.0.1:5000` | Centralized JD-AI Express API URL |
| `data-widget-key` | `jd-widget-demo` | Public host identifier allowlisted on the server |
| `data-position` | `bottom-right` | `bottom-right` or `bottom-left` |
| `data-theme` | `dark` | `dark` or `light` |
| `data-primary-color` | `#d946ef` | Accent gradient base hex color |
| `data-title` | `JD-AI Assistant` | Header & launcher title |
| `data-welcome` | Default twin intro | Welcome message shown before first turn |
| `data-suggestions` | Pipe-separated strings | Quick starter question chips (`Q1|Q2|Q3`) |
| `data-default-language` | `auto` | `auto`, `en`, `ta`, `thanglish`, `hi`, or extra code |
| `data-default-mode` | `auto` | `auto`, `personal`, or `professional` |

---

## 3. Integrated Host Websites

1. **Dhinesh Personal Portfolio (`dhinesh-portfolio/index.html`)** — Embedded with dark theme (`#f59e0b` accent) and `widgetKey="jd-portfolio-public"`.
2. **Jayavel Events & Catering (`jayavel-business-platform/frontend/index.html`)** — Embedded with light luxury theme (`#b45309` warm gold accent) and `widgetKey="jayavel-events-public"`.
3. **Standalone HTML Sample (`apps/widget/demos/sample-site.html`)** — Plain HTML + contrasting serif CSS confirming Shadow DOM CSS isolation.

---

## 4. Backend Security Controls

- **Origin Allowlist (`WIDGET_ALLOWED_ORIGINS`)**: Enforced at both CORS preflight (`cors.ts`) and `/api/widget/*` (`requireAuthorizedWidget`). Requests from unauthorized origins receive `403 WIDGET_ORIGIN_DENIED` or `403 CORS_DENIED`.
- **Public Key Verification (`WIDGET_PUBLIC_KEYS`)**: Missing or unknown `X-JD-Widget-Key` receives `403 WIDGET_INVALID_PUBLIC_KEY`.
- **Rate Limiting (`WIDGET_RATE_LIMIT_MAX`)**: Dedicated per-IP + widgetKey limiter protects backend LLM/RAG quotas (`429 WIDGET_RATE_LIMIT_EXCEEDED`).
- **Admin Kill Switch**: `website.publicChatEnabled` in Admin Control Center pauses public widget chat immediately (`503 PUBLIC_CHAT_DISABLED`).
