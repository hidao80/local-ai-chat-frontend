# Design and Code Style Rules

## Formatter / Linter

- Tool: **Biome** (`biome.json`) — not ESLint/Prettier.
- `bun run lint` runs `biome lint`; `bun run format` runs `biome format`.
- Biome scope: `src/` and `tests/`. `dist/` is excluded.

## Formatting conventions (from `biome.json`)

- Indent: **2 spaces** (no tabs).
- Quotes: **double quotes** in JS/TS.
- Imports: Biome auto-organizes imports (`organizeImports: on`). Do not manually reorder.

## TypeScript

- Strict mode is on in `tsconfig.app.json`, `tsconfig.node.json` and `tsconfig.e2e.json` (Playwright tests and config). `tsconfig.json` only holds project references and sets no strictness options itself.
- Eliminate unused variables and parameters — the compiler will reject them.
- Use `PascalCase` for types/interfaces, `camelCase` for variables/functions.
- Use relative imports from `src/`. No barrel re-exports unless already present.
- After any edit run `bunx tsc -b` and then `bun run build` to confirm zero errors.

## React

- Functional components only. No class components.
- Define prop types inline as object type literals (not separate `interface Props`), consistent with existing components.
- Use `useTranslation()` for all user-visible strings. Never hardcode UI text — add keys to **both** `src/locales/en.json` and `src/locales/ja.json`.
- Call `t("key")` directly; do not add `|| "fallback"` literals.

## Component structure

- One component per file in `src/components/` (`Settings.tsx`, `Chat.tsx`, `ChatSidebar.tsx`, `ConfirmModal.tsx`, `Minimap.tsx`), each a named export.
- `App.tsx` is the sole router; the `showSettings` boolean is the only navigation mechanism. Do not introduce a router library.
- LLM request building and response parsing live in `src/lib/chatApi.ts`, not in components.

## Styling

- Tailwind CSS 4. Dark mode is toggled via `.dark` class on `<html>` — use `dark:` variants, not media queries.
- Nav height is available as `--nav-h` CSS custom property for layout calculations.

## Data and storage

- Import `z` from `src/lib/zod.ts`, never from `zod` directly. Validate everything read from IndexedDB or a server; an invalid stored field falls back on its own instead of rejecting the whole record.
- Access IndexedDB only through `runInStore` (`src/lib/idb.ts`). Work that awaits anything else before or after the transaction, such as encryption, goes through `runInOrder` so that saves stay in call order.
- API keys are encrypted in `configStorage.ts` with `src/lib/keyCrypto.ts`. Never describe them as "securely" stored: see `.claude/rules/security.md` for what encryption does not cover.
- Report storage failures with `notifyStorageError` (a `sonner` toast).
- Format dates with `src/lib/dateFormat.ts` (`date-fns`, in the app's language).

## Landing page (`docs/`)

Plain HTML/CSS/JS served by GitHub Pages, independent of the app: no build step, no Tailwind.

- **Colors**: use the custom properties in `style.css`, which switch with `prefers-color-scheme`. Use flat colors, no CSS gradients.

  | Property | Light | Dark | Use |
  |---|---|---|---|
  | `--bg` | `#f8fafc` | `#0b1120` | Page background, text on `--accent` |
  | `--bg-alt` | `#ffffff` | `#111827` | Cards, code boxes, table |
  | `--text` | `#0f172a` | `#e2e8f0` | Headings, body text |
  | `--text-muted` | `#475569` | `#94a3b8` | Secondary text |
  | `--accent` | `#4f46e5` | `#818cf8` | Primary button, links, hero highlight, card icons |
  | `--accent-2` | `#0e7490` | `#22d3ee` | Commands in code boxes |
  | `--border` | `#e2e8f0` | `#1f2937` | Borders |

- **Fonts**: Noto only (`--font`, `--mono`), loaded from jsDelivr with pinned versions. `main.js` loads Noto Sans JP/SC/TC only when that language is shown. Do not name OS-specific fonts or commit font files.
- **Emoji**: Noto Emoji SVGs from jsDelivr (`<img class="emoji">`), not emoji characters. Buttons use inline SVG icons.
- **Languages**: `en`, `ja`, `zh-Hans`, `zh-Hant`, `es`, `ru`, `de`, in a polite register. Every `<template type="language-group">` has exactly one child per language; the page title and description are in `i18nMeta` in `main.js`.
- **Images**: give every `<img>` a `width` and `height`. The hero shows `social-preview.webp` and `social-preview-720.webp`; recreate both when `social-preview.png` (used for link previews) changes.
- **Loading**: the page stays hidden until `main.js` has filled in the texts, so nothing shifts. Keep every Lighthouse category at 91 or higher (target: 100), on mobile and desktop.
- **Commands**: each code box has a copy button in its top-right corner that briefly shows a check mark.
