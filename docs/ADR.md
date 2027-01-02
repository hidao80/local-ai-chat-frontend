---
name: analyzed-adr
description: Architecture Decision Records derived from the project's git history.
type: analysis
commit-hash: a8f57103e1e73d5369729a5d1be8103672d86194
---

# Architecture Decision Records (ADR)

Generated from `git log` (full history, 2026-02-08 → 2026-09-26). Each record groups related commits around one architectural decision. Status reflects the state as of the latest commit (`a8f5710`), not necessarily the original intent. Records 001-016 are carried over from `docs/ADR.md` (which covers history up to `a6c3a58`); later changes appear as dated **Update** notes and as ADR-017 onward.

**Working-tree note (not in any commit at generation time):** `bin/start.js` (sirv + Node `http` server with security headers, shell-less build, `PORT`/`HOST` validation), the new `bin/security-headers.json`, and edits to `docs/DESIGN.md` and `docs/index.html` exist only in the working tree. The committed `HEAD` therefore still has `bin/start.js` spawning `npx sirv-cli` while `package.json` depends on `sirv`, and `tests/e2e/production.spec.ts` reads a `bin/security-headers.json` that is not committed. ADR-022 describes the intended state; see its Status.

---

## ADR-001: No backend — browser-only persistence and direct LLM fetch

**Date**: 2026-02-08 (initial commit `1e72af4` onward)
**Status**: Accepted

**Context**: The app needs to talk to local and remote LLM servers (OpenAI, LM Studio, GPT4ALL, Ollama, llama.cpp) without operating any server-side component of its own.

**Decision**: All state (config, chat history, system prompts) is persisted client-side in IndexedDB (`ai-chat-config`). All LLM calls go straight from the browser via `fetch()` to a user-supplied endpoint. There is no proxy or API layer in production.

**Consequences**: Zero backend to deploy or secure server-side, but CORS becomes the user's problem (see ADR-003 for the dev-only GPT4ALL proxy exception), and API keys live in the browser (IndexedDB), never sent anywhere but the configured endpoint.

**Update-001 (2026-09-26, `91521d3`, `fa973ce`, `a0bdbd2`)**: Storage moved behind a shared IndexedDB layer in `src/lib/` (ADR-018). API keys are stored per provider and sent only to that provider's endpoint, with per-provider send and a global save switch (ADR-020). The "no backend" decision itself is unchanged.

---

## ADR-002: Single-page app — boolean navigation, no router

**Date**: 2026-02-08 (initial commit `1e72af4` onward)
**Status**: Accepted

**Context**: The app has exactly two screens (Settings, Chat).

**Decision**: `App.tsx` holds one `showSettings` boolean and conditionally renders `<Settings>` or `<Chat>`. No router library (react-router, etc.) was introduced.

**Consequences**: Minimal dependency footprint; no URL-addressable state. Acceptable while the screen count stays at two — revisit if deep-linking or more screens are ever needed.

---

## ADR-003: Multi-provider LLM support — direct fetch, no shared abstraction layer

**Date**: 2026-02-08 (initial commit `d18b54f` onward)
**Status**: Accepted

**Context**: Support was added incrementally for five providers: OpenAI, LM Studio, GPT4ALL, Ollama, and llama.cpp (`132c9cb` :sparkles: "Add llama.cpp provider support with reasoning_effort"), each with slightly different request/response shapes (e.g. Ollama's `think` param, llama.cpp's `reasoning_effort`).

**Decision**: Per-model system prompts and per-provider request handling live directly in `ChatAndSettings.tsx` (`d18b54f` :sparkles: "Add per-model system prompts, copy feature, and GPT4ALL proxy") rather than behind a provider-abstraction interface. GPT4ALL is proxied through Vite (`/api/gpt4all` → `http://localhost:4891`) in dev only, to work around CORS; other providers are called directly. Commits: `076a4ec`.

**Consequences**: Adding a 6th provider means another branch in `ChatAndSettings.tsx`, not a new class behind an interface — acceptable at 5 providers, worth revisiting only if the branching grows unwieldy.

**Update-001 (2026-07-20, `be8b032`)**: The Ollama model-detail fetch (`Settings`) was changed from a hardcoded `/api/ollama/api/show` path (a dev-proxy route that was never actually configured in `vite.config.ts` and 404'd in any environment) to a direct `${config.endpoint}/api/show` call, matching the pattern already used for `/api/tags`. Separately, the Reasoning Effort selector's visibility condition gained `&& config.provider !== "gpt4all"`, since GPT4ALL doesn't support the `reasoning_effort`/`think` params (see [[known_bugs]] — this was independently found and fixed via the same route earlier in this session before the commit was discovered in history).

**Update-002 (2026-09-26, `c27294a`, `a0bdbd2`)**: `ChatAndSettings.tsx` was split into one file per component, and per-provider request building and response parsing moved to `src/lib/chatApi.ts` (ADR-021). The "no provider-abstraction interface" part still holds — providers remain branches, now in one pure, unit-tested module instead of a component. GPT4ALL is still reachable only through the Vite dev proxy; the production server and nginx image do not proxy it (documented in README/AGENTS.md by `27bd7dc`/`a8f5710`).

---

## ADR-004: Replace PWA with sirv-cli — zero-install npx/pnpm-dlx distribution

**Date**: 2026-02-08 (initial commit `7b6d374` onward)
**Status**: Accepted

**Context**: The project originally shipped as a PWA (service worker + manifest). The goal shifted to distributing the app as a zero-install CLI tool runnable via `npx`/`pnpm dlx`.

**Decision**: `7b6d374` (:zap:) removed the PWA approach and introduced `sirv-cli` as the static file server, invoked through `bin/start.js`. Follow-up commits fixed the binary resolution (`43938c6` :bug:), added a `prepare` script to auto-build `dist/` on install-from-GitHub (`15a2d42` :wrench:), and added `--ignore-scripts` to the Dockerfile's `pnpm install` so `prepare` doesn't run before sources are copied (`568713d` :whale:). `0639b221` (:fire:) later cleaned up leftover service-worker references from Dockerfile/`.htaccess`. Commits: `34d14e9`.

**Consequences**: Simpler distribution model (one `pnpm dlx local-ai-chat-frontend` command) but no offline/installable-app capability. The package was also renamed `chat-fe` → `local-ai-chat-frontend` (`0dfab71` :package:, `11396258` :pencil2:) to match this distribution model.

**Update-001 (2026-08-14, `6ce9ea7`)**: The package manager itself moved from pnpm to bun — see ADR-012. The zero-install distribution model this ADR describes is unchanged; only the underlying tool invoked by `npx`/`bunx` differs.

**Update-002 (2026-09-26, `c27294a`)**: `package.json` replaced the `sirv-cli` dependency with `sirv` (library), for a small Node HTTP server in `bin/start.js` that can add security headers (ADR-022). As of `a8f5710` the rewritten `bin/start.js` is not committed yet, so the committed script still invokes `sirv-cli` — see the working-tree note at the top.

---

## ADR-005: Biome as the sole linter/formatter — replaces ESLint/Prettier

**Date**: 2026-03-05 (initial commit `9246c78` onward)
**Status**: Accepted

**Context**: The project needed a lint/format toolchain alongside the new Playwright E2E setup (ADR-006).

**Decision**: `9246c78` (:wrench: "Add Biome and Playwright, update dockerignore and lockfile") introduced Biome. `7300ec7` (:art:) configured Biome v2 and reformatted all source files in one pass. `5f936fa` (:arrow_up:) upgraded Biome v1.9 → v2.4.5 shortly after.

**Consequences**: One tool covers both lint and format (`pnpm lint`, `pnpm format`), replacing the ESLint+Prettier combo. `biome.json` scopes to `src/` and `tests/`; `dist/` is excluded.

**Update-001 (2026-07-20, `98198a2`)**: Bumped `$schema` from `2.4.5` → `2.5.4` and migrated the linter config key from the deprecated `"recommended": true` shorthand to `"preset": "recommended"`. Note that a separate ESLint flat config (`eslint.config.js`) still exists in the repo but remains unwired to any script or CI job — see [[known_bugs]] #10.

**Update-002 (2026-09-26, `8ff975a`, `0bb4bcf`)**: `biome.json` replaced its own `indentStyle`/`indentWidth` with `useEditorconfig: true`, so `.editorconfig` (ADR-014) is the single source of indentation. The Lint workflow now pins Biome to the version in `bun.lock` (2.5.8) instead of `latest` (ADR-009 update).

---

## ADR-006: Playwright — E2E and screenshot testing

**Date**: 2026-03-05 (initial commit `e959d3a` onward)
**Status**: Accepted

**Context**: No automated UI testing existed before this point.

**Decision**: `e959d3a` (:white_check_mark: "Add Playwright E2E tests and migrate linter to Biome") added Playwright alongside the Biome migration, with a screenshot spec under `tests/e2e/`.

**Consequences**: `pnpm test:e2e`, `pnpm test:e2e:ui`, and `pnpm screenshot` became part of the standard command set. Coverage is screenshot/E2E only — no unit test framework has been introduced.

**Update-001 (2026-09-26, `a5a42c0`, `f50e18b`)**: Unit tests were introduced with Vitest (ADR-017), and Playwright grew from screenshots to GUI functional tests against a mocked LLM plus production-server checks (ADR-023). The screenshot spec still runs in the mobile/tablet/fhd projects.

---

## ADR-007: pnpm workspace overrides — esbuild security patching (volatile)

**Date**: 2026-03-05 (initial commit `7e5715d` onward)
**Status**: Superseded

**Context**: A vulnerable transitive `esbuild` dependency needed patching.

**Decision**: The record of a decision that was tried, reverted, and retried:
1. `7e5715d` (:lock:) added pnpm overrides to patch the vulnerable transitive dependency.
2. `3c83095` (:rewind:) reverted this — removed the `pnpm-workspace.yaml` overrides and reverted the lockfile.
3. Months later, `0c74d4a` re-added pnpm workspace configuration specifically to *allow* esbuild builds (i.e., permit its postinstall/build script under pnpm's default script-blocking).
4. `2c2b8ac` updated the esbuild version and added overrides again in the workspace config.
5. `dcc6df1` then removed the "minimum release age" exclusions and overrides from that same workspace config.

**Consequences**: This override configuration has changed direction multiple times and should be treated as unstable — check `pnpm-workspace.yaml` directly for the current state rather than trusting any single past commit here.

**Update-001 (2026-08-14, `6ce9ea7`)**: The `allowBuilds: esbuild: true` entry was removed from `pnpm-workspace.yaml` as part of the pnpm-to-bun migration (ADR-012). The file itself was not deleted and is now dead weight — pnpm is no longer the project's package manager, so this file should be removed entirely rather than edited further.

---

## ADR-008: `.npmrc` policy — no install scripts, minimum release age

**Date**: 2026-03-05 (initial commit `9fc674a` onward)
**Status**: Accepted

**Context**: Paired with ADR-007's esbuild concerns, install-time script execution needed a policy.

**Decision**: `9fc674a` (:wrench:) simplified `.npmrc` to pnpm defaults, keeping `strict-peer-dependencies=false`. `5c60a0f` later updated `.npmrc` to ignore install scripts and set a minimum release age (a supply-chain-hardening measure — delays picking up freshly-published, potentially-compromised package versions).

**Consequences**: Reduces exposure to malicious postinstall scripts and just-published/compromised packages, at the cost of needing explicit opt-in (ADR-007's workspace overrides) for packages like esbuild that require their install script to function.

**Update-001 (2026-09-26, `a7ef4e3`)**: The pnpm-era `strict-peer-dependencies=false` line was removed from `.npmrc`.

---

## ADR-009: CI/CD workflow separation — build, lint, audit and test hardening

**Date**: 2026-02-09 (initial commit `732e30d` onward)
**Status**: Accepted

**Context**: CI needed to build a Docker image, lint the code, and audit dependencies, while working within an internal registry proxy ("takumi-guard") that doesn't support `pnpm audit` directly.

**Decision**: `732e30d` (:construction_worker: "Modernize CI workflows and update project docs") established the current three-workflow split: `build.yml`, `lint.yml`, `audit.yml`. `d98bfdc` (:green_heart:) upgraded `actions/checkout` to v5, added a `develop` branch trigger, and switched linting to run through reviewdog. `ad9e993` removed a `pnpm audit` step because it was incompatible with the takumi-guard registry proxy, and `3d3ed88`/`2df4fe0`/`4389a04` added an npm advisory audit job as a separate, compatible replacement. `84f6c8c` and `9fe8585` bumped Node to v24 in the audit workflow and Dockerfile base image respectively. `d450b08` added `.actrc` config and installed the Docker CLI in the build workflow (for local `act`-based CI testing).

**Consequences**: Dependency auditing runs via a registry-proxy-compatible path rather than native `pnpm audit`; keep this in mind if `pnpm audit` mysteriously fails in CI — it's expected, not a regression.

**Update-001 (2026-07-20, `98198a2`)**: Added `act`, `act:audit`, `act:build`, `act:lint` scripts to `package.json`, giving each CI job a matching local-emulation command via `.actrc` (see [[infrastructure]]) and `act`/Podman (ADR context: `d450b08` had already added `.actrc` and Docker-CLI-for-act support). Also added `test:e2e:headed` as a new Playwright script alongside these.

**Update-002 (2026-07-20, `1e98095`)**: Bumped pinned Action versions across all three workflows — `actions/checkout` → v6, `pnpm/action-setup` → v6, `actions/setup-node` → v7 (in `audit.yml`), plus adjustments to `lint.yml`'s step structure. Routine dependency-currency maintenance, no behavioral change to what each workflow does.

**Update-003 (2026-08-14, `8b2a247`)**: `actions/checkout` bumped to v7 across all three workflows. `audit.yml`'s `pnpm/action-setup` + `actions/setup-node` steps were replaced with `oven-sh/setup-bun@v2`, and both jobs now run `bun install --frozen-lockfile` / `bun audit --audit-level=high` instead of the pnpm equivalents — part of the pnpm-to-bun migration (ADR-012).

**Update-004 (2026-09-05, `f403644`)**: Dependabot was added for `github-actions`.

**Update-005 (2026-09-26, `0bb4bcf`)**: Every Action is pinned to a commit SHA with a `# vX.Y.Z` comment (checkout v7.0.1, setup-takumi-guard-npm v1.2.0, setup-bun v2.2.0, setup-biome v2.7.1), Biome is pinned to 2.5.8, all workflows also run on `pull_request`, Dependabot also watches the `bun` ecosystem, and a fourth workflow `test.yml` runs `bunx tsc -b` and `bun run test:run` (installing with `--ignore-scripts` so `prepare` does not build first). Pinning trades automatic minor updates for reproducibility; Dependabot is what keeps the pins current.

**Update-006 (2026-10-04, `c405e8e`, `9d1f071`, `87fcc43`)**: The takumi-guard, Bun setup, Bun package cache (`~/.bun/install/cache`, keyed on `bun.lock`) and frozen install were extracted into a composite action, `.github/actions/setup`, shared by the audit and test jobs. `test.yml` gained a `changes` job (`.github/scripts/detect-changes.sh`) that maps the changed files to the jobs that need to run: typecheck, Vitest (`--changed` when only `src/` changed, full otherwise) and the Playwright `functional` / `production` projects. Dependency, tooling and CI changes select everything. Superseded PR runs are cancelled, Playwright browsers are cached, and a single `test-result` job is the check to require in branch protection (skipped jobs count as passed). Playwright uses half of the runner's cores in CI (`87fcc43`).

**Update-007 (2026-11-23, `dedacae`)**: In the composite action, `oven-sh/setup-bun` was replaced by `jdx/mise-action` (v5.2.7, SHA-pinned, mise 2026.11.3), which installs the Node.js and Bun versions pinned in `mise.toml` (ADR-025). The Bun cache step is unchanged. `lint.yml` still uses `setup-biome` (Biome 2.6.8 since `bd2711f`), so Biome is not managed by mise.

**Update-008 (2026-11-23, `574db68`)**: `test.yml` gained a `quint` job that runs `quint:typecheck`, `quint:test` and `quint:run` on `ubuntu-slim` and caches Quint's downloaded Rust evaluator (`~/.quint`, keyed on `bun.lock`) with the SHA-pinned `actions/cache`. `detect-changes.sh` selects it when `specs/quint/` changes, or whenever every job is selected (dependency, tooling or CI changes). `test-result` now also waits for it (ADR-026).

**Update-009 (2026-11-28, `6655964`, `0fdae56`)**: Dependabot bumped `biomejs/setup-biome` from v2.7.1 to v2.8.0 (SHA-pinned) in `lint.yml` (`6655964`). Separately it bumped `@biomejs/biome` from 2.6.8 to 2.6.9, so `bun.lock` now has 2.6.9 (`0fdae56`). Neither commit changed the action's `version: 2.6.8` input, although its comment says to keep it in sync with `@biomejs/biome` in `bun.lock`. As of `1f61e88`, CI therefore lints with Biome 2.6.8 while `bun run lint` uses 2.6.9. This is an open inconsistency, not a decision.

**Update-010 (2026-12-17, `7a494e9`)**: `lint.yml`'s `version` input was bumped to 2.6.9, so CI and `bun run lint` use the same Biome again and the inconsistency in Update-009 is resolved. The sync between the two values is still kept by hand; Dependabot bumps `bun.lock` but not this input.

**Update-011 (2026-12-26, `efffb81`)**: Dependabot bumped `@biomejs/biome` from 2.6.9 to 2.6.12 in `bun.lock` (merged in `91e03b9`) and, as Update-010 anticipated, did not change `lint.yml`'s `version: 2.6.9` input. As of `14e570d`, CI therefore lints with Biome 2.6.9 while `bun run lint` uses 2.6.12. The inconsistency described in Update-009 is open again; it is a side effect of the manual sync, not a decision.

**Update-012 (2026-12-30, `17bdc5a`)**: The hand-kept sync was dropped: `lint.yml` no longer passes a `version` input to `biomejs/setup-biome`. With the input omitted, the pinned v2.8.0 action looks for the version in the project's lockfiles first, so CI uses the `@biomejs/biome` version locked in `bun.lock` (2.6.12) and follows Dependabot bumps without a second edit. This resolves the inconsistency in Update-011. The trade-off is that the version now depends on the action's detection: if it could not read `bun.lock`, it would fall back to the `package.json` range, then to the `$schema` version in `biome.json`, then to the latest release. The same commit updated that `$schema` URL from 2.6.8 to 2.6.12; it is still updated by hand.

**Update-013 (2027-01-02, `656d43f`)**: `jdx/mise-action` was bumped from v5.2.7 to v5.7.0 (SHA-pinned) in the composite action, the newest release that was at least seven days old (see ADR-025 Update-003). The mise version it installs was bumped at the same time, from 2026.11.3 to 2026.12.18 (ADR-025 Update-005). The breaking changes in between (v5.6.1, v5.6.2) concern GitHub Enterprise Server, an unset `version`, a failing `mise env` and self-hosted runners, so none is expected to apply here; CI had not been run with it at the time of writing.

**Update-014 (2027-01-02, `a8bff34`)**: `build.yml` became the release workflow, and the workflows were revised after a review. CI had not been run with these changes at the time of writing.

- **Release build**: `build.yml` runs only on `vX.Y.Z` tags and calls `audit.yml`, `lint.yml` and `test.yml` through `workflow_call`. The image build waits for lint and test only; a failing audit does not stop it, which is intended.
- **Image check before a release**: a `docker` job in `test.yml` builds the image on pull requests and `main`/`develop` when `docker/`, dependencies, the toolchain or CI files change. It is skipped on tags, where `build.yml` builds the image.
- **Change detection**: `mise.toml` now selects every test job. Before, a change to it alone skipped them all.
- **Concurrency**: pull requests share a group per ref, and a newer push cancels the older run. Every other run gets its own group from `github.run_id`, because a pending run is replaced by the next one in its group, and a commit SHA would be shared by `main` and a tag pushed together. `audit.yml` and `lint.yml` use a fixed prefix: in a called workflow `github.workflow` is the caller's name, so both would otherwise land in the same group and cancel each other.
- **Time limits**: the `quint` job moved from `ubuntu-slim`, which stops jobs after 15 minutes, to `ubuntu-latest`; 3 of 13 recent runs had hit that limit. Every `ubuntu-latest` job has a 20-minute timeout.
- **Hardening**: `permissions: contents: read` is set in every workflow, `actions/checkout` no longer persists its credentials, and expressions are passed to `run` steps through `env`.
- **Dependabot**: version updates wait seven days (`cooldown`, ADR-025 Update-003), and the Docker image is now watched. Security updates are not delayed. A mise image bump changes only the Dockerfile, so the `version` in `.github/actions/setup` has to follow by hand.

**Update-015 (2027-01-02, GitHub repository setting, not in any commit)**: `main` is now a protected branch that requires the `test-result` check from GitHub Actions. Administrators are exempt at the user's request, so the maintainer can still push directly; for them a failing test does not block a push or merge. Reviews and an up-to-date branch are not required, lint and audit are not required checks, and force pushes and branch deletion are disallowed. Renaming the `test-result` job requires updating this setting, or pull requests will wait for a check that never reports.

**Update-016 (2027-01-02, `9aa35d4`)**: Pushing `main` together with its release tag ran lint, audit and test twice on the same commit: once called by `build.yml` and once for the branch. The branch run now skips them.

- **Check**: the new reusable workflow `release-tag.yml` looks for a `vX.Y.Z` tag on the pushed commit with `git ls-remote --tags`. `lint.yml`, `audit.yml` and `test.yml` call it first and skip their jobs if there is one. Pull requests and the tag run itself are always checked, and nothing is skipped when the tags cannot be read.
- **Which run is kept**: the tag run, because the image build waits for its lint and test jobs.
- **Limits**: `main` and the tag have to be pushed together (`git push --follow-tags`). If `main` is pushed first, the tag may not exist yet when the check runs, and everything runs twice as before. The tag pattern has to stay in step with `build.yml`. Every other run waits for one more short job.
- **Branch protection**: `test-result` still reports, and counts the skipped jobs as passed (Update-015).

The branch push of `9aa35d4` itself, which had no tag, ran every check and passed. The skipping has not been seen on GitHub yet; the check was only tried locally against the repository's real tags.

---

## ADR-010: Documentation restructuring — relocation of docs and AI-agent config

**Date**: 2026-03-13 (initial commit `6d650e9` onward)
**Status**: Superseded

**Context**: Project docs and AI-assistant configuration needed a stable, discoverable home as the project grew.

**Decision**: Docs started at `docs/spec/` (`6d650e9`). `CLAUDE.md` moved to `.claude/` with Podman instructions added to the README (`493b7ee` :memo:), then to `.claude/rules/` alongside new Gemini/Codex configs (`4b3a964`). Git tracking was tightened to include `.claude/rules` and `CLAUDE.md` while ignoring only local history files (`31b37f5`), and `.claude/settings.local.json` was excluded (`c59a5dd`). `76a83b1` (:memo:) restructured the AI-agent docs and migrated `docs/spec` → `docs/analyzed`, the layout now referenced throughout `.claude/CLAUDE.md`. `9798a0a` (:gear:) configured Codex to load `CLAUDE.md` as project docs, and `ebd5b0f` added the initial CLAUDE.md and Claude Code rule files.

**Consequences**: Current canonical locations are `.claude/CLAUDE.md` (main instructions) and `docs/analyzed/*.md` (component/screen/db/utility/overview docs) — don't recreate `docs/spec/`, it was deliberately superseded.

**Update-001 (2026-08-14, `6ce9ea7`, `0fd9671`, `01d8c59`)**: Superseded by ADR-013. A further migration had moved `docs/analyzed/*.md` → `.claude/analyzed/*.md`, with `docs/analyzed/` deleted and `.claude/CLAUDE.md`'s workflow references repointed accordingly. It was reversed the same day — see ADR-013 for the current (much simpler) documentation layout.

---

## ADR-011: `dist/` build-artifact tracking — gitignored, built on demand

**Date**: 2026-03-13 (initial commit `057f5ca` onward)
**Status**: Accepted

**Context**: `dist/` is Vite's build output. Whether to commit it is in tension with `bin/start.js`'s need to serve *something* for users who install via `pnpm dlx` from a git ref rather than a published npm tarball (where `prepare` runs `pnpm build` on install, per ADR-004).

**Decision**:
1. `057f5ca` (2026-03-13) added `dist/` to `.gitignore` and removed tracked build artifacts — the "don't commit `dist/`" position, matching `docs/analyzed/overview.md`'s note "Build output (do not commit manually)".
2. `a52858b` (2026-06-13, 12:36) re-added `dist/index.html`, `dist/favicon.png`, and built JS/CSS assets directly to the repo, editing `.gitignore` to allow it.
3. `741e161` (2026-06-13, 12:41) followed up, further adjusting `.gitignore` to include `dist/` and adding a `prepare` script to `package.json`.
4. `0e1b1b0` (2026-06-13, 12:42) reversed course again, removing the favicon and `index.html` from `dist/`.
5. `251328e` (2026-06-13, 14:15) re-added the same `dist/` files a third time — `dist/index.html`, `dist/favicon.png`, and built assets were tracked in git as of that commit.
6. `aac5c0f` (2026-07-20) — labeled "Refactor code structure for improved readability and maintainability" but its actual diff only deletes `dist/assets/index-B4z3HPQR.css` and `dist/assets/index-BxL49gm8.js` (70 lines removed, no source files touched). **Mislabeled commit message** — the content is a partial reversal back toward "don't commit built assets," not a refactor. `dist/index.html` and `dist/favicon.png` were not touched by this commit, so `dist/` tracking is now in a mixed state (HTML/favicon tracked, JS/CSS assets not).

**Consequences**: This has oscillated across a full day and contradicts the "do not commit manually" guidance that was present in the now-migrated `docs/analyzed/overview.md` (see [[notes]] for the doc migration). Treat `dist/` tracking as unresolved — check `.gitignore` and `git ls-files dist/` directly before assuming either policy. Also note commit message accuracy has degraded here (`aac5c0f`'s message doesn't describe its actual change) — verify diffs directly rather than trusting subject lines for this file's history.

**Update-001 (2026-08-16, `b2b249a`, `7140fed`)**: The oscillation continued for a second full day, this time also pulling `bin/start.js` into the same back-and-forth (it had been deleted entirely in an earlier, since-superseded cleanup — see ADR-015). `b2b249a` un-ignored and committed `dist/`; `0c58a5f` reverted that; `b7f42dc` partially un-committed `dist/index.html`/`favicon.png` without touching `.gitignore`; `a5a4b1b` re-created `bin/start.js`, re-committed `dist/`, and un-ignored both directories; `a2d7640` reverted `dist/` tracking again and re-ignored both. `7140fed` resolved the oscillation by splitting the two files' policies apart: `bin/start.js` is a small hand-written script, not a build artifact, so it stays tracked in git (`.gitignore`'s `bin/` entry was removed for good); `dist/` remains gitignored, and `bin/start.js` itself now builds it on demand if missing (see ADR-015).

As a result, `dist/` is *not* tracked in git — it is always gitignored and always built fresh, either by CI/local `bun run build` or by `bin/start.js`'s on-demand build path. `bin/start.js` *is* tracked, since it is source, not output. This distinction (source vs. generated artifact) is what the five-day oscillation across ADR-011 was ultimately missing — earlier attempts treated both files as one unit.

---

## ADR-012: Package manager migration — pnpm to bun

**Date**: 2026-08-14 (initial commit `f7061c0` onward)
**Status**: Accepted

**Context**: The project had used pnpm since its early commits (ADR-007, ADR-008). The `packageManager` field, lockfile, CI workflows, Docker build, and every doc that told a contributor how to install/build/run the project were all pnpm-specific.

**Decision**: Switched the package manager to bun across the whole repo in a single day:
- `package.json`: `packageManager` → `bun@1.2.20`; `prepare`/`prepack` scripts → `bun run build` (`6ce9ea7`).
- Lockfile swapped: `pnpm-lock.yaml` removed, `bun.lock` committed (`f7061c0`).
- `Dockerfile` and `docker-compose.yml` build/run steps switched to `bun install` / `bun run …` (`253a0be`).
- `playwright.config.ts`'s `webServer.command` switched from `pnpm run dev` to `bun run dev` (`d68a159`).
- `.github/workflows/audit.yml` replaced `pnpm/action-setup` + `actions/setup-node` with `oven-sh/setup-bun@v2`, and its steps now run `bun install --frozen-lockfile` / `bun audit --audit-level=high` (`8b2a247`, see ADR-009 update).
- `.gitignore` / `.dockerignore`: `pnpm-debug.log*` → `bun-debug.log*`, `.pnpm-store` → `.bun` (`9cd1fdd`).
- `README.md` install/dev/build commands rewritten from `pnpm` to `npx`/`bunx`/`bun run` equivalents (`95f7eb3`).

Two unused, unreferenced source files (`src/App.css`, `src/utils/maked.js` — both already empty) and an unreferenced asset (`src/assets/react.svg`) were deleted in the same commit as the lockfile swap (`f7061c0`), unrelated to the package-manager change itself but bundled into the same cleanup pass.

**Consequences**: `pnpm-workspace.yaml` (see ADR-007 update) is now dead weight and should be deleted in a follow-up — it wasn't removed as part of this migration. Anyone still invoking `pnpm install`/`pnpm run …` locally will hit a `packageManager`-mismatch error from corepack; the correct commands are documented in `AGENTS.md` and `README.md`.

**Update-001 (2026-09-27, `75f404f`, `4d2c660`, `dedacae`)**: `bun.lock` was regenerated to remove a duplicate `@rolldown/pluginutils` entry left by a merge, which had made `bun audit` fail with `InvalidPackageKey` (`75f404f`). `packageManager` was bumped to `bun@1.4.4` to match the lockfile format (`4d2c660`). The same Bun version is now also pinned in `mise.toml` (ADR-025), so the two values must be bumped together.

---

## ADR-013: Consolidate AI-agent docs into `AGENTS.md` — drop `.claude/analyzed/`, `.claude/rules/`, `.codex/`, `.gemini/`

**Date**: 2026-08-14 (initial commit `6ce9ea7` onward)
**Status**: Accepted

**Context**: ADR-010 had built up a layered docs structure — `.claude/CLAUDE.md` plus `.claude/rules/{code-style,commands,security}.md` plus 19 files under `.claude/analyzed/` — alongside separate `.codex/config.toml` and `.gemini/GEMINI.md` configs for other AI tools. This had grown large and duplicative, and `.claude/CLAUDE.md` itself had drifted out of sync with the actual repo layout (referencing files/dirs that no longer matched reality).

**Decision**: Deleted the whole layered structure in favor of one file: `.claude/CLAUDE.md` was removed (`6ce9ea7`); all 19 `.claude/analyzed/*.md` files plus the three `.claude/rules/*.md` files were removed (`0fd9671`); `.codex/config.toml` and `.gemini/GEMINI.md` were removed (`01d8c59`). `AGENTS.md` was rewritten to be self-contained — it now directly states the project overview, key files, commands, code style, and security guidance that used to live across the deleted `.claude/rules/*.md` files, rather than pointing to them by reference. A root-level `CLAUDE.md` was added containing a single `@AGENTS.md` import, so tools that specifically look for `CLAUDE.md` still resolve to the same content (`01d8c59`).

**Consequences**: One canonical instructions file (`AGENTS.md`) instead of five-plus scattered ones — lower risk of the docs drifting out of sync with the repo the way `.claude/CLAUDE.md` had. This directly supersedes ADR-010's "current canonical locations" note. If per-topic rule files are reintroduced later, keep them referenced from `AGENTS.md` rather than letting `AGENTS.md` and the rule files describe the repo independently, which is what caused this rewrite.

**Update-001 (2026-08-16, `5f05ccc`)**: Claude Code's slash-command docs were migrated from flat files under `.claude/commands/*.md` to the `.claude/skills/<name>/SKILL.md` layout (each skill gets its own directory). `code-analyze.md` and `update-adr.md` moved as-is; `make-lp.md` and `make-social-preview.md` were merged/rewritten into `.claude/skills/make-lp/SKILL.md`. This is a mechanical reorganization to match Claude Code's skills convention, not a content change to `AGENTS.md` itself.

**Update-002 (2026-08-16, `5d7b4ef`, `cc6f408`)**: `setup-act` and `make-social-preview` skills were added (the latter as its own skill again, separate from `make-lp`).

**Update-003 (2026-09-26, `c5ddc65`, `f86e533`, `a8f5710`)**: The root `CLAUDE.md` (a one-line `@AGENTS.md` import) was deleted, leaving `AGENTS.md` as the only project instruction file. Skills now write their analysis output under `z-ai/` (git-ignored since `aec6190`): `code-analyze` → `z-ai/code/{CATEGORY}.md`, `update-adr` → `z-ai/code/ADR.md` (this file). `docs/ADR.md` is therefore no longer regenerated. `AGENTS.md` gained rules for English-only code comments, code-health checks (ADR-024), and the security practices of ADR-020/022.

**Update-004 (2026-09-27, `fb1aace`, `7bf9a4d`, `c3720c9`)**: The skill docs were revised (`fb1aace`). `AGENTS.md` now lists `docs/ADR.md` and `docs/DESIGN.md` as project docs on the GitHub Pages site, and states that the sub-agents it names are user-level definitions (`~/.claude/agents/`), not tracked in the repository (`7bf9a4d`). The `code-analyze` skill was removed from the repository (`c3720c9`), leaving `make-lp`, `make-social-preview`, `setup-act` and `update-adr` under `.claude/skills/`.

**Update-005 (2026-11-23, `0e64d9c`)**: The four remaining skills were deleted as obsolete, so the repository no longer tracks any `.claude/skills/`. The commit gives no further reason; presumably the skills are now maintained only as user-level skills (`~/.claude/skills/`), like the sub-agents (Speculative). `AGENTS.md` stays the only project instruction file.

**Update-006 (2026-11-28, `555a5b8`)**: Per-topic rule files were reintroduced under `.claude/rules/`, following the guidance in Consequences above. The Code style, Code health checks and Security sections of `AGENTS.md`, plus the rule sentences in its Key files and Commands sections, were split into one file per topic: `toolchain.md`, `code-style.md`, `ui.md`, `code-health.md`, `quint.md`, `security.md` and `security-server.md`. Claude Code loads these files automatically. `ui.md` and `security-server.md` use `paths:` frontmatter, so they apply only to matching files. `AGENTS.md` keeps the overview, key files and commands, and gained a Rules section that lists each file, so agents other than Claude Code can find and read them before editing. `AGENTS.md` remains the entry point, and the rules now live in one place each instead of being repeated in `AGENTS.md`.

---

## ADR-014: Landing page hardening — social metadata, style guide, editor config

**Date**: 2026-08-14 (initial commit `f50b378` onward)
**Status**: Accepted

**Context**: Several small, independent polish items landed the same day as the pnpm→bun migration and doc consolidation (ADR-012, ADR-013).

**Decision**:
- `.editorconfig` added, matching Biome's existing 2-space/no-tabs convention (`f50b378`).
- `docs/DESIGN.md` added, documenting Biome/TypeScript/React/component-structure code style guidelines (`e8db5cc`).
- Four Claude Code slash-command docs added under `.claude/commands/`: `code-analyze.md`, `make-lp.md`, `make-social-preview.md`, `update-adr.md` (this ADR file is itself generated by the last of these) (`7500294`).
- `docs/index.html` gained a `social-preview.png` Open Graph/Twitter Card image plus expanded meta tags (`82e8289`).

**Consequences**: These are additive, low-risk changes with no architectural coupling to the app itself — grouped here as one ADR because they're same-day polish, not because they share a rationale.

**Update-001 (2026-08-16, `dd4c5e8`, `a734a22`, `1058e49`, `3c28314`)**: The landing page switched its i18n to the `multilanguagejs` CDN build with five languages (en/ja/zh/es/ru), gained copy-to-clipboard buttons with SVG icons, and `docs/llms.txt` was added for LLM-assisted discovery. The `make-lp` skill was rewritten to describe this stack. The landing page's one-liner changed from `npx github:hidao80/local-ai-chat-frontend` to `npx local-ai-chat-frontend` (`9ca1e0f`, `83a1baa`) while `README.md` still shows the `github:` form (`681c35e`) — the two currently disagree, and whether the package is published to the npm registry is not recorded in the history (unverified).

**Update-002 (2026-09-26, `93787ac`)**: `README.md` switched to `npx local-ai-chat-frontend` as well, so README and the landing page now agree. Version commits (`1.1.0` through `1.2.7`) followed; the history does not record the npm publishing step itself.

**Update-003 (2027-01-02, `c9366c0`, `1f5c86b`, `b8d49b0`, `0c3a022`, `6dc3776`, `d246a6d`)**: The landing page was brought in line with the app and revised at the user's request. `docs/DESIGN.md` describes the resulting rules.

- **Languages**: Chinese was split into Simplified (`zh-Hans`) and Traditional (`zh-Hant`), which makes seven languages. A saved `zh` choice becomes Simplified.
- **Fonts and emoji**: the page uses Noto fonts and Noto Emoji images, so it looks the same on every system and does not rely on Microsoft fonts. The Japanese and Chinese fonts are loaded only when that language is shown. They come from jsDelivr at fixed versions instead of being kept in the repository, because the user did not want to redistribute the fonts with a licence file. The page therefore contacts that CDN; the app itself loads no fonts from it.
- **Colors**: accents are flat colors instead of CSS gradients.
- **Lighthouse**: every category reached 100 when measured locally; the user accepts 91 or more. The page stays hidden until its texts are in place, so that nothing shifts, and is shown anyway when JavaScript is off.
- **Screenshots**: they are now WebP files in `docs/` instead of GitHub attachments, and have to be retaken when the UI changes.

---

## ADR-015: `bin/start.js` on-demand build — abandon `bunx` for direct git-ref execution

**Date**: 2026-08-16 (initial commit `a5a4b1b` onward)
**Status**: Accepted

**Context**: `bin/start.js` (the `npx`/`bunx` entry point serving `dist/` via `sirv-cli`, see ADR-004) had been deleted in an earlier cleanup as "obsolete," leaving `npx`/`bunx github:hidao80/local-ai-chat-frontend` unable to start at all — there was no `dist/` and no server script. The goal was to make direct execution from a raw git ref work again without committing `dist/` (see ADR-011).

**Decision**: `a5a4b1b` re-created `bin/start.js` and added an on-demand build step: if `dist/index.html` is missing, it shell out to `npx vite build` before starting `sirv-cli`. `package.json` also gained a `trustedDependencies` entry (self-referencing the package name) to work around Bun's default lifecycle-script blocking, in case `prepare` was needed instead. In practice, testing against the real GitHub ref showed this doesn't work under `bunx`: `bunx` installs the package into an isolated temp `node_modules/<pkg>/` without pulling in `devDependencies` (`@tailwindcss/postcss`, `tailwindcss`, `typescript`, etc.), so the on-demand `vite build` fails on the PostCSS config requiring `@tailwindcss/postcss`, which isn't present. `npx` was tested against the same ref and works, because npm's dependency resolution for a git-ref install pulls in enough of the dependency tree for `vite build` to succeed. `7140fed` and `a6c3a58` then removed `bunx` from README.md, `docs/index.html`, and `bin/start.js`'s own printed usage tip, replacing it with `npx` and a note directing Bun users to `git clone && bun install && bun run build && bun start` instead.

**Consequences**: `npx https://github.com/hidao80/local-ai-chat-frontend` is the only supported one-liner for running the app directly from GitHub without cloning. `bunx` against the same ref is known to fail and is not advertised anywhere in user-facing docs. The `trustedDependencies` entry and the on-demand build path in `bin/start.js` remain in place (they don't hurt, and the on-demand build still helps `npx` users and local `bun start` after a `dist/` wipe), but they should not be read as having solved the `bunx` case — see [[known_bugs]] if `bunx` support is attempted again; the root cause (`devDependencies` not installed for a temp git-ref install) would need a different fix, e.g. publishing to the npm registry or shipping a pre-built tarball via GitHub Releases, both discussed and deferred.

**Update-001 (2026-08-16, `8451021`, `7f725f5`)**: `package.json`'s `bin` briefly pointed at `./dist/start.js` and was reverted to `./bin/start.js` in the next commit; `files` became `["bin", "dist", "public"]` and the self-referencing `trustedDependencies` entry was removed.

**Update-002 (2026-09-26, `a7ef4e3`)**: The package was versioned `1.0.0` with publish metadata (description, license, author, homepage, repository, bugs, keywords, `engines.node >= 18`).

**Update-003 (2026-11-23, `e12d0f2`)**: `engines.node` was raised to `^20.19.0 || >=22.12.0`, the requirement of Vite 8, its React plugin and rolldown. A check across Node versions showed that serving an existing `dist/` works on Node 18, but the build fails below 20.19 / 22.12 (on 18, rolldown imports `styleText` from `node:util`, which does not exist there). Because `dist/` is not in git (ADR-011), running directly from a git ref always builds on first start, so the old `>=18` claim was wrong for that path.

---

## ADR-016: Tailwind Typography — single plugin registration

**Date**: 2026-08-16 (initial commit `94b3184` onward)
**Status**: Accepted

**Context**: Tailwind CSS v4 uses CSS-first configuration (`src/index.css`: `@import "tailwindcss";` plus `@plugin "@tailwindcss/typography";`), but `tailwind.config.js` had also been left importing and registering the same `@tailwindcss/typography` plugin via the legacy `plugins: [typography]` array — a leftover from the v3-style config that CSS-first `@plugin` was meant to replace.

**Decision**: `94b3184` removed the `import typography from '@tailwindcss/typography'` line and the `plugins: [typography]` array from `tailwind.config.js`, leaving `src/index.css`'s `@plugin` directive as the single registration point. `tailwind.config.js` is kept only for `content` globs and `theme.extend`.

**Consequences**: One source of truth for plugin registration, avoiding any risk of double-invocation. `tailwind.config.js` is still present (not fully removed) because it still supplies `content`/`theme` — this is expected under v4's config model, not a leftover.

**Update-001 (2027-01-02, `ba12928`)**: The plugin was registered, but chat messages did not use its `prose` classes, so Tailwind's reset left Markdown lists without markers and headings unstyled. `Chat.tsx` now applies them through `MARKDOWN_CLASSES`. Only paragraphs keep `pre-wrap`; on the whole message it also showed the newlines between HTML tags as blank lines. Long code lines scroll inside the reply instead of widening the chat. Three functional tests in `chat.spec.ts` cover this. Checked in Chromium only.

---

## ADR-017: Vitest unit tests — non-UI logic lives in `src/lib/`

**Date**: 2026-09-26 (initial commit `a5a42c0` onward)
**Status**: Accepted

**Context**: Only screenshot E2E tests existed (ADR-006), and every helper lived unexported inside the component file, so nothing could be tested in isolation.

**Decision**: Vitest was added with jsdom and `fake-indexeddb` (`a5a42c0`, config in `vite.config.ts` by `69f2038`; `coverage/` ignored by `cd1fdb5`). Non-UI logic moved to `src/lib/` with colocated `*.test.ts` (`1bf4aab`: `chatStorage`, `configStorage`, `markdown`, `model`), and `src/lib/` must not import from `src/components/` — `ApiConfig` moved to `src/lib/apiConfig.ts` for that reason (`91521d3`). CI runs `bunx tsc -b` and the unit tests (`test.yml`, ADR-009 update). Commits: `a0bdbd2`.

**Consequences**: Logic is testable without a browser; components keep only UI state. `tsc -b` (not `tsc --noEmit`) is the type-check command, because the root `tsconfig.json` only holds project references.

**Update-001 (2027-01-02, `65436d4`)**: A review of the tests broke the code on purpose in throwaway copies (mutation checks) and found faults that no unit test noticed. Tests now cover multibyte characters split across stream chunks, a last NDJSON line without a newline, an error line in Ollama's stream, an invalid per-provider `sendApiKey` switch (it must fall back to off), the `medium` reasoning-effort fallback, and the default 5 s IndexedDB timeout. Coverage now measures all of `src/` instead of `src/lib/` only, so code without unit tests is visible. Components count as 0% there because only the E2E tests exercise them, which brings the line total to about 46% while `src/lib/` stays at 100%; there is no coverage threshold.

---

## ADR-018: Promise-based IndexedDB layer — user-facing error toasts

**Date**: 2026-09-26 (initial commit `91521d3` onward)
**Status**: Accepted

**Context**: Config and chat-history storage used callback-style IndexedDB code that swallowed errors, leaked connections on failure, and could leave a Promise pending on an aborted transaction.

**Decision**: A shared `src/lib/idb.ts` provides `openDatabase`, `ensureObjectStore` (idempotent upgrade), and `runInStore` (one request per transaction; rejects on open failure, synchronous throw, or abort; always closes the DB). `configStorage` and `chatStorage` are Promise-based on top of it. Failures map to an i18n hint by DOMException name (`storageError.ts`) and are shown as a `sonner` toast at the bottom right (`notifyStorageError.ts`); raw error messages are never shown. Saving a chat keeps its original `createdAt` by reading and writing in one transaction, and the history list is updated in place instead of reloading every session. Commits: `fa973ce`, `a0bdbd2`.

**Consequences**: Storage failures are visible and actionable (private browsing, quota, newer DB version, corruption). `sonner` became a runtime dependency; its injected `<style>` is why the CSP keeps `style-src 'unsafe-inline'` (ADR-022).

**Update-001 (2026-11-23, `e86d7f4`, `76e8456`, `c81b359`)**: `runInStore` now runs the requests to one database one at a time in call order, and gives up a request that does not finish within 5 s with a `TimeoutError` (new hint `storageErrorTimeout`). See ADR-027.

**Update-002 (2027-01-02, `7fda599`)**: The hand-written Promise wrapper was replaced with the `idb` package (`^8.0.4`, now a runtime dependency) at the user's request, to make the storage code easier to read. `openDatabase` was removed in favour of `idb`'s `openDB`, and the nested `onsuccess` callbacks in `chatStorage` and `configStorage` became `await`ed requests inside the same transaction. `ensureObjectStore` and `runInStore` stay, because `idb` provides neither the per-database queue nor the timeout of ADR-027; `db.get()`/`db.put()` shortcuts are not used, since they would bypass both. A `runInStore` callback must await nothing but requests to its store, or the transaction commits early. An explicitly aborted transaction now rejects with `AbortError` instead of a custom message; the toast is unchanged. `idb` listens with `addEventListener`, so the E2E gate in `tests/e2e/support/app.ts` now holds back the `complete` event itself instead of the `oncomplete` handler.

---

## ADR-019: Reasoning capability — from LM Studio's native API

**Date**: 2026-09-26 (initial commit `fa973ce` onward)
**Status**: Accepted

**Context**: Reasoning support was guessed from model names only, so LM Studio models whose names did not match got no reasoning control, and on/off-only models could not be switched at all.

**Decision**: For LM Studio, `GET /api/v1/models` (`capabilities.reasoning.allowed_options`) classifies each model as `effort` (low/medium/high), `toggle` (off/on), `fixed` (always on) or none; other providers and older LM Studio fall back to the name heuristic. The 🧠 mark shows for every reasoning-capable model. Settings shows an effort selector or an on/off selector by type. On `/v1/chat/completions`, a toggle model is switched off with `reasoning_effort: "none"` and on with an effort value (`"on"` is rejected with HTTP 400) — behavior measured against a real LM Studio server. Commits: `a0bdbd2`.

**Consequences**: The detected support is stored in the config (`reasoningSupport`, `reasoningEnabled`) so the chat request matches what Settings showed. Turning thinking on makes it possible, not guaranteed; the model still decides.

---

## ADR-020: API keys per provider — send/save switches

**Date**: 2026-09-26 (initial commit `91521d3` onward)
**Status**: Accepted

**Context**: A security audit found the model list was fetched on every keystroke of the endpoint field with the API key attached (a partially typed host could receive it), and one key was shared across providers, so switching provider sent it to the new provider's default endpoint. The key was also described as "securely" stored while being plain text in IndexedDB.

**Decision**: The endpoint is committed only on blur/Enter. Keys are stored per provider (`apiKeys`), the `Authorization` header is always built from `getAuthKey(config)` (the selected provider's key, or nothing), each provider has a send switch (`sendApiKey`), and a global `saveApiKeys: false` drops keys before they are written. Configs saved with the old single `apiKey` are migrated on load. The UI now says keys are stored unencrypted, and Settings warns when an `http:` endpoint is not loopback. Commits: `fa973ce`, `a0bdbd2`.

**Consequences**: Keys survive provider switches but never cross providers. Changing the endpoint within one provider keeps the key and sends it to the committed endpoint — an explicit user action, controllable with the send switch.

**Update-001 (2027-01-02, `6ac45b1`)**: Stored keys are now encrypted where the browser allows it, and the UI text says so (ADR-032).

---

## ADR-021: One file per component — LLM I/O in `src/lib/chatApi.ts` with streaming

**Date**: 2026-09-26 (initial commit `c27294a` onward)
**Status**: Accepted

**Context**: `ChatAndSettings.tsx` had grown past 1,200 lines. Replies were non-streaming, tokens/s used prompt-inclusive totals over the whole request time, and a reply that arrived after the user switched chats was appended to the chat now on screen.

**Decision**: The file was split into `Settings.tsx`, `Chat.tsx`, `ChatSidebar.tsx`, `ConfirmModal.tsx`, and `Minimap.tsx` (the old file was deleted by `c27294a`). `chatApi.ts` builds each provider's request and reads SSE (OpenAI-compatible, with `stream_options.include_usage`), NDJSON (Ollama), or plain JSON (GPT4ALL, or servers that ignore `stream`). tokens/s is completion tokens over generation time (Ollama's own `eval_duration` when present). A reply is bound to the session it was asked in and saved there even if the user switches away; Enter during IME composition does not send. Commits: `a0bdbd2`.

**Consequences**: Components hold UI state only; request/response code is covered by unit tests. Streaming re-renders Markdown for every message on each chunk — memoizing `renderMarkdown` is an open TODO.

---

## ADR-022: No outbound requests from rendered replies — security headers

**Date**: 2026-09-26 (initial commit `a0bdbd2` onward)
**Status**: Accepted

**Context**: The audit found that DOMPurify's defaults still let model output load external resources (images, `srcset`, CSS `url()` in `style`, media, SVG `image`/`feImage`, forms), which a prompt-injected reply could use to exfiltrate the conversation. No server sent CSP or anti-framing headers, and `sirv-cli` ran with `--cors --dev` in production.

**Decision**: `renderMarkdown` forbids those tags/attributes and turns every non-`data:image` `<img>` into a click-to-open link, done on an inert `DOMParser` document so nothing loads meanwhile (`a0bdbd2`). `index.html` adds a CSP meta (`img-src 'self' data:`, `media-src 'none'`, `object-src 'none'`, `form-action 'none'`, `base-uri 'self'`) (`7516eb5`). Response headers — CSP with `frame-ancestors 'none'` and `connect-src *` (users choose any LLM endpoint), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, COOP — are defined once in `bin/security-headers.json` and mirrored in `nginx.conf` (`7516eb5`), which the Dockerfile now copies (`9e7d0b0`). `bin/start.js` serves them with `sirv` + Node `http`, drops `--cors`/`--dev`, validates `PORT`/`HOST`, and builds without a shell. HSTS is left to whatever terminates TLS.

**Consequences**: As of `a8f5710`, the nginx side and the rendering changes are committed, but `bin/security-headers.json` and the rewritten `bin/start.js` are not, so the committed `npx`/`bun start` path still runs `npx sirv-cli` without the headers (and without `sirv-cli` in `dependencies`). Committing those two files completes this ADR; `tests/e2e/production.spec.ts` checks the headers, SPA fallback, the app under the CSP, and that `nginx.conf` matches the JSON.

**Update-001 (2026-09-26, `c45d95f`)**: `bin/security-headers.json` and the rewritten `bin/start.js` (`sirv` + Node `http`, headers on every response, validated `PORT`/`HOST`, build without a shell, server error handling) were committed, completing this ADR. The `npx` / `bun start` path and the nginx image now serve the same headers.

---

## ADR-023: Playwright functional tests — against a mocked LLM

**Date**: 2026-09-26 (initial commit `f50e18b` onward)
**Status**: Accepted

**Context**: E2E tests only took screenshots; nothing exercised the GUI's behavior, and no real LLM server can be assumed in tests.

**Decision**: Playwright gained a `functional` project (1280×800, `en-US`) whose specs drive the GUI while `page.route` fakes an LM Studio server at `http://localhost:1234` (`tests/e2e/support/app.ts`), including streamed SSE replies and held responses. A `production` project builds the app and serves it with `bin/start.js` on port 4174 (`e7644b1`). Specs cover reasoning controls, chat rendering and sanitization, API-key handling, storage-error toasts, streaming, session-bound replies, IME Enter, and production headers.

**Consequences**: Behavior is testable without an LLM server; `bun run test:gui` runs the functional project. The E2E suite is not run in CI yet.

**Update-001 (2026-10-04, `9d1f071`, `87fcc43`)**: The `functional` and `production` projects now run in CI (`test.yml` `e2e` job, a matrix chosen from the changed files, see the ADR-009 update), using half of the runner's cores. `screenshot.spec.ts` is a documentation tool and never runs in CI. A failed run uploads the Playwright report.

**Update-002 (2027-01-02, `31e66fd`, `72a2c7b`, `15915ba`, `a65f461`, `d17ff13`)**: The same review (ADR-017, Update-001) changed the E2E tests as follows. Each new or changed check was confirmed by breaking the code it guards, except the GPT4ALL, llama.cpp, lost-connection and screenshot checks and the reworked waits in F2 and F5.
- **Providers**: `providers.spec.ts` chats through mocked Ollama (reasoning detection from `/api/show`, NDJSON), GPT4ALL (the `/api/gpt4all` proxy path) and llama.cpp servers; before, only LM Studio was covered end to end.
- **Streaming**: `route.fulfill` delivers a whole body at once, so `streaming.spec.ts` takes its reply piece by piece from a local Node server (`support/streamServer.ts`). It covers text shown as it arrives and a connection lost in the middle of a reply.
- **CSP**: the production test also listens for `securitypolicyviolation`. Watching the console alone did not notice when Zod's `jitless` setting (ADR-030) was removed.
- **No fixed waits**: `waitForTimeout` is gone. Tests wait for a condition instead, such as the message box being usable again or the messages being stored in IndexedDB, and the 5 s timeout in the F6 test passes on Playwright's clock. The trigger was F2, which failed once in a full run; it reloaded the page without waiting for the save, the likely but unconfirmed cause.
- **IndexedDB gate**: the F3 and F4 tests now check that the completion is really being held, because they used to pass even with a broken gate.
- **Other gaps**: an invalid endpoint that would resolve to the app's own origin, Safari's IME Enter (`keyCode` 229), dates following the UI language, and screenshots that fail when the intended view is not shown.
- **Type-check**: `tsconfig.e2e.json` adds `tests/e2e` and `playwright.config.ts` to `tsc -b`, and `detect-changes.sh` runs the `typecheck` job when they change. `@types/node`, until then only a transitive dependency, became a dev dependency for this.

---

## ADR-024: Code-health checks — knip and jscpd

**Date**: 2026-09-26 (initial commit `c27294a` onward)
**Status**: Accepted

**Context**: Unused dependencies (`bootstrap`, `@heroicons/react`) and dead exports had accumulated unnoticed, and there was no check for duplicated code.

**Decision**: `knip.json` and `.jscpd.json` were added, and the unused dependencies removed (`c27294a`). `AGENTS.md` requires running `bunx knip@6.38.0` and `bunx jscpd@5.3.2 src tests bin --reporters console` after refactors or dependency changes; both run through `bunx` with pinned versions rather than as dependencies. `knip.json` ignores only `docs/**` (the independent GitHub Pages site) and the `act` binary; jscpd uses `threshold: 0`, and its HTML report directory `report/` is git-ignored. Commits: `a8f5710`.

**Consequences**: A clean run reports nothing, so new dead code or duplication is visible immediately. Neither check runs in CI yet.

---

## ADR-025: Pin the toolchain with mise — Node.js 26 LTS and Bun

**Date**: 2026-11-23 (initial commit `dedacae` onward)
**Status**: Accepted

**Context**: Bun was pinned only by `packageManager`. CI installed Bun with `oven-sh/setup-bun` and relied on the runner's preinstalled Node.js, which the E2E job uses (`node -p`) and whose shebang `bunx tsc`, Vitest and Playwright run under. The Docker builder used the floating `oven/bun:1-alpine` image. Local, CI and Docker could therefore run different Node.js and Bun versions.

**Decision**: A root `mise.toml` pins `node = "26.13.1"` (the latest v26 LTS) and `bun = "1.4.4"` (kept in sync with `packageManager`). Exact versions are used rather than `"26"`, because mise-action's cache is keyed on the config file and would keep an older 26.x while Docker resolved the newest one. The same file feeds: Commits: `e12d0f2`.
- local development (`mise install`, documented in `README.md` and `AGENTS.md`);
- CI, through `jdx/mise-action` in `.github/actions/setup` (ADR-009 update);
- the Docker builder stage, now `jdxcode/mise:2026.11.3-debian` with `MISE_TRUSTED_CONFIG_PATHS=/app` and `mise install` before the dependency install. It is Debian rather than Alpine because Node.js has no official musl binaries. The nginx runtime stage is unchanged.

The mise binary is pinned to 2026.11.3 in both CI and Docker. The action and image versions were chosen to be at least two weeks old. Biome stays on `setup-biome` in `lint.yml`, so its version is not set in a third place.

**Consequences**: One file sets the toolchain everywhere. The Bun version now lives in two places (`mise.toml`, `packageManager`), which must be bumped together. Bumping Node.js, mise or the image is a deliberate edit, like the SHA-pinned Actions. `engines.node` (ADR-015) still sets the lowest supported runtime for `npx` users (`^20.19.0 || >=22.12.0`), separately from the Node.js 26 used for development.

**Update-001 (2026-11-28, `a861ea9`)**: Bun was bumped from 1.4.4 to 1.4.5 at the user's request for the latest release. `mise.toml` and `packageManager` were changed together in the same commit, as the Consequences above require. `bun.lock` did not change, and `bun run build` passed. According to the GitHub releases of `oven-sh/bun`, 1.4.5 was published on 2026-11-19, nine days before the bump. The two-week minimum age above was stated for the Actions and images, not for Bun, so this bump does not break it, but Bun versions have no minimum age of their own. The bump was committed directly on `main`, not through a pull request.

**Update-002 (2027-01-02, `656d43f`)**: Bun was bumped from 1.4.5 to 1.5.0 at the user's request to bring CI and Docker to the latest release. `mise.toml` and `packageManager` both name 1.5.0. `mise.toml` briefly held `bun = "latest"` in the working tree; it was pinned to the exact version again, because a cached CI toolchain or Docker layer could keep an older Bun, and mise still resolved `latest` to an installed 1.4.5 locally. According to the GitHub releases of `oven-sh/bun`, 1.5.0 was published on 2026-12-18, 15 days before the bump. With Bun 1.5.0, `bun install --frozen-lockfile` left `bun.lock` unchanged, and the unit tests, lint and `bun run build` passed locally; CI and the Docker build had not been run with it at the time of writing.

**Update-003 (2027-01-02, `656d43f`, `a8bff34`)**: At the user's request, the minimum age of Actions, Docker images and Node.js is now seven days after release, instead of the two weeks stated in the Decision for Actions and images. It is the same period as `min-release-age=7` in `.npmrc` (ADR-008). On that basis `jdx/mise-action` v5.7.0 (published 2026-12-23) was chosen over v5.7.1, v5.8.0 and v5.9.0, which were all less than seven days old. Dependabot waits the same seven days before proposing a version update (ADR-009 Update-014); for a version bumped by hand, the period has to be checked by hand. The floating `nginx:stable-alpine` tag is outside it, because each build pulls whatever the tag points to. No period was decided for Bun.

**Update-004 (2027-01-02, `656d43f`)**: Node.js was bumped from 26.13.1 to 26.15.1 in `mise.toml`, which CI and the Docker builder both read. The user entered the latest version available that day by hand; it was then checked against the seven-day minimum age of Update-003 and kept, as it was 16 days old and no newer release existed apart from v27 alphas. According to the Node.js release index, 26.15.1 was published on 2026-12-17 and is the latest v26 LTS; the skipped 26.15.0 (2026-12-07) is marked as a security release. `engines.node` is unchanged. CI and the Docker build had not been run with it at the time of writing.

**Update-005 (2027-01-02, `656d43f`)**: The mise binary was bumped from 2026.11.3 to 2026.12.18 at the user's request, in both places that pin it: the `version` input in `.github/actions/setup/action.yml` and the `jdxcode/mise:2026.12.18-debian` builder image in `docker/Dockerfile`. It was the newest release at least seven days old (Update-003), published on 2026-12-25. mise 2026.12.17 became stricter about trusting project configs; no effect is expected, because the Dockerfile sets `MISE_TRUSTED_CONFIG_PATHS=/app` and mise still trusts configs by itself on GitHub Actions. The release notes were only searched for relevant changes, and only from 2026.12.4 on. CI and the Docker build had not been run with it at the time of writing.

---

## ADR-026: Executable Quint specs — chat sessions and settings persistence

**Date**: 2026-11-23 (initial commit `574db68` onward)
**Status**: Accepted

**Context**: The app has no backend, but its state still changes concurrently: async completions (reply streaming, model-list fetches, IndexedDB requests) interleave with user events such as switching or deleting sessions, opening Settings (which unmounts `<Chat>`), and editing the API key switches. Unit and E2E tests cover single, ordered flows, so races between these completions were not checked anywhere.

**Decision**: Two [Quint](https://quint-lang.org/) models live in `specs/quint/`, each with a `*_test.qnt` of deterministic `run` scenarios and documented in `specs/quint/README.md` (source correspondence, assumptions, results, known findings):
- `chat.qnt` — `Chat.tsx` send/stream/switch/load/delete, `<Chat>` remount via Settings, and `chat-history` saves;
- `settings.qnt` — the Settings form (provider, endpoint commit, API key, `sendApiKey`, `saveApiKeys`), the model-list fetch effect, and `configStorage` load/save.

They are plain Quint, not Choreo: one tab and one JS thread with shared state, where each `await` boundary is an action. IndexedDB completion order is an explicit `const` assumption (FIFO), because `runInStore` opens a connection per request and the code does not enforce the order. `@informalsystems/quint` is a devDependency (`^0.33.1`, locked in `bun.lock`) rather than a pinned `bunx` call like knip/jscpd (ADR-024), and `package.json` runs it through `quint:typecheck`, `quint:test` and `quint:run`. `quint:run` samples with `quint run` and checks only the invariants expected to hold, plus every witness. Exhaustive model checking (`quint verify`) is not part of the workflow. CI runs the three scripts (ADR-009 update). `AGENTS.md` makes the specs the ground truth: when the grounded code changes, update the spec and re-run it before changing the code, and never edit a spec to match broken code.

**Consequences**: Known violations are recorded rather than hidden: they are kept out of `holds` and reproduced step by step by the test scenarios. Their severities in `specs/quint/README.md` are estimates and have not been reproduced in a browser. For chat these are F1–F5: a session deleted during generation is resurrected, Settings round trips and load races overwrite history. For settings they are S1–S7: a late model list writes stale settings back, including the API-key switches. The key-routing invariant `keyStaysWithItsEndpoint` holds, and a mutation instance shows it can fail. Mutation instances do the same for `noCrossTalk`. When a finding is fixed, its scenario's expectation must be flipped and its invariant added to `holds`. Results come from sampling, so a clean run is evidence, not proof. Quint downloads its Rust evaluator on first use, which adds a network fetch outside `bun.lock`.

**Update-001 (2026-11-23, `56fcceb`)**: The first finding was fixed spec-first. S1 is a late model list writing the effect's stale `config` back. In `Settings.tsx` the model-list effect now has a cleanup that marks its run cancelled on every config change and on unmount. A cancelled run returns before its follow-up request (the LM Studio native call) and before any state update. The alternative of keeping the run and merging only `model` through a functional `setConfig` was not taken, because it would still send the follow-up request with a key the user had turned off. The fix also resolves S2, S3 and S5. `settings.qnt` gained a `CANCEL_STALE` const: `true` models the current code; `false` (instance `settings_no_cancel`, test module `settings_no_cancel_test`) keeps the pre-fix behaviour as a counter-check. `fetchOnlyChangesModel`, `keySentOnlyAsUserAllows` and `optOutHonoured` joined `holds`. The fix exposed S8, previously hidden behind S5: leaving Settings before the initial load resolves saves the defaults over the stored config. S8 stays open with S4, so `persistedMatchesMemory` and `loadKeepsUserEdits` remain outside `holds`. A Playwright test in `api-key.spec.ts` reproduces S1 in a browser (a held OpenAI model list released after switching to LM Studio) and fails without the fix. It is the first finding confirmed outside the model. The test waits a fixed 300 ms for a stale handler, which could become timing-sensitive.

**Update-002 (2026-11-23, `2f03cbe`, `59480e8`, `49e213e`, `fcf64c5`, `edb0e4e`, `f42d711`, `73c28fa`, `12252b5`, `9bfbd0b`)**: Every open finding was first reproduced in a browser as an expected-to-fail Playwright test (`known-bugs.spec.ts`, `test.fail`), so none of them stayed a model-only claim (`2f03cbe`). Two helpers in `tests/e2e/support/app.ts` open the race windows: an IndexedDB completion gate (`installIdbGate`, which holds a transaction's `complete` handler) and per-request holds on the mocked replies. The browser runs confirmed S6 and S7 as bugs, and they got their own invariants (`noKeysStoredAfterOptOut`, `noPartialKeySent`). The findings were then fixed one commit each, most severe first:
- F2/F5: `<Chat>` stays mounted (hidden) while Settings is shown.
- F1: a session's id is recorded before it is deleted, and saves skip it.
- S6: unchecking "save API keys" removes the stored keys at once (`forgetStoredApiKeys`).
- S8: the nav buttons that save the config stay disabled until the startup load has finished (`configLoaded`).
- S4: Settings is rendered only after that load.
- S7: the API key commits on blur/Enter, like the endpoint.
- F3: a load that returns an older snapshot shows the messages this view last saved (`latestMessagesRef`).
- F4: the delete checks after completion whether the deleted session is still shown.

Each fix follows the same pattern:
- a `const` models the fixed behaviour, and an instance with the old value stays as a counter-check that must still violate;
- the finding's invariant joins `holds`;
- the browser test becomes a regression test in `chat-flow`, `api-key` or `security-settings`, and was confirmed to fail without the fix.

`known-bugs.spec.ts` was removed once every finding was fixed (`9bfbd0b`). At this point the F1 and F3 fixes still relied on FIFO IndexedDB completion; ADR-027 removes that assumption.

**Update-003 (2026-12-12, `e1bb220`)**: Dependabot bumped `@informalsystems/quint` from `^0.33.1` to `^0.35.0`. The new version depends on `tar ^7.5.13`, which `1f61e88` then overrides to `^8.0.2` (ADR-029 Update-001). The commits do not show that `quint:test` or `quint:run` were run against the overridden `tar` (Unverified).

---

## ADR-027: Serialize IndexedDB requests per database — give up after a timeout

**Date**: 2026-11-23 (initial commit `8a96740` onward)
**Status**: Accepted

**Context**: `runInStore` opens a new connection for each request, so the browser does not guarantee that requests complete in the order they were issued. The Quint models had assumed FIFO completion (`FIFO_DB`, ADR-026), and the F1 and F3 fixes relied on it: an older save landing after a newer save or delete could bring back a deleted session or drop messages. `bun run quint:run:unordered` (`specs/quint/check-unordered.mjs`, `8a96740`) checks each invariant of `chat_unordered` and `settings_unordered` (completions in any order) separately and prints a replay seed for each violation. Serializing the requests also introduced a new risk: one request that never finishes, such as an open blocked by another tab, would stall every later request to that database.

**Decision**:
- **Order** (`e86d7f4`): `runInStore` queues the requests per database, keyed by its `open` function in a `WeakMap`. Each request starts after the previous one has settled, and a failed request does not stop the queue. The fix was made in the code, not by assuming more about the browser. The models describe the queue with `SERIALIZED_DB`. With it, every invariant holds even with unordered completions. `chat_unserialized` and `settings_unserialized` keep the old behaviour as counter-checks. CI's `quint` job also runs `quint:run:unordered`.
- **Timeout** (`76e8456`): one timer covers both the open and the transaction. On timeout:
  - the transaction is aborted, so the write never takes effect;
  - the promise rejects with a `TimeoutError` DOMException, which `storageError.ts` maps to the new `storageErrorTimeout` hint;
  - the queue moves on;
  - a connection that opens later is closed unused;
  - if the transaction had already finished, its own result stands.

  The models were updated before the code: `TIMEOUTS` adds a `dbTimeout` action and a ghost `storageFailed`. While a timeout has not been followed by a successful save, the settings invariants `optOutHonoured`, `noKeysStoredAfterOptOut` and `persistedMatchesMemory` are not required. Modelling timeouts showed that a second delete of a session that is still being deleted could fail and un-record the session after the first delete had succeeded, so `deleteSession` now ignores it. The initial value was 10 s.

**Consequences**:
- Requests to one database no longer overlap, so a slow request delays the ones queued behind it, at most until its timeout.
- A blocked database now shows an error toast instead of hanging. A write that timed out is lost; for the config, the next save writes it again.
- The timeout value is a judgement call, not a measurement.
- Quint results are still sampled runs, not `quint verify`.

**Update-001 (2026-11-23, `c81b359`, `addafdf`, `616eb47`)**: The timeout was shortened to 5 s at the user's request (`c81b359`).

Two timeout-related findings were then handled the same way as the ADR-026 findings:
- **S9** (`addafdf`): a startup config load that timed out set `configLoaded` while the defaults were still in memory. The next To Chat, language or theme click then saved those defaults over the stored endpoint, model and API keys. The app now stays locked and shows a prompt with a Reload button. Other load errors still unlock the app with the defaults. This adds the invariant `storedKeptUntilLoaded`, the knob `RELOAD_ON_LOAD_TIMEOUT`, a `reload` action and the counter-check instance `settings_load_timeout_unlocks`.
- **F6** (`616eb47`): the duplicate-delete guard from `76e8456` got its finding id, the knob `GUARD_DUP_DELETE` and the counter-check instance `chat_dup_delete`.

Both have E2E regression tests that fail without their fix. They use helpers in `installIdbGate`:
- `hangIdbOpens` makes later opens of a database hang;
- `reloadWithIdbOpenHung` makes the opens hang for one page load.

Each of these tests waits out the real 5 s timeout, which makes it slower (about 10 s).

---

## ADR-028: Docker files under `docker/` — build context stays at the repository root

**Date**: 2026-11-28 (initial commit `6be32eb` onward)
**Status**: Accepted

**Context**: `Dockerfile`, `nginx.conf` and `.dockerignore` sat at the repository root, next to the app's own config files. The image build needs the whole repository as its context (`mise.toml`, `bun.lock`, `package.json` and the sources), so moving the files must not change what the build can see.

**Decision**: `Dockerfile` and `nginx.conf` moved to `docker/`, and `docker-compose.yml` stayed at the root (`6be32eb`). The build context is still the root, and the Dockerfile is selected explicitly: `dockerfile: docker/Dockerfile` in `docker-compose.yml`, `docker build -f docker/Dockerfile .` in `build.yml` and the README (`a0a792d`). Because a root `.dockerignore` would no longer sit next to the Dockerfile, it was renamed to `docker/Dockerfile.dockerignore`, the per-Dockerfile ignore file that the builder picks up for `docker/Dockerfile`. Its Docker section now ignores `docker/Dockerfile*` instead of the root `Dockerfile*`. Path references were updated in `bin/start.js`, `AGENTS.md` and the `.claude/` rules. `production.spec.ts` reads its expected headers from `docker/nginx.conf`, and `.github/scripts/detect-changes.sh` runs the production E2E project on any change under `docker/` instead of only `nginx.conf` (`94621df`).

**Consequences**: The root holds fewer files, and the container files are grouped together. A change to the Dockerfile itself now also triggers the production E2E project. Every build command must pass `-f docker/Dockerfile`, because a plain `docker build .` finds no Dockerfile. The ignore rules apply only with a builder that supports per-Dockerfile ignore files (BuildKit). Whether `podman compose`, which the README also documents, honours `Dockerfile.dockerignore` is not verified in these commits (Unverified).

---

## ADR-029: `overrides` in `package.json` — force versions of transitive dependencies

**Date**: 2026-10-11 (initial commit `9bff0bc` onward)
**Status**: Accepted

**Context**: Some transitive dependencies are pinned by their parent packages to versions the project does not want, and the parents have not released a fix. Under pnpm the project used `pnpm-workspace.yaml` overrides for the same purpose (ADR-007). After the move to bun (ADR-012), no override mechanism was in use.

**Decision**: `package.json` gained a top-level `overrides` field, which bun applies and records in `bun.lock` (`9bff0bc`). Its first entry is `postcss-selector-parser: ^7.1.6`. `@tailwindcss/typography@0.5.20` declares an exact `6.0.10`, so the override forces a new major version on it. The commit message does not give the reason; it may be an audit finding (Unverified).

**Consequences**: The overridden packages run outside the ranges their parents declare, and the commits do not show that these combinations were tested (Unverified). Every override has to be reviewed again when its parent is bumped, and dropped once the parent accepts a fixed version. Dependabot does not remove overrides by itself.

**Update-001 (2026-12-17, `1f61e88`)**: `tar` was overridden to `^8.0.2` to fix audit vulnerabilities. Its only dependent is `@informalsystems/quint@0.35.0` (ADR-026 Update-003), which asks for `tar ^7.5.13`, so this is also a major-version override. `bun.lock` now resolves `tar@8.1.9`, which dropped `minipass`, `minizlib`, `chownr` and `@isaacs/fs-minipass` from the lockfile; `cross-spawn` moved from 7.0.6 to 7.1.1 in the same commit.

---

## ADR-030: Zod validation at the app's boundaries

**Date**: 2027-01-02 (initial commit `31e66fd` onward)
**Status**: Accepted

**Context**: Data read from IndexedDB and replies from LLM servers were only type-asserted (`as`), so a malformed value surfaced later as an unrelated error or reached the screen. The endpoint input was not checked at all, and `bin/start.js` validated `PORT`/`HOST` by hand. The user asked for Zod to be used for validation, including where there was none.

**Decision**: Data is validated with `zod` (`^4.6.7`, a runtime dependency) where it enters the app; writes are not validated. The `ApiConfig`, `StoredConfig`, `Message` and `ChatSession` types are inferred from their schemas.

- **Zod setup**: `src/` imports `z` only from `src/lib/zod.ts`, which sets `jitless: true`. Zod otherwise probes `new Function`, which the CSP (ADR-022) blocks and reports. `bin/start.js` runs in Node.js and imports `zod` directly.
- **Stored config**: an invalid field falls back on its own, and the record is never rejected as a whole, because the next save would replace it. `provider` and `endpoint` are reset together, so a key is never sent to an endpoint it was not configured with. Invalid key switches fall back to off.
- **Stored chats**: a session without a usable id or messages is left out of the list but not deleted.
- **Server responses**: a malformed reply shows an error naming the invalid field. Invalid token counts are ignored, and model-list entries without an id are skipped.
- **Endpoint**: it must be an `http(s)` URL or a `/path` (for a reverse proxy). An invalid one is still committed, but Settings shows an error and nothing is requested. Refusing the commit would leave the previous endpoint in use without the user noticing. GPT4ALL is exempt, as it uses the dev proxy.

**Consequences**: The JavaScript bundle grew from 457 kB to 549 kB (gzip: about 145 kB to 169 kB), which passes Vite's 500 kB warning limit. Fields missing from a schema are stripped on load, so a new stored field must be added to its schema too.

---

## ADR-031: Format dates with date-fns — in the app's language

**Date**: 2027-01-02 (initial commit `72a2c7b` onward)
**Status**: Accepted

**Context**: The chat history list and the replies showed dates with `toLocaleDateString()` / `toLocaleString()`, which follow the browser's language, not the one selected in the app. The user asked for `date-fns` to be used for date handling.

**Decision**: `src/lib/dateFormat.ts` formats dates with `date-fns` (`^4.4.0`, a runtime dependency): `formatDate` for the history list and `formatDateTime` for replies. Both take the app's language and use the Japanese locale for `ja`, and US English otherwise. English dates spell out the month (`Jan 2, 2027`), because the order of a numeric day and month differs between countries. A timestamp outside the valid date range gives an empty string, since `format()` would throw and break rendering. `Date.now()` (stored timestamps, session ids) and `performance.now()` (generation speed) stay, as `date-fns` offers no advantage there; the stored format is still epoch milliseconds.

**Consequences**: Dates switch together with the JA/EN button. English no longer follows regional browser formats such as `en-GB`. A new UI language needs its `date-fns` locale added to `dateFormat.ts`. The JavaScript bundle grew from 549 kB to 574 kB (gzip: about 169 kB to 178 kB).

---

## ADR-032: Encrypt stored API keys with Web Crypto

**Date**: 2027-01-02 (initial commit `6ac45b1` onward)
**Status**: Accepted

**Context**: API keys were plain text in IndexedDB (ADR-020), readable in the developer tools and in any copy of the stored data. The user asked for them to be encrypted if there was a way to do it. There is no backend (ADR-001) to hold an encryption key, so it has to stay in the browser too.

**Decision**: `src/lib/keyCrypto.ts` encrypts the keys with AES-GCM (256 bits) and `configStorage.ts` stores the result as `encryptedApiKeys`.

- **Encryption key**: each save creates a new non-extractable `CryptoKey` and stores it in the same record as the data. A save therefore stays one transaction, and key and data cannot get out of step between tabs or when site data is cleared.
- **Order**: Web Crypto is asynchronous and cannot run inside an IndexedDB transaction, so whole saves and loads go through their own queue (`runInOrder` in `idb.ts`, on top of ADR-027). Otherwise a slow save could bring back keys removed by `forgetStoredApiKeys` after it.
- **Migration**: keys stored as plain text are encrypted after the next load, unless the record has changed since it was read.
- **No Web Crypto**: browsers offer it only over https or from localhost. Elsewhere (e.g. the app opened over http from another device) keys are still saved as plain text, and Settings says so. Not saving them would have silently removed keys already in use there.
- **Damaged data**: keys that cannot be decrypted are left out, and the rest of the config still loads.

**Alternative not chosen**: deriving the encryption key from a passphrase would also protect a copied browser profile, but the user would have to enter it on every start.

**Consequences**: Keys no longer appear as plain text in the stored record. This does not protect them from someone who can use or copy the browser profile, nor from code running on the app's origin, because the encryption key is stored next to the data; the keys must still not be described as "securely" stored. An older version of the app cannot read `encryptedApiKeys`, so after a downgrade the keys have to be entered again. Checked in Chromium only.

---

## Summary table

| ADR | Decision | Status |
|-----|----------|--------|
| 001 | No backend; IndexedDB + direct fetch | Accepted |
| 002 | Boolean nav, no router | Accepted |
| 003 | Direct per-provider fetch, no abstraction layer (moved to `chatApi.ts`, ADR-021) | Accepted |
| 004 | PWA → sirv-cli for npx/pnpm-dlx distribution (now `sirv` library, ADR-022) | Accepted |
| 005 | Biome replaces ESLint/Prettier | Accepted |
| 006 | Playwright for E2E/screenshots | Accepted |
| 007 | pnpm overrides for esbuild security patch | Superseded / volatile |
| 008 | `.npmrc` ignore-scripts + min release age | Accepted |
| 009 | Split CI into build/lint/audit workflows | Accepted |
| 010 | Docs moved to `.claude/` + `docs/analyzed/` | Superseded by 013 |
| 011 | `dist/` gitignored, built on demand; `bin/start.js` tracked | Accepted |
| 012 | Package manager: pnpm → bun | Accepted |
| 013 | Consolidate AI-agent docs into `AGENTS.md`; commands → skills; rules back in `.claude/rules/` | Accepted |
| 014 | Landing page hardening (OGP, DESIGN.md, editorconfig) | Accepted |
| 015 | `bin/start.js` on-demand build; `bunx` direct-run abandoned for `npx` | Accepted |
| 016 | Deduplicate Tailwind Typography plugin registration | Accepted |
| 017 | Vitest unit tests; non-UI logic in `src/lib/` | Accepted |
| 018 | Promise-based IndexedDB layer + error toasts | Accepted |
| 019 | Reasoning capability from LM Studio native API | Accepted |
| 020 | API keys per provider with send/save switches | Accepted |
| 021 | One file per component; `chatApi.ts` with streaming | Accepted |
| 022 | No outbound requests from replies; security headers | Accepted |
| 023 | Playwright functional tests against a mocked LLM | Accepted |
| 024 | Code-health checks with knip and jscpd | Accepted |
| 025 | Toolchain (Node.js 26 LTS, Bun) pinned with mise | Accepted |
| 026 | Executable Quint specs (chat sessions, settings persistence) | Accepted |
| 027 | IndexedDB requests serialized per database, with a timeout | Accepted |
| 028 | Docker files under `docker/`, build context at the root | Accepted |
| 029 | `package.json` `overrides` for transitive dependencies | Accepted |
| 030 | Zod validation of stored data, server responses and the endpoint | Accepted |
| 031 | Dates formatted with date-fns in the app's language | Accepted |
| 032 | Stored API keys encrypted with Web Crypto | Accepted |

9aa35d4b8605f3d867365cd40cabc482a9ac2056
