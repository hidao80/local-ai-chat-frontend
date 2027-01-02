# local-ai-chat-frontend

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Lint](https://github.com/hidao80/local-ai-chat-frontend/actions/workflows/lint.yml/badge.svg)
![Audit](https://github.com/hidao80/local-ai-chat-frontend/actions/workflows/audit.yml/badge.svg)
![Test](https://github.com/hidao80/local-ai-chat-frontend/actions/workflows/test.yml/badge.svg)

[![Security: Takumi Guard](https://img.shields.io/badge/Security-Takumi%20Guard-blue)](https://github.com/hidao80/mago-vsx/actions/workflows/npm-scan.yml)
[![Ask DeepWiki](https://img.shields.io/badge/Ask_DeepWiki-007ec6?logo=data%3Aimage%2Fpng%3Bbase64%2CiVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAACXBIWXMAAAPoAAAD6AG1e1JrAAACIUlEQVRYw%2B2XP2gUQRTGv7d3JhYWQawkIBaCVWzETos0gmAnVoKNTSoLK0E7EQQrC20sBVFBtLPQRgTBtBaKjYgIQUSxiJq7fT%2BLvCGPJZdNLt4dQj5Y3u7sznzfzLw%2Fs9IO%2FicANiniCujEfWdsQgBLxAbsbraPZcmBfcAt4DNwKQsZNfEUsAB8YRV12LfA6ZHuedg7AO7ed%2Fc%2BUBcbQhbiu%2B6wXIM6EnZWkszMJe2Ke0n6I2la0v51hFeSMLN6OwIK6jJwEBdUYb2MAxRSz6sY4geiahFgLe1Hwq6YWe3us8AN4FQQU4QM64SPY69Xyr43fADgNjAPXHb3peSsD4FDQ0VLEjAHvIhBPS6AHvA1bBO9JPAXcHFbIRtJ5yzwIQZ9CZwAusDJENIkLqsG8DpNyIZJwSUk9wLHgakcesC1JCCjiHm1kYDNOEjptCxpSVK%2F8f73OFLxPLAYM3oCzEX7MXf%2FlJbc%2F8kWpA4HgQdpYI9IWAbeh83whi84cHXL%2B58EPBoQhnmm94EzwE3gZ2p%2FDhzdbhg%2BTaRr01x7ftb4%2FjBwFzjXrCvDpmLW9crVLNeR9CaapoGemb2TdCERW1tNaBNQ8jktwmozqwtpqRNtdWAjARYk39IS12ZWRX7vmJmA71nQZgi36gN7gCvAj5xc3P0jcH7kx7Ik5IC73wsh14GZsZySow5002l4Jr0b6%2Bm4eSyvpAn8lEzsx2QHo8RfUrlN%2BuPq4ksAAAAASUVORK5CYII%3D&labelColor=010101)](https://deepwiki.com/hidao80/local-ai-chat-frontend)

![Claude](https://img.shields.io/badge/Claude-D97757?style=for-the-badge&logo=claude&logoColor=white)
![GitHub Copilot](https://img.shields.io/badge/github_copilot-8957E5?style=for-the-badge&logo=github-copilot&logoColor=white)

## Overview

A privacy-first, browser-based chat interface for local LLMs (Ollama, GPT4ALL, LM Studio, llama.cpp) and cloud providers. No backend required.

## Issues & Reasons

Local LLM providers lack easy-to-deploy, cross-platform GUIs. local-ai-chat-frontend runs in any browser (Win/macOS/Linux/Android/iOS/iPadOS), connecting instantly to your local network providers.

<img width="30%" alt="Config Screen" src="https://github.com/user-attachments/assets/c29e1f02-bd8e-4996-af37-a130e78abf5d" />&emsp;
<img width="30%" alt="Chat Screen" src="https://github.com/user-attachments/assets/e2aa651b-6ec8-4bac-90f2-299c5830523e" />&emsp;
<img width="30%" alt="Chat History Menu" src="https://github.com/user-attachments/assets/132f6ac9-8b38-4799-a9b7-2c3044abeeaa" />

## Features

### Core Functionality

- **Multi-provider support** — Works with OpenAI, LM Studio, GPT4ALL, Ollama, and llama.cpp. Point it at any OpenAI-compatible endpoint you have running.
- **Dynamic model selection** — Available models are fetched from the server when you select a provider. No manual configuration needed.
- **Reasoning model support** — For advanced reasoning models (o1, GPT-OSS, DeepSeek-R1), configure reasoning depth (low/medium/high). The app automatically detects reasoning-capable models and marks them with 🧠. With LM Studio it reads each model's options, so models that only support it can be switched on and off instead.
- **System prompts per model** — System prompts are saved separately for each provider-model combination. Switch between models and your custom prompts are automatically restored.

### Chat Management

- **Streamed replies** — Replies appear as they are generated (all providers except GPT4ALL).
- **Chat history** — All conversations are stored in IndexedDB and persist across sessions. Browse past chats from the sidebar.
- **Sidebar navigation** — Desktop users see a persistent sidebar; mobile users access it via hamburger menu.
- **Delete with confirmation** — Remove unwanted chats with a confirmation modal to prevent accidental deletion.
- **Message copy** — Copy any message to clipboard with one click. Visual feedback confirms the action.

### User Experience

- **Client-side storage** — Settings and API keys are kept in this browser's IndexedDB. API keys are encrypted with a key the browser does not let scripts export (only when the app is opened over https or from localhost; otherwise they are stored as plain text). This does not protect them from someone who can use your browser profile. A key is sent only to the endpoint of its own provider; you can turn off sending it per provider, or turn off saving keys entirely on shared devices.
- **Markdown rendering** — AI responses are rendered as Markdown via `marked`, sanitized with DOMPurify before display, supporting code blocks, lists, and formatting. Showing a reply never contacts another server: external images become links you can choose to open.
- **Performance metrics** — See tokens per second and timestamp for each AI response.
- **Conversation minimap** — A compact minimap beside the scrollbar shows all messages color-coded by sender. Click any block to jump to that message instantly.

### Internationalization & Accessibility

- **i18n (Japanese / English)** — The UI supports Japanese and English; language preference is persisted in IndexedDB and auto-detected from the browser on first visit.
- **Dark mode** — Toggle between light and dark themes via the nav bar; preference is persisted in IndexedDB across sessions.
- **Responsive design** — Optimized layouts for mobile (hamburger menu) and desktop (persistent sidebar).

### Deployment

- **npx one-liner** — Run instantly from GitHub without cloning: `npx local-ai-chat-frontend`.
- **Docker-ready** — Production image serves the static build via nginx; a dev compose file is included for local development.

## Tech Stack

| Layer | Technology |
|---|---|
| UI Framework | React 19 |
| Language | TypeScript (strict) |
| Bundler | Vite 8 |
| Styling | Tailwind CSS 4 |
| Markdown | marked + DOMPurify (sanitization) |
| Storage | IndexedDB (via idb); API keys encrypted with Web Crypto |
| Validation | Zod |
| Dates | date-fns |
| Notifications | sonner |
| i18n | i18next / react-i18next |
| Server | Node `http` + sirv (with security headers) / nginx (Docker) |
| Testing | Vitest, Playwright, Quint (executable specs) |

### Key Technologies

- **State Management**: React hooks (useState, useEffect, useRef)
- **Storage**: IndexedDB for settings, API keys, chat history and system prompts
- **Routing**: Single-page app with conditional rendering (no router)
- **API Integration**: OpenAI-compatible REST APIs with fetch
- **Styling**: Tailwind CSS with dark mode support

## Quick Start

### Run instantly (no install)

```bash
npx local-ai-chat-frontend
```

> `bunx` does not reliably build `devDependencies` from a raw git ref, so `npx` is the recommended way to run this project directly from GitHub. If you use Bun, clone the repo and run `bun install && bun run build && bun start` instead.

### Custom port / LAN access

```bash
PORT=8080 npx local-ai-chat-frontend
HOST=0.0.0.0 PORT=3000 npx local-ai-chat-frontend
```

> This syntax is for macOS and Linux shells. Devices that open the app over plain `http://` from another machine store API keys as plain text, because browsers only offer encryption over https or from localhost.

### Run with Docker

```bash
# Development
docker compose up

# Production build
docker build -f docker/Dockerfile -t local-ai-chat-frontend .
docker run -p 80:80 local-ai-chat-frontend
```

### Run with Podman

```bash
# Development
podman compose up

# Production build
podman build -f docker/Dockerfile -t local-ai-chat-frontend .
podman run -p 80:80 local-ai-chat-frontend
```

### Development

The toolchain (Node.js 26 LTS, Bun) is pinned in `mise.toml`.

```bash
mise install
bun install
bun run dev
```

## Configuration

### Supported Providers

The application supports multiple LLM providers with automatic model discovery:

| Provider | Default Endpoint | Authentication | Reasoning Support | Notes |
|----------|-----------------|----------------|-------------------|-------|
| **OpenAI** | `https://api.openai.com` | API Key required | Yes (`reasoning_effort`) | Official OpenAI API |
| **Ollama** | `http://localhost:11434` | No auth | Yes (`think`) | Local models via Ollama |
| **GPT4ALL** | `http://localhost:4891` | No auth | No | Local OpenAI-compatible endpoint |
| **LM Studio** | `http://localhost:1234` | Optional | Yes (`reasoning_effort`) | Local OpenAI-compatible endpoint |
| **llama.cpp** | `http://localhost:8080` | No auth | Yes (`reasoning_effort`) | llama-server built-in HTTP server |

### Provider-Specific Features

- **OpenAI / LM Studio / llama.cpp**: Supports `reasoning_effort` parameter (low/medium/high)
- **Ollama**: Supports `think` parameter for reasoning models like GPT-OSS and DeepSeek-R1
- **llama.cpp**: CORS enabled by default — no proxy or special configuration needed

### CORS Configuration

**GPT4ALL**: GPT4ALL has no CORS support, so the app reaches it through the Vite dev proxy (`bun run dev`). The production server (`npx` / `bun start`) and the Docker image do not proxy GPT4ALL.

**Ollama**: Set environment variable before starting:
```bash
# Windows
set OLLAMA_ORIGINS=*
ollama serve

# Linux/Mac
OLLAMA_ORIGINS=* ollama serve
```

**LM Studio**: Enable CORS in Server Settings

## Development

### Build

```bash
bun run build
```

### Type Check

```bash
bunx tsc -b
```

### Test

```bash
bun run test:run                 # Unit tests (Vitest)
bunx playwright install chromium # First time only
bun run test:e2e                 # E2E tests (Playwright, no LLM server needed)
```

### Project Structure

```
src/
├── components/
│   ├── Chat.tsx             # Chat view (send / stream loop)
│   ├── ChatSidebar.tsx      # Session history sidebar
│   ├── ConfirmModal.tsx     # Confirmation dialog
│   ├── Minimap.tsx          # Chat minimap
│   └── Settings.tsx         # Connection / model settings
├── lib/                     # Non-UI helpers (API calls, storage, encryption, rendering) + unit tests
├── locales/
│   ├── en.json              # English translations
│   └── ja.json              # Japanese translations
├── test/
│   └── setup.ts             # Vitest setup (fake-indexeddb)
├── App.tsx                  # Root component
├── i18n.ts                  # i18n configuration
├── index.css                # Global styles
├── main.tsx                 # Entry point
└── vite-env.d.ts            # Vite type declarations
specs/
└── quint/                   # Quint models of chat sessions and settings persistence
    ├── chat.qnt             # Chat session concurrency
    ├── chat_test.qnt        # Deterministic chat scenarios
    ├── settings.qnt         # Settings form and config persistence
    ├── settings_test.qnt    # Deterministic settings scenarios
    ├── check-unordered.mjs  # Checks every invariant with IndexedDB completions in any order
    └── README.md            # Source correspondence, assumptions, findings
```

## :handshake: Contributing

Contributions are welcome!  
Please note that this project uses [Takumi Guard](https://github.com/flatt-security/setup-takumi-guard-npm) in CI workflows to scan dependencies for malware and ensure supply chain security. This scanning only applies to CI and does not affect your local development environment.

## :page_facing_up: License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
