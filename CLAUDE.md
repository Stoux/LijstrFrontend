# Lijstr web (v3)

Angular 22 (standalone, signals, zoneless, strict) + Tailwind 4 + spartan/ng, pnpm, Node 24
(`.nvmrc`). Backend: LijstrBackend (Kotlin/Spring), same origin via `/api`.

## Commands

| What                                                                | Command                                  |
| ------------------------------------------------------------------- | ---------------------------------------- |
| Dev server (https://lijstr.test via Valet, `/api` → 127.0.0.1:8090) | `pnpm start`                             |
| Lint (zero warnings)                                                | `pnpm lint`                              |
| Prettier                                                            | `pnpm format:check` / `pnpm format`      |
| Unit tests (Vitest + coverage)                                      | `pnpm test`                              |
| Build (bakes `LIJSTR_SENTRY_DSN_WEB` in, unset = Sentry off)        | `pnpm build`                             |
| E2E (Playwright, `/api` mocked)                                     | `pnpm e2e`, smoke only: `pnpm e2e:smoke` |
| E2E against the real backend (local profile, Mailpit on 8025)       | `pnpm e2e:real`                          |
| Regenerate API client from `api/openapi.json`                       | `pnpm api`                               |
| Copy spec from the backend build, then regenerate                   | `pnpm api:sync`                          |
| List-engine measurements (390 px, 4x CPU, WebKit iPhone)            | `pnpm perf`                              |

**Always validate before calling something done:** `pnpm lint && pnpm format:check && pnpm test
&& pnpm build`, plus `pnpm e2e` when UI or routing changed. All at zero: no `eslint-disable`,
`@ts-ignore`, skipped tests or baselines. Fix the cause.

## Code rules

- English identifiers; Dutch only in i18n JSON. Dutch URLs (`/films`, `/lijsten`), English API
  paths (`/api/v1/titles`).
- Feature folders mirror backend modules (`films`, `series`, `lists`, `social`, `stats`,
  `integrations`, `movienight`, `admin`, `account`, `groups`), lazy routes in
  `<feature>.routes.ts`, translations in `<feature>/i18n/{nl,en}.json` via `featureScope()`.
  App-wide bits in `core/` (api, http, i18n, errors, theme), shared components in `shared/ui/`.
- Server data: `resource()` + the generated client via `Api.invoke(fn, params, context)`
  (`core/api/`, generated, never edit by hand). Read lists with `valueOr(res, [])`:
  `res.value()` throws in the error state. Plain signals and services for state, no state lib.
- The user: `Auth` (`me()`, `can(permission)`), loaded before routing. Routes: `loggedIn`
  (canMatch), `requireLogin`, `guestOnly`, `requirePermission(p)` in `core/auth/guards.ts`.
- Forms: Signal Forms (`form()`, `[formField]`, `form[formRoot]` with `submission.action`).
  Return `submitErrors(error, field, { code: field.x })` from the action; show them with
  `<app-field-errors>` / `<app-form-error>`.
- API errors are ProblemDetail with `errorCode`; `core/http/error.interceptor.ts` handles them
  centrally: mid-session 401 → re-login dialog and retry, 403 → no-access page, the rest →
  toast + Sentry. Codes a screen shows itself go in `apiContext({ inline: [...] })`.
  Translate by `errors.<code>` / `validation.<kind>`, never show the English `title`.
- WebAuthn endpoints live only in `core/auth/webauthn.ts`.
- Big lists: `app-virtual-list` + `app-jumper` (`shared/vlist/`). The window scrolls, row heights
  are computed (`size`), only expanded rows are `measured`; grids are chunked rows. TanStack
  Virtual is used only inside `virtual-list.ts`.
- Dev-only pages (spikes, fixtures) live in `src/app/dev/`, routed via `dev/dev.routes.ts`; prod
  builds swap that file for an empty one. Try the list engine at `/dev/lijst`.
- Check permissions, never roles.
- Terse "why" comments, no meta-comments, leave existing comments alone. No em dashes anywhere.
- Styling: tokens in `src/styles.css` (cinema mood, ported from the prototype). Spartan uses the
  shadcn names, so prototype `text-muted` = `text-muted-foreground`, accent = `primary`,
  `bg-surface2` = `bg-secondary` / `bg-surface-2`. Helm components live in `shared/ui/` (add
  with `pnpm ng g @spartan-ng/cli:ui <name>`).

## Workflow

- The workspace with goals, research, mockups and screenshots is
  `/Users/leon/Stuff/lijstr-backend-v2/.audit/` (gitignored, lives in the backend checkout).
  Features start from a `.audit/goals/*.md`; screens come from the prototype in
  `.audit/mockups/` (https://lijstr-mockups.test).
- Product choice not covered by the docs? Ask with AskUserQuestion, don't pick silently.
- Verify UI in the browser against the prototype page at desktop and 390 px; screenshots into
  `.audit/screens/`.
- Porting legacy code (`~/Stuff/lijstr-frontend-legacy`, Angular 9) is fine when it makes sense,
  but go for the current, clean approach.
- Team agents: read `/Users/leon/Stuff/lijstr-backend-v2/.audit/team/README.md` first.

## Commits

Direct commits on `v3`, small and green. Full English, short and plain in Leon's voice ("Add the
ping endpoint"), no conventional prefixes, no `Co-Authored-By` or any AI attribution.
