# AGENTS.md

**一念 (Slow Down)** — Chinese-language Vue 3 PWA for impulse management.

## Stack

- Vue 3 (`<script setup>` Composition API), Vite 5, TypeScript strict
- Pinia + `pinia-plugin-persistedstate` (localStorage), Vue Router, Tailwind CSS
- **Local-first**, with optional WorkBuddy Cloud Service for auth + cloud backup. Data lives in localStorage; cloud is only used when the user signs in. Backup/restore via JSON file (`src/utils/localBackup.ts`) or cloud snapshots (`src/utils/cloudBackup.ts`)
- PWA via `vite-plugin-pwa` (auto-update SW, offline-capable)
- Testing: Vitest (no config file — reads from `vite.config.ts`)
- Lint: ESLint (`@vue/eslint-config-typescript` + `@vue/eslint-config-prettier`)
- Formatter: Prettier (no semicolons, single quotes, 100 width)

## Commands

```bash
npm run dev          # HTTPS dev server on port 13348 (strictPort, host 0.0.0.0)
npm run build        # vue-tsc type-check && vite build (type errors → build failure)
npm run preview      # vite preview
npm run lint         # eslint . --fix (ext: .vue,.js,.ts,.jsx,.tsx,...)
npm run format       # prettier --write src/
npm run type-check   # vue-tsc --noEmit (standalone, not needed before build)
npm run test         # vitest (no config, shares vite.config.ts)
npm run test:watch   # vitest --watch
npm run test:single  # NOTE: same as `test` (vitest run), not single-file runner
npm run test:coverage  # vitest run --coverage
```

## Architecture

### Entrypoints

- `src/main.ts` — app bootstrap (Pinia + persistence plugin, Vue Router, sharecode 补齐, login callback)
- `src/router/index.ts` — all routes lazy-loaded via dynamic imports; **hash history** (`/?sharecode=xxx#/settings`)
- `src/App.vue` — header/nav shell, hides during intervention flow
- `index.html` — lang `zh-CN`, Chinese PWA manifest "慢一点"

### Stores (Pinia, persisted)

- `useUrgeStore` — key `self-discipline-app-store`, paths: `tasks`, `urgeLogs`, `checkInRecords`, `nians`
- `useCloudStore` — **not persisted**: login session lives in the SDK, cloud backup meta is refetched on init. Holds `user`, `uploadCurrentData()`, `loadLatestFromCloud()`, `applyCloudBackup()`

### Cloud (WorkBuddy Cloud Service, app `wbapp_VRBtkfoUO8CxI2wPfOrkdI`)

- `src/config/cloud.ts` — `publicConfig` values (endpoint / oauthRelayBaseUrl / publishableKey), safe to ship
- `src/utils/cloud.ts` — single `createWorkBuddyCloud<Database>()` client + `toFriendlyMessage()`
- `src/utils/cloudBackup.ts` — `app_backups` table CRUD (insert snapshot / latest / summary / delete)
- `src/utils/authBoot.ts` — OAuth callback dispatcher, called from `main.ts` **before** mount
- DB table `app_backups` (RLS on, owner-only): each upload appends a snapshot row, restore reads the newest

### Core Types (`src/types/index.ts`)

- `InterventionType`: `'TIMER' | 'BREATHE' | 'DUMP'`
- `TaskType`: `'DONT_WANT' | 'DO_WANT'`
- `Outcome`: `'resisted' | 'relapsed' | null`
- `Task`, `UrgeLog`, `CheckInRecord`, `TaskDayStatus`, etc.

### Intervention Flow (3 steps)

1. **HomeView** → button triggers `store.startIntervention()` → navigate to `/intervention?taskId=&urgeId=`
2. **InterventionView** → pick TIMER/BREATHE/DUMP → step component emits done → `/result`
3. **ResultView** → select resisted/relapsed + optional task → `store.completeIntervention()` → back to `/`

### Route Guard

- `/result` has `meta.requiresIntervention: true` — router `beforeEach` blocks direct access unless `store.isInIntervention` is true

### Styling

- Custom Tailwind colors (no default green/slate): `primary-*` (green scale) and `calm-*` (slate scale)
- Component classes: `.btn-primary`, `.btn-secondary`, `.card`, `.intervention-skip-btn`
- iOS safe-area utilities: `.safe-top`, `.safe-bottom`, `.navigation-safe`, `.pb-with-nav`, `.pb-with-button`

## Gotchas

- **TypeScript**: `tsconfig.json` excludes `src/**/__tests__/*` from type checking. `noUnusedLocals` and `noUnusedParameters` are errors.
- **Vitest**: No separate config — it reads `vite.config.ts` automatically. `jsdom` is the test environment (devDependency). No test files exist yet.
- **ESLint**: `@typescript-eslint/no-unused-vars` and `vue/no-unused-vars` are errors. Note: `npm run lint` currently fails with pre-existing parser errors on `.vue`/`.ts` files (bad parser config) — prettier formatting still works.
- **No .env needed**: the app reads no env vars. Cloud config lives in `src/config/cloud.ts` and must only ever hold `publicConfig` values (never a secret).
- **Cloud requires the published domain**: the data plane enforces an exact Origin match, so `localhost` / preview cannot exercise login or DB writes — verify on `https://yinian-impulse-pwa.app.workbuddy.host`. Republishing must reuse `appId` `wbapp_VRBtkfoUO8CxI2wPfOrkdI`, otherwise the reserved domain changes and cloud login breaks.
- **OAuth callback order**: `main.ts` awaits `handleAuthRedirect()` before `app.mount()`; moving it after any route guard drops the one-time `code`.
- **Cloud DB writes never send `owner_id`** — `DEFAULT auth.uid()` + RLS own it. An empty array returned by an update/delete means RLS filtered it, not success.
- **Routing must stay hash-based**: the static host has no SPA fallback — a full page load at `/settings` returns 404. Hash routes keep every page at `/`.
- **sharecode is mandatory**: the host gates the app behind `?sharecode=…` (it also sets a `__wb_rsc` cookie as fallback). If the URL loses it and the cookie is unavailable (iOS home-screen apps / some in-app browsers), users see the host's 「链接不完整」403 page. `src/utils/shareCode.ts` remembers the code and writes it back; keep it in any OAuth `redirectTo`.
- **PWA**: Dev server runs **HTTPS** (required by SW), uses `@vitejs/plugin-basic-ssl` with a generated self-signed cert.
- **Pinia persistence**: Uses Options API `persist` block (not `persistedState` auto-ref), explicit key + paths required.
- **ESLint**: `@typescript-eslint/no-unused-vars` and `vue/no-unused-vars` are errors.

## Key Files

| Path                                 | Purpose                                                            |
| ------------------------------------ | ------------------------------------------------------------------ |
| `src/stores/useUrgeStore.ts`         | Core state: tasks, logs, check-ins, intervention lifecycle         |
| `src/utils/localBackup.ts`           | Local JSON backup: build / download / validate / read backup files |
| `src/utils/cloudBackup.ts`           | Cloud snapshot upload / latest / summary / delete (`app_backups`)  |
| `src/stores/useCloudStore.ts`        | Cloud login state + upload/restore orchestration                   |
| `src/components/CloudLoginModal.vue` | WorkBuddy account login UI (the only sign-in method)               |
| `src/config/cloud.ts`                | Cloud `publicConfig` (endpoint / relay / publishableKey)           |
| `src/utils/streakCalculator.ts`      | Calendar data, streak, task-day-status logic                       |

## Existing Instructions

- `opencode.json` references `DEBUGGING.md` + this file
