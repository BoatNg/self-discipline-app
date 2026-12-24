# AGENTS.md

**一念 (Slow Down)** — Chinese-language Vue 3 PWA for impulse management.

## 开发完成定义（强制规则，必须遵守）

**写完代码不算完成。** 任何代码改动都必须同时补齐测试并实际运行通过后才能交付：

1. **单元测试**：为新增或修改的逻辑补单元测试（数据层 `cloudData`、`useCloudStore` / `useUrgeStore`、路由守卫、组件校验等），放在 `src/__tests__/*.test.ts`；修复 bug 时必须补能复现该 bug 的用例。
2. **冒烟测试（两层都要做，不能互相替代）**：
   - 自动化冒烟：`src/__tests__/app.smoke.test.ts` 覆盖「未登录 → 登录 → 首页 → 建任务 → 干预 → 结果 → 设置 → 退出」完整主流程；`src/__tests__/items.smoke.test.ts` 覆盖 v2.0.0 事项管理（捕获浮层 → 收件箱列表 → 日程分组 → 项目多条下一步/完成追问 → 委派改期 → 以后再说 → 编辑与清空），用 `npm run test:smoke` 运行；改动涉及主流程或页面交互时必须同步更新。
   - 真实浏览器冒烟：仅靠 jsdom 不算数。启动 `npm run dev`，用真实浏览器打开页面实际操作关键路径（未登录重定向到登录页、页面正常渲染且无 console error、表单校验提示、主导航/顶栏显示符合预期），并截图或记录结果；涉及页面/路由/样式的改动交付前必须执行。
3. **交付前必须运行且全部通过**：`npm run type-check`、`npm run test:single`、`npm run test:smoke`、`npm run build`。
4. 不得以「先写功能、测试以后补」为理由跳过测试；测试未运行或未通过时，必须在回复中明确说明失败项，不得声称已完成。
5. 新增测试使用 `src/__tests__/fakeCloud.ts` 提供的内存版云服务替身（不连真实云端）；需要 DOM 的测试文件首行加 `// @vitest-environment jsdom`。

## Stack

- Vue 3 (`<script setup>` Composition API), Vite 5, TypeScript strict
- Pinia (no persistence plugin), Vue Router, Tailwind CSS
- **Cloud-only data**: all business data lives in WorkBuddy Cloud Service database tables (habit domain `tasks`, `urge_logs`, `check_in_records`, `user_preferences`; item domain `projects`, `items`). Every write calls the cloud API directly ("操作即落库"); no localStorage persistence, no local JSON backup. Login required (phone/email OTP)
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
npm run test:smoke   # vitest run src/__tests__/app.smoke.test.ts src/__tests__/items.smoke.test.ts（主流程 + 事项冒烟）
npm run test:coverage  # vitest run --coverage
```

**测试环境**：Vitest 默认环境是 node；需要 DOM 的测试文件（组件、路由、冒烟）首行加 `// @vitest-environment jsdom`。测试统一放在 `src/__tests__/`（被 `tsconfig.json` 的 exclude 排除在 `vue-tsc` 之外）。

## Architecture

### Entrypoints

- `src/main.ts` — app bootstrap (Pinia, Vue Router, `rememberShareCode()`, starts `useCloudStore().init()`)
- `src/router/index.ts` — all routes lazy-loaded via dynamic imports; **hash history** (`/?sharecode=xxx#/settings`); global `beforeEach` waits for cloud init, redirects unauthenticated users to `/login?redirect=…`, and ensures cloud data is loaded
- `src/App.vue` — header/nav shell (hidden on `login` and during `intervention`), listens for `app-error` / `app-toast` events (`notifyError()` / `notifyToast()`), hides the capture FAB when scrolling down
- `src/views/LoginView.vue` — phone (11-digit) / email OTP login, no password, auto-register on first verify
- `index.html` — lang `zh-CN`, Chinese PWA manifest "慢一点"

### Stores (Pinia, no persistence)

- `useUrgeStore` — in-memory mirror of habit-domain cloud tables + `loaded/loading/loadingError`; ALL mutations are `async` and write to the cloud first (`src/services/cloudData.ts`), then update memory state. `loadFromCloud()`, `reset()`, `clearAllData()` manage the lifecycle. `currentUrgeLogId` tracks the active intervention record
- `useItemStore` — v2.0.0 item-management domain (`projects`, `items`), all mutations async cloud-first; enforces invariants (non-empty outcome, actionable requires `scheduledAt`, waiting requires `followUpAt` + `waitingFor`, a project may have several open next actions, losing all of them sets `stalledSince`, regaining any / completing the project clears it). `completeItem(id)` returns `{ needsFollowUp, projectId }` — true only when the project has no open next action left; `uncompleteItem(id)` restores `actionable`/`waiting` (waiting when both `waitingFor` and `followUpAt` exist) and reopens a stalled/archived project if needed. `pendingFollowUpProjects` drives the unclosable follow-up modal; `inboxItems`, `somedayItems`, `inboxCount`, `somedayCount`, `getProjectOpenItems(projectId)`
- `useCloudStore` — **not persisted**: `user`, `isSignedIn`, `displayName`, `pendingOtp`; `init()`, `ensureDataLoaded()` (single-flight, loads **both** urge + item stores), `sendOtpCode(channel, target)`, `verifyOtpCode(channel, target, token)`, `signOut()` (resets both stores). Session is owned by the SDK

### Cloud (WorkBuddy Cloud Service, app `wbapp_VRBtkfoUO8CxI2wPfOrkdI`)

- `src/config/cloud.ts` — `publicConfig` values (endpoint / oauthRelayBaseUrl / publishableKey), safe to ship
- `src/utils/cloud.ts` — single `createWorkBuddyCloud<Database>()` client + `toFriendlyMessage()`
- `src/services/cloudData.ts` — row↔model mapping + CRUD for the 4 habit tables (`fetchUserCloudData` seeds `user_preferences` on first use) and the 2 item tables (`fetchItemCloudData`). `clearUserCloudData()` clears all 6 tables
- Dump (倾诉) shortcut options are a fixed built-in constant (`DUMP_OPTIONS` in `src/constants/dumpOptions.ts`): no user add/edit/delete/reset, no `dump_options` table, no manager UI. Only recent dump inputs are stored in `user_preferences.recent_dump_inputs`
- DB tables (all RLS on, `owner_id TEXT NOT NULL DEFAULT auth.uid()`, policy `owner_id = auth.uid()`): `tasks`, `urge_logs`, `check_in_records`, `user_preferences` (PK `owner_id`, `recent_dump_inputs JSONB`; `dump_options_initialized` column dropped), `projects` (PK `(owner_id, id)`; title/outcome/stalled_since/created_at/completed_at/archived/ended_reason/updated_at — `archived` = 已结束，`completed_at` = 结束时间，`ended_reason` 只写 `'dropped'`（放弃），完成为 null，这样老表没有这一列时「完成」照常可用 — `next_action_id` dropped, next actions are derived from `items.project_id + status`), `items` (PK `(owner_id, id)`; content/status/project_id/scheduled_at/is_hard_time/waiting_for/follow_up_at/created_at/completed_at/updated_at)
- Legacy `app_backups` and `dump_options` tables were dropped from the cloud DB (no code references them)
- `src/utils/notify.ts` — `notifyError(err, fallback)` broadcasts `app-error`; `notifyToast({ message, tone, action? })` broadcasts `app-toast` (optional inline action such as 「撤销」), rendered by `App.vue` toast stack (~6s auto dismiss)

### Core Types (`src/types/index.ts`)

- `InterventionType`: `'TIMER' | 'BREATHE' | 'DUMP' | 'EMOTION'`
- `TaskType`: `'DONT_WANT' | 'DO_WANT'`
- `Outcome`: `'resisted' | 'relapsed' | null`
- `Task`, `UrgeLog`, `CheckInRecord`, `TaskDayStatus`, `DumpOption`, etc. (the `Nian`/「念」feature was fully removed)
- `ItemStatus`: `'inbox' | 'actionable' | 'waiting' | 'someday' | 'done' | 'dropped'`; `Project`, `Item` (item domain is fully separated from habits — no check-in, no streaks)

### Item Management Domain (v2.0.0, 「事项」)

- **Navigation**: bottom tabs `首页 / 事项 / 记录 / 设置`; 「事项」tab shows an inbox count badge. `/items` hosts a same-page segmented toggle **日程（默认）| 项目 | 以后再说** (`?view=schedule|projects|someday` deep-link syncs; clicking a tab does not change the route, and `/items/someday` redirects to `/items?view=someday`).
- **Inbox & project pages**: `/items/inbox` (`InboxView.vue`, flat list — not a wizard; inline actions: 定时间 / 委派 / 变成项目 / 以后再说 / 删除, left tick completes immediately), `/items/project/create?itemId=&from=inbox|someday` (`ProjectCreateView.vue`), `/items/project/:id` (`ProjectDetailView.vue`). 以后再说 lives in `components/items/SomedayBoard.vue` as the third tab (定个时间 / 变成项目 / 删除).
- **Schedule view** (`components/items/ScheduleBoard.vue` + `utils/scheduleGroups.ts` `buildSchedule`): all actionable/waiting items in one screen — 今天（硬性时间置顶，其后按时间升序）→ 逾期（暖棕红「逾期 N 天」，越早越靠前）→「接下来 7 天」分割线 → 未来按天分组 →「更远」按天继续（不折叠）；条目显示项目名 / 跟进人 / 硬性时间；委派到点行内给「已完成 / 改期」。`getDueReminders` drives the in-app due banner (checked on `useNow` interval + visibility/focus).
- **Project index** (`ProjectsBoard.vue` + `utils/projectIndex.ts` `buildProjectIndex`): 停滞置顶（`stalledSince` 越早越靠前，红点「已停滞 N 天」）→ 推进中（按当前 `#next` 时间升序）→ 已归档折叠；停滞超 7 天顶部汇总 `getStalledOverDays`；项目详情展示完成的样子 / 未完成下一步列表（可多条，「添加下一步」）/ 已完成动作历史。
- **Follow-up modal** (`components/items/FollowUpModal.vue`): completing the **last** open next action (`actionable` / `waiting`) of a project immediately shows an unclosable modal (no close button / no overlay close / Esc doesn't close) with three exits — 保存下一个动作 / 项目已完成 / 暂时想不出 → 标记停滞; completing a non-last next action just completes with a toast. `pendingFollowUpProjects` also re-opens it after reload so it cannot be silently skipped.
- **Completion feedback & undo**: completing from schedule / inbox / project detail calls `completeItem()`; if it returns `needsFollowUp` the modal takes over, otherwise `notifyToast({ message: '已完成「xxx」', action: 撤销 })` is shown and undo calls `uncompleteItem(id)` (inbox → back to `inbox`, schedule → original time, project → next action again). Disabled tasks are excluded from `buildMonthRecords`; history view supports 「取消完成」 and two-step delete confirm for items.
- **Global capture** (`components/CaptureSheet.vue` + `utils/capture.ts`): FAB `快速捕捉` on list pages (hidden while scrolling down); bottom sheet has **no submit button** — Enter in `#capture-input` saves and stays open for continuous capture (`已加入收件箱 · N`), Esc / overlay / 关闭 closes. Chinese IME: Enter handled by `@keydown.enter.prevent`.
- **Bottom sheets**: `components/ui/BaseSheet.vue` + `composables/useBottomSheet.ts` — locks body scroll (ref-counted for nested sheets), swipe-down past 96px closes, `SheetGrabber.vue` is the drag handle; `DateTimePicker.vue` uses the same composable.
- **Date/time picker** (`components/ui/DateTimePicker.vue`): custom bottom-sheet calendar + hour/minute selects (no native `datetime-local` anywhere in the item domain). v-model is a timestamp number; props `id`, `ariaLabel`, `disabled`; `data-year`/`data-month` on the dialog and `data-date` on day cells support tests; quick presets 今天/明天/后天/下周一 and 09:00/12:00/14:00/18:00/21:00. `defaultScheduleTimestamp()` in `scheduleGroups.ts` (one hour later, rounded to the hour).
- **Inputs**: shared `.field-input` (rounded-2xl, subtle shadow, hover border, focus ring-4 primary) and `.field-label` in `src/assets/main.css`; used across item forms, sheets and capture input.

### Intervention Flow (3 steps)

1. **HomeView** → button awaits `store.startIntervention('TIMER')` → navigate to `/intervention?taskId=&urgeId=`
2. **InterventionView** → pick TIMER/BREATHE/DUMP/EMOTION → `assignIntervention()` persists type → step component completes → `/result`
3. **ResultView** → select resisted/relapsed + optional task → awaits `store.completeIntervention()` → back to `/`

### Route Guard

- `/login` has `meta.public: true`; signed-in users are bounced to `/`
- Any other route requires a signed-in session, otherwise redirected to `/login?redirect=<fullPath>`
- `/result` has `meta.requiresIntervention: true` — router `beforeEach` blocks direct access unless `store.isInIntervention` is true

### Styling

- Custom Tailwind colors (no default green/slate): `primary-*` (green scale) and `calm-*` (slate scale)
- Component classes: `.btn-primary`, `.btn-secondary`, `.card`, `.intervention-skip-btn`, `.field-input`, `.field-label`
- iOS safe-area utilities: `.safe-top`, `.safe-bottom`, `.navigation-safe`, `.pb-with-nav`, `.pb-with-button`

## Gotchas

- **TypeScript**: `tsconfig.json` excludes `src/**/__tests__/*` from type checking. `noUnusedLocals` and `noUnusedParameters` are errors.
- **Vitest**: No separate config — it reads `vite.config.ts` automatically. Tests live in `src/__tests__/` (item domain: `itemStore.test.ts`, `scheduleGroups.test.ts`, `projectIndex.test.ts`, `dateTimePicker.test.ts`, `bottomSheet.test.ts`, `items.smoke.test.ts`; habit domain: `urgeStore.test.ts`, `cloudData.test.ts`, `cloudStore.test.ts`, `router.test.ts`, `loginView.test.ts`, `app.smoke.test.ts`) plus `src/utils/*.test.ts`. New tests should mock `@/utils/cloud` with `fakeCloud.ts` (`createFakeDb` includes projects/items tables). `data-app-header` marks App's own header (LoginView has its own `<header class="login-hero">`). **在本机跑 vitest 要用 PowerShell 工具**：Bash 工具的沙箱会让 vitest 收集不到用例（报 `No test suite found` / `Cannot read properties of undefined (reading 'test'|'on')`），这是环境问题不是测试代码问题。
- **ESLint**: `@typescript-eslint/no-unused-vars` and `vue/no-unused-vars` are errors. Note: `npm run lint` currently fails with pre-existing parser errors on `.vue`/`.ts` files (bad parser config) — prettier formatting still works.
- **No .env needed**: the app reads no env vars. Cloud config lives in `src/config/cloud.ts` and must only ever hold `publicConfig` values (never a secret).
- **Cloud requires the published domain**: the data plane enforces an exact Origin match, so `localhost` / preview cannot exercise login or DB writes — verify on `https://yinian-impulse-pwa.app.workbuddy.host`. Republishing must reuse `appId` `wbapp_VRBtkfoUO8CxI2wPfOrkdI`, otherwise the reserved domain changes and cloud login breaks.
- **OTP login (no OAuth)**: `sendOtp({ phone } | { email })` returns `{ verificationId, isExistingUser }`; `verifyOtp` must be called with the matching target + stored `verificationId` / `isExistingUser`. Phone must be 11 digits (`/^1\d{10}$/`), passed as-is. `useCloudStore.pendingOtp` remembers the last sent code; switching the phone/email or channel requires resending. Phone and Email providers must be enabled in the cloud console for sending to work.
- **SDK session user only has `id`**: after OTP login the session `user` carries no email/phone/name, so `displayName` falls back to a display-only cache `localStorage['yinian:login-target']` (`{ userId, channel, target }`, written on verify success, cleared on signOut, only used when `userId` matches). This is the only localStorage write besides sharecode; no business data is stored locally. Legacy keys `self-discipline-app-store` / `self-discipline-app-auth` are removed on startup by `src/utils/legacyCleanup.ts`.
- **Localhost CAN exercise real auth/DB writes**: OTP send/verify and cloud table writes were verified working from `http://localhost:13348` in a real browser (the Origin check did not block localhost). Full real-browser smoke can be run locally with a test mailbox (Agent Mail `rsif9304@agent.qq.com` can read OTP codes via the `agent-mail` MCP tools). Still re-verify once on the published domain after republishing.
- **Cloud DB writes never send `owner_id`** — `DEFAULT auth.uid()` + RLS own it. An empty array returned by `.update(...).eq(...).select('id')` means RLS filtered it, not success; `cloudData.ts` throws 「不存在或无权修改」.
- **All store mutations are async**: `addTask`, `toggleTask`, `deleteTask`, `checkIn`, `startIntervention`, `assignIntervention`, `associateTask`, `completeIntervention`, `cancelIntervention`, `deleteUrgeLog`, dump-option CRUD, etc. Callers must `await` and surface failures via `notifyError()` (which broadcasts `app-error`). Unawaited calls will not persist.
- **Routing must stay hash-based**: the static host has no SPA fallback — a full page load at `/settings` returns 404. Hash routes keep every page at `/`.
- **sharecode is mandatory**: the host gates the app behind `?sharecode=…` (it also sets a `__wb_rsc` cookie as fallback). If the URL loses it and the cookie is unavailable (iOS home-screen apps / some in-app browsers), users see the host's 「链接不完整」403 page. `src/utils/shareCode.ts` remembers the code and writes it back; keep it in any OAuth `redirectTo`.
- **PWA**: Dev server runs **HTTPS** (required by SW), uses `@vitejs/plugin-basic-ssl` with a generated self-signed cert. Published host gates `/manifest.webmanifest` with the sharecode cookie; `VitePWA({ useCredentials: true })` injects `<link rel="manifest" ... crossorigin="use-credentials">` (otherwise manifest fetch is 403 and logs console errors). Do not hand-write the manifest `<link>` in `index.html` — the plugin injects it.

## Key Files

| Path                                 | Purpose                                                            |
| ------------------------------------ | ------------------------------------------------------------------ |
| `src/stores/useUrgeStore.ts`         | Core habit state: tasks, logs, check-ins, intervention lifecycle (all async cloud writes) |
| `src/stores/useItemStore.ts`         | Item domain state: projects, items, invariants, inbox/someday/follow-up flows |
| `src/services/cloudData.ts`          | Cloud DB access layer: habit + item tables fetch / per-entity CRUD / clear all |
| `src/types/database.ts`              | Row + Insert types for the 6 cloud tables (`Database` generic)     |
| `src/utils/scheduleGroups.ts`        | Schedule grouping/sorting (today/overdue/day groups), reminders, timestamp helpers |
| `src/utils/projectIndex.ts`          | Project index (stalled first / active / archived) + stalled-over-7-days |
| `src/components/ui/DateTimePicker.vue` | Custom calendar + time picker (timestamp v-model)                |
| `src/components/CaptureSheet.vue`    | Global capture bottom sheet (Enter to save, no button)             |
| `src/views/items/`                   | ItemsView, InboxView, ProjectCreateView, ProjectDetailView |
| `src/components/items/`              | ScheduleBoard, ProjectsBoard, SomedayBoard, ScheduleEntryRow, FollowUpModal, RescheduleModal, ItemEditSheet |
| `src/composables/useBottomSheet.ts`  | Bottom-sheet body-scroll lock + swipe-down-to-close (with `ui/SheetGrabber.vue`) |
| `src/stores/useCloudStore.ts`        | Auth session state + OTP login + cloud data load orchestration     |
| `src/views/LoginView.vue`            | Phone / email OTP login page                                       |
| `src/utils/cloud.ts`                 | Cloud SDK client + `toFriendlyMessage()`                           |
| `src/utils/notify.ts`                | `notifyError()` / `notifyToast()` → global `app-error` / `app-toast` |
| `src/config/cloud.ts`                | Cloud `publicConfig` (endpoint / relay / publishableKey)           |
| `src/utils/streakCalculator.ts`      | Streak + task-day-status logic (day records live in `utils/dayRecords.ts`) |

## Existing Instructions

- `opencode.json` references `DEBUGGING.md` + this file
