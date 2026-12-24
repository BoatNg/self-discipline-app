# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 开发完成定义（强制规则，必须遵守）

**写完代码不算完成。** 任何代码改动都必须同时补齐测试并实际运行通过后才能交付：

1. 为新增/修改的逻辑补单元测试（`src/__tests__/*.test.ts`）；修 bug 时补能复现问题的用例。
2. 冒烟测试分两层，都必须做，不能互相替代：
   - 自动化冒烟 `src/__tests__/app.smoke.test.ts` + `src/__tests__/items.smoke.test.ts`（`npm run test:smoke`）覆盖主流程（未登录 → 登录 → 首页 → 建任务 → 干预 → 结果 → 设置 → 退出）与事项管理（捕获浮层 → 收件箱列表 → 日程分组 → 项目多条下一步/追问 → 委派改期 → 以后再说）；
   - 真实浏览器冒烟：启动 `npm run dev` 后必须用真实浏览器操作页面（重定向、渲染、表单校验、无 console error），不能只跑 jsdom 就宣称冒烟通过。
3. 交付前必须运行并全部通过：`npm run type-check`、`npm run test:single`、`npm run test:smoke`、`npm run build`。
4. 不允许以「先写完代码、测试以后补」为由跳过；测试未运行或未通过时必须如实说明，不能声称完成。
5. 测试用 `src/__tests__/fakeCloud.ts` 的内存云服务替身；需要 DOM 的测试文件首行加 `// @vitest-environment jsdom`。

## Commands

```bash
npm run dev          # Start dev server (http://0.0.0.0:13348, strictPort)
npm run build        # Type-check (vue-tsc) then build (vite)
npm run type-check   # Type-check only (vue-tsc --noEmit)
npm run lint         # ESLint with auto-fix
npm run format       # Prettier (src/ only)
npm run test         # Vitest (run once)
npm run test:watch   # Vitest in watch mode
npm run test:single  # Vitest run (same as test, alias)
npm run test:smoke   # 冒烟测试（app.smoke.test.ts + items.smoke.test.ts）
```

No separate vitest config file — vitest reads from `vite.config.ts`; default environment is node, DOM tests opt in with `// @vitest-environment jsdom`. On this machine run vitest through PowerShell (the Bash sandbox breaks vitest collection with `No test suite found` / `reading 'test'` errors).

## Architecture

Vue 3 + TypeScript PWA for impulse/urge management ("一念"). Mobile-first, Chinese UI.

**Stack:** Vue 3 (`<script setup>` Composition API), Pinia (no persistence), Vue Router (hash history), Tailwind CSS, Vite, WorkBuddy Cloud Service (OTP auth + cloud database).

**Data model:** all business data lives in WorkBuddy Cloud Service tables — habit domain `tasks`, `urge_logs`, `check_in_records`, `user_preferences`; item domain (v2.0.0) `projects`, `items` (all RLS owner-only). Every mutation is an async cloud write ("操作即落库") through `src/services/cloudData.ts`; nothing is stored locally. Login is required (phone / email OTP verification code, no password). Dump shortcut options are a fixed built-in list (`DUMP_OPTIONS`), not user-editable; there is no `dump_options` table (legacy `app_backups` and `dump_options` tables were dropped).

**Key layers:**

- `src/services/cloudData.ts` — cloud DB access layer: row↔model mapping, per-entity CRUD for habit tables and `fetchItemCloudData` for projects/items, clear-all across 6 tables.
- `src/stores/useUrgeStore.ts` — in-memory mirror of habit-domain cloud data + all habit business logic (tasks, interventions, check-ins, streaks, calendar). All mutations async, write cloud first then memory; `loadFromCloud()`, `reset()`, `clearAllData()`.
- `src/stores/useItemStore.ts` — v2.0.0 item domain: projects/items, invariants (项目可有多个未完成下一步、失去全部下一步即停滞 `stalledSince`、actionable 必带时间、waiting 必填跟进人/时间), inbox/someday/follow-up flows; all mutations cloud-first.
- `src/stores/useCloudStore.ts` — auth session + OTP login (`sendOtpCode` / `verifyOtpCode`) + `ensureDataLoaded()` orchestration (loads both urge & item stores, resets both on auth change).
- 项目结束：`useItemStore.endProject(id, 'done' | 'dropped', leftover)` 随时可结束（含停滞、还有下一步的项目，剩余下一步删掉或移到以后再说），`reopenProject` 重新打开回到停滞；`projects.ended_reason` 只写 `'dropped'`，完成为 null（云端没加这一列时只有「不做了」会失败，提示 `ENDED_REASON_MISSING`）。收件箱一次处理一条：当前条展开为卡片 + 图标操作栏，其余折叠，处理完自动轮到下一条。
- Item UI: `/items` (日程/项目/以后再说 三标签同页切换，`?view=someday`；旧 `/items/someday` 重定向), `/items/inbox` 收件箱列表（行内操作）, `/items/project/create`, `/items/project/:id`; custom `src/components/ui/DateTimePicker.vue` (timestamp v-model, no native `datetime-local`), global `CaptureSheet.vue` (Enter saves, no button), `BaseSheet.vue` + `composables/useBottomSheet.ts` (body scroll lock + swipe-down close), shared `.field-input` / `.field-label` in `src/assets/main.css`.
- 首页 `HomeView.vue` 顶部的「今日事项」= `src/components/items/TodayItems.vue`（今天 + 逾期），与日程页共用 `ScheduleGroups.vue`（完成/撤销/编辑/改期）；项目追问在首页只在刚完成最后一步时弹出，历史遗留的追问留给 `/items`。
- 开屏 `src/splash.html`（自带样式和脚本，由 `scripts/splash-plugin.mjs` 注入；主样式改为异步加载，否则会挡住开屏）：打开 / 5 秒变慢 / 15 秒或出错可重试；`src/utils/boot.ts` 的 `finishBoot` 负责撤掉它，数据没拉到时停在失败状态。切换页面慢时由 `RouteProgress.vue` 显示顶部水线。`npm run dev` 后在 `/demo/loading.html` 看全部效果。
- 等待反馈（仍是云端优先，不做乐观更新）：`src/utils/netActivity.ts` 给云服务 SDK 注入 20 秒超时的 fetch，并用 `trackWrite` 统计写请求——`cloudData.ts` 新增写操作必须包上；插入遇网络错误先按 id 回查，已存在算成功（防重试存出两条）。`SaveStatus.vue` 是右上角的全局「保存中 / 网络有点慢，还在保存」提示。点了要等云端的按钮用 `composables/usePending.ts` 防连点（按条目分 key，别的条目不受影响），被点的按钮加 `aria-busy`，样式在 `main.css`（文字按钮扫光、完成圆圈涨水、开关呼吸）。测试替身支持 `db.hold()/release()`、`latency`、`nextLostResponse`、`writeError`；`/demo/loading.html` 的「点了之后」演示慢网与保存失败。
- `src/views/LoginView.vue` — phone/email OTP login page; router `beforeEach` forces login and loads cloud data.
- `src/utils/notify.ts` — `notifyError(err, fallback)` broadcasts `app-error`; `notifyToast({ message, tone, action? })` broadcasts `app-toast` (used for 「已完成「xxx」· 撤销」); `App.vue` renders the global toast stack.
- `src/utils/` — pure logic: streak & task-day-status calculation (`streakCalculator.ts`), day records (`dayRecords.ts`), schedule grouping (`scheduleGroups.ts`), project index (`projectIndex.ts`), task status (`taskStatus.ts`). Legacy heatmap/week/month-calendar helpers were removed in the 2026-12-23 cleanup.
- `src/__tests__/` — unit + smoke tests with in-memory fake cloud (`fakeCloud.ts`).

**Two task types:**
- `DONT_WANT` ("克") — urge resistance tasks. User triggers intervention flow when impulse hits.
- `DO_WANT` ("修") — daily check-in tasks with start/end dates.

**Intervention flow:** Home → `/intervention` (select TIMER / BREATHE / DUMP / EMOTION) → component runs → `/result` (record outcome). Route guard requires signed-in + `isInIntervention` for `/result`.

**No .env needed:** cloud `publicConfig` is hard-coded in `src/config/cloud.ts` (safe to ship). Cloud requires the published domain (exact Origin match) — verify on `https://yinian-impulse-pwa.app.workbuddy.host`; republishing must reuse `appId` `wbapp_VRBtkfoUO8CxI2wPfOrkdI`.

## Conventions

- Composition API with `<script setup>` exclusively — no Options API.
- Path alias: `@/` → `src/`.
- Tailwind custom colors: `primary-*` (green), `calm-*` (slate). Defined in `tailwind.config.js`.
- Prettier: no semicolons, single quotes, no trailing commas, 100 char width.
- Strict TypeScript: `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns`.
