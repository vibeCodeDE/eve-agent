# Eve Data-Analytics-Agent Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the 9-step eve data-analytics tutorial agent in the existing `eve-agent` repo, using GLM 5.2 (`zai/glm-5.2`) free via Blackbox on Vercel AI Gateway until 2026-08-27.

**Architecture:** Standard eve scaffold in place (`npx eve@latest init .`), then each tutorial step adds a capability slot under `agent/`: tools (`run_sql`, `chart_series`, glossary tools), state (`defineState`), a seeded sandbox workspace, a dynamic team-playbook skill, cost-based approval, and finally a web chat UI with auth and optional Vercel deploy. Identity comes from file paths — never set `name`/`id` on `define*` calls.

**Tech Stack:** Node 24+, `eve`, `ai`, `zod`, `sql.js`, `@types/sql.js`, eve sandbox, Next.js (Step 9, via `eve add channel/web`), Vercel AI Gateway.

## Global Constraints

- Model ID MUST be `zai/glm-5.2`. NEVER use `zai/glm-5.2-fast` or Fast mode — the free offer excludes them.
- The free offer routes through Vercel AI Gateway/Blackbox; a gateway credential (`AI_GATEWAY_API_KEY` or `VERCEL_OIDC_TOKEN` via `vercel link`) is still required at runtime. If the model call fails on first run, use the dev TUI `/model` flow to paste a key, then restart.
- Node.js 24+ required (installed: v24.19.0).
- Work at repo root `C:\Users\xyxyx\Desktop\serioes\eve-agent` (Git already initialized, one docs commit exists).
- Every task ends with a git commit (conventional style: `feat:` / `chore:` / `docs:`).
- `npm run dev` opens the interactive eve TUI — manual TUI checks are the primary verification; `npx eve info` is the debug/discovery check; `npx tsc --noEmit` is the typecheck.
- Windows host: the sandbox needs a real binary runtime. `defaultBackend()` picks Docker if a daemon is reachable, else `just-bash` (no real binaries). Tasks 4's sandbox steps require Docker Desktop running; verify with `docker info` first.

---

### Task 1: Scaffold in place, pin GLM 5.2, analyst persona

**Files:**
- Create: scaffold output at repo root (`package.json`, `tsconfig.json`, `agent/agent.ts`, `agent/instructions.md`, `agent/channels/eve.ts`, `.eve/`, `node_modules/` …) via `npx eve@latest init .`
- Modify: `agent/agent.ts` (model), `agent/instructions.md` (persona)

**Interfaces:**
- Produces: scaffold with `dev` script (`eve dev`), GLM 5.2 as the model, analyst persona. Later tasks extend `agent/` slots.

- [ ] **Step 1: Scaffold in place**

Run from repo root:

```bash
npx eve@latest init .
```

Expected: package.json, tsconfig.json, `agent/` tree (including `agent/channels/eve.ts` and a starter `agent/instructions.md`), dependencies installed, dev script present. Note: `init .` adds only missing files and does not overwrite existing ones (our `docs/` stays untouched). Stop the dev server if init starts one.

- [ ] **Step 2: Pin the model to GLM 5.2**

Inspect `agent/agent.ts`. If the scaffold's default model is not already `zai/glm-5.2` (or `glm-5.2` in provider form), replace its contents with the changelog's one-liner:

```ts
import { defineAgent } from "eve";

export default defineAgent({
  model: "zai/glm-5.2",
});
```

Also confirm via `npx eve info` that `agent/agent.ts` is discovered. Do NOT add `modelOptions` for Fast mode.

- [ ] **Step 3: Analyst persona**

Replace the starter text in `agent/instructions.md` with:

```md
You are a senior data analyst. You answer questions about the team's data.

- Prefer exact numbers to hand-waving. If you can compute it, compute it.
- State the assumptions behind any number you report (date range, filters, grain).
- Use the tools available to you rather than guessing. If you cannot answer from
  the data, say so plainly.
```

- [ ] **Step 4: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Run and verify (manual TUI check)**

Run: `npm run dev`
If the first model call fails with an auth error, use the TUI `/model` flow to paste an `AI_GATEWAY_API_KEY` (free Vercel account) and restart. Then ask:

```text
What's a good way to measure week-over-week retention?
```

Expected: a reply in the analyst persona (exact numbers, stated assumptions, tools over guessing). It cannot see data yet — that is Step 3. Stop the server with Ctrl+C.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: scaffold eve analytics agent with GLM 5.2 and analyst persona"
```

---

### Task 2: run_sql tool over a bundled sample dataset

**Files:**
- Create: `agent/lib/sample-db.ts`
- Create: `agent/tools/run_sql.ts`
- Modify: `agent/agent.ts` (add `build.externalDependencies`), `package.json` (via npm install)

**Interfaces:**
- Consumes: scaffold from Task 1 (`agent/agent.ts` exists).
- Produces: `runReadOnlySql(sql: string): Promise<{ columns: string[]; rows: unknown[][] }>` from `agent/lib/sample-db.ts`; tool `run_sql` (tool name = filename) with input `{ sql: string }` returning `{ columns, rows, truncated }`.

- [ ] **Step 1: Install sql.js**

```bash
npm install sql.js
npm install --save-dev @types/sql.js
```

- [ ] **Step 2: Keep sql.js external**

The WebAssembly binary must stay next to its JavaScript. Add to `agent/agent.ts` (keeping `model: "zai/glm-5.2"`):

```ts
import { defineAgent } from "eve";

export default defineAgent({
  model: "zai/glm-5.2",
  build: {
    externalDependencies: ["sql.js"],
  },
});
```

Restart the dev server after this change — eve reads `externalDependencies` at server start.

- [ ] **Step 3: Write the sample dataset module**

Create `agent/lib/sample-db.ts`:

```ts
// A toy SQLite-in-memory stand-in. Swap for your real warehouse in Step 4.
import initSqlJs from "sql.js";

const SEED = `
  CREATE TABLE orders (id INTEGER, customer_id INTEGER, amount_cents INTEGER, created_at TEXT);
  INSERT INTO orders VALUES
    (1, 10, 4200, '2026-05-01'), (2, 10, 1500, '2026-05-03'),
    (3, 11, 9900, '2026-05-04'), (4, 12,  800, '2026-05-06');
  CREATE TABLE customers (id INTEGER, name TEXT, plan TEXT);
  INSERT INTO customers VALUES
    (10, 'Acme', 'pro'), (11, 'Globex', 'enterprise'), (12, 'Initech', 'free');
`;

let dbPromise: Promise<import("sql.js").Database> | null = null;

async function db() {
  dbPromise ??= initSqlJs().then((SQL) => {
    const database = new SQL.Database();
    database.run(SEED);
    return database;
  });
  return dbPromise;
}

export async function runReadOnlySql(sql: string) {
  const database = await db();
  const [result] = database.exec(sql);
  if (!result) return { columns: [], rows: [] as unknown[][] };
  return { columns: result.columns, rows: result.values };
}
```

- [ ] **Step 4: Define the run_sql tool**

Create `agent/tools/run_sql.ts`:

```ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { runReadOnlySql } from "../lib/sample-db";

export default defineTool({
  description:
    "Run a read-only SQL query against the analytics tables (orders, customers) " +
    "and return the columns and rows.",
  inputSchema: z.object({
    sql: z.string().describe("A single read-only SELECT statement."),
  }),
  async execute({ sql }) {
    const { columns, rows } = await runReadOnlySql(sql);
    // Bound the output so a wide query can't flood the model's context.
    return { columns, rows: rows.slice(0, 500), truncated: rows.length > 500 };
  },
});
```

- [ ] **Step 5: Typecheck and discovery check**

```bash
npx tsc --noEmit
npx eve info
```

Expected: no type errors; `run_sql` listed under tools.

- [ ] **Step 6: Verify the tool loop (manual TUI check)**

Run: `npm run dev` (restart so `externalDependencies` takes effect). Ask:

```text
Which customer has spent the most, and how much?
```

Expected: the model emits a `run_sql` call, rows come back as a tool result, and the model answers with a real number (Acme, 5700 cents / 57.00). Stop the server.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: add run_sql tool over bundled sample dataset"
```

---

### Task 3: Warehouse connection (OPTIONAL — skip if no Vercel Connect access)

**Files:**
- Create: `agent/connections/warehouse.ts`
- Modify: `package.json`, Vercel project config

**Interfaces:**
- Consumes: scaffold from Task 1.
- Produces: connection `warehouse` (name = filename), tools surfaced as `warehouse__<tool>`.

This step depends on Vercel Connect, which is in private beta. **No Connect access? Skip this task entirely** — Steps 5–9 (Tasks 4–9) work against the Task 2 sample dataset, so the tutorial can be completed without a warehouse.

- [ ] **Step 1: Install and wire Connect**

```bash
npm install @vercel/connect
vercel connect create <type> --name warehouse
vercel link
vercel env pull
```

(The Connect client must be linked to your project so `VERCEL_OIDC_TOKEN` resolves locally.)

- [ ] **Step 2: Declare the connection**

Create `agent/connections/warehouse.ts` (replace the example URL with your warehouse's real MCP SSE endpoint):

```ts
import { connect } from "@vercel/connect/eve";
import { defineMcpClientConnection } from "eve/connections";

export default defineMcpClientConnection({
  url: "https://mcp.your-warehouse.example/sse",
  description: "The team's data warehouse: run read-only SQL and list tables and columns.",
  auth: connect("warehouse"),
});
```

- [ ] **Step 3: Typecheck and discovery check**

```bash
npx tsc --noEmit
npx eve info
```

Expected: no type errors; `warehouse` listed under connections.

- [ ] **Step 4: Verify (manual TUI check)**

Run: `npm run dev`. Ask:

```text
How many enterprise customers signed up last month?
```

Expected: the turn parks with a "Sign in" affordance; after browser OAuth, the turn resumes from the parked step and the query runs. If the channel auth has no authenticated user principal, the tool call fails with `reason: "principal_required"` — route auth must map the signed-in app user to `principalType: "user"` (this is Task 8's auth; for the TUI, confirm a user principal is present).

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add OAuth MCP warehouse connection"
```

---

### Task 4: Sandbox analysis — seed schema, chart_series tool

**Files:**
- Create: `agent/sandbox/workspace/schema.sql`
- Create: `agent/sandbox/workspace/notes/grain.md`
- Create: `agent/sandbox/sandbox.ts` (bootstrap: install python + matplotlib)
- Create: `agent/tools/chart_series.ts`

**Interfaces:**
- Consumes: `run_sql` tool from Task 2 (model fetches numbers, then charts).
- Produces: seeded `/workspace/schema.sql` + `/workspace/notes/grain.md` (top-level entries advertised to the model automatically); tool `chart_series` with input `{ title: string; points: { date: string; value: number }[] }` returning `{ chart: string }` (absolute path).

Prerequisite: `docker info` must succeed (Docker Desktop running). Without a Docker daemon, `defaultBackend()` falls back to `just-bash`, which has no real binaries and cannot run python — the sandbox bootstrap will fail. Start Docker Desktop first, or skip this task (Tasks 5–9 do not depend on it).

- [ ] **Step 1: Verify Docker**

Run: `docker info`
Expected: client and server sections, no errors.

- [ ] **Step 2: Seed the schema and grain notes**

Create `agent/sandbox/workspace/schema.sql`:

```sql
-- Reference only: table shapes the analyst can read before writing queries.
CREATE TABLE orders     (id INT, customer_id INT, amount_cents INT, created_at DATE);
CREATE TABLE customers  (id INT, name TEXT, plan TEXT, signed_up_at DATE);
```

Create `agent/sandbox/workspace/notes/grain.md`:

```md
# Grain notes

- `orders.created_at` is a date string in `YYYY-MM-DD` form.
- `orders.amount_cents` is integer cents; convert to dollars by dividing by 100.
- Revenue is gross; refunds are not recorded in this dataset.
```

- [ ] **Step 3: Sandbox bootstrap — python + matplotlib**

The sandbox base image ships bash but not python/matplotlib. Create `agent/sandbox/sandbox.ts`:

```ts
import { defineSandbox } from "eve/sandbox";

export default defineSandbox({
  async bootstrap({ use }) {
    const sandbox = await use();
    await sandbox.run({
      command:
        "command -v python3 >/dev/null 2>&1 || (sudo apt-get update -qq && sudo apt-get install -y -qq python3 python3-pip)",
    });
    await sandbox.run({
      command:
        "command -v python >/dev/null 2>&1 || sudo ln -sf $(command -v python3) /usr/local/bin/python",
    });
    await sandbox.run({ command: "python -m pip install --quiet matplotlib" });
  },
});
```

(If the base image lacks `sudo` or runs as root, drop the `sudo` prefix and rerun the task's verification.)

- [ ] **Step 4: Define the chart_series tool**

Create `agent/tools/chart_series.ts`:

```ts
import { defineTool } from "eve/tools";
import { z } from "zod";

export default defineTool({
  description:
    "Plot a time series to a PNG in the workspace. Pass {date, value} points; " +
    "returns the chart path.",
  inputSchema: z.object({
    title: z.string(),
    points: z.array(z.object({ date: z.string(), value: z.number() })),
  }),
  async execute({ title, points }, ctx) {
    const sandbox = await ctx.getSandbox();
    await sandbox.writeTextFile({
      path: "analysis/series.json",
      content: JSON.stringify({ title, points }),
    });
    await sandbox.writeTextFile({
      path: "analysis/plot.py",
      content: [
        "import json, matplotlib",
        "matplotlib.use('Agg')",
        "import matplotlib.pyplot as plt",
        "d = json.load(open('series.json'))",
        "plt.plot([p['date'] for p in d['points']], [p['value'] for p in d['points']])",
        "plt.title(d['title']); plt.savefig('chart.png')",
      ].join("\n"),
    });
    const root = sandbox.resolvePath("analysis");
    await sandbox.run({ command: `cd ${JSON.stringify(root)} && python plot.py` });
    return { chart: `${root}/chart.png` };
  },
});
```

- [ ] **Step 5: Typecheck and discovery check**

```bash
npx tsc --noEmit
npx eve info
```

Expected: no type errors; `chart_series` under tools; schema.sql and notes/grain.md listed under sandbox workspace seeds.

- [ ] **Step 6: Verify (manual TUI check)**

Run: `npm run dev` (first run builds the sandbox template — allow time for the apt/pip bootstrap). Ask:

```text
Plot total order revenue per customer.
```

Expected: the model queries via `run_sql`, reads `schema.sql` for grain, calls `chart_series`, and reports the chart path under `/workspace/analysis/chart.png`.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: seed sandbox workspace and add chart_series tool"
```

---

### Task 5: Metric glossary state across turns

**Files:**
- Create: `agent/lib/glossary.ts`
- Create: `agent/tools/define_metric.ts`
- Create: `agent/tools/recall_metrics.ts`

**Interfaces:**
- Consumes: scaffold from Task 1.
- Produces: `glossary` state slot (`defineState<Glossary>("analytics.glossary", …)` with `get()`/`update()`); tools `define_metric` (`{ term, meaning }`) and `recall_metrics` (`{}`).

- [ ] **Step 1: Define the glossary slot**

Create `agent/lib/glossary.ts`:

```ts
import { defineState } from "eve/context";

export interface Glossary {
  readonly terms: Readonly<Record<string, string>>;
}

export const glossary = defineState<Glossary>("analytics.glossary", () => ({
  terms: {},
}));
```

- [ ] **Step 2: Tools to read and write it**

Create `agent/tools/define_metric.ts`:

```ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { glossary } from "../lib/glossary";

export default defineTool({
  description: "Record the team's definition of a metric so it persists across turns.",
  inputSchema: z.object({ term: z.string(), meaning: z.string() }),
  async execute({ term, meaning }) {
    glossary.update((g) => ({ terms: { ...g.terms, [term]: meaning } }));
    return glossary.get();
  },
});
```

Create `agent/tools/recall_metrics.ts`:

```ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { glossary } from "../lib/glossary";

export default defineTool({
  description: "Read the team's recorded metric definitions.",
  inputSchema: z.object({}),
  async execute() {
    return glossary.get();
  },
});
```

- [ ] **Step 3: Typecheck and discovery check**

```bash
npx tsc --noEmit
npx eve info
```

Expected: no type errors; `define_metric` and `recall_metrics` under tools.

- [ ] **Step 4: Verify persistence (manual TUI check)**

Run: `npm run dev`. Then:

```text
> For us, an active customer is one with a purchase in the last 30 days. Remember that.
> How many active customers do we have?
```

Expected: first turn calls `define_metric`; second turn (a separate turn in the same session) recalls the definition and answers using it. Stop the server.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add per-session metric glossary state"
```

---

### Task 6: Dynamic team playbook skill

**Files:**
- Create: `agent/skills/team-playbook.ts`
- Modify: `agent/channels/eve.ts` (dev-only team stamp)

**Interfaces:**
- Consumes: scaffold channel from Task 1.
- Produces: dynamic skill resolver `defineDynamic` on `session.started` that reads `ctx.session.auth.current?.attributes.team` and returns a `defineSkill` for `growth`/`finance` (or `null`); dev-only auth entry stamping `attributes: { team: "growth" }` in `agent/channels/eve.ts`.

- [ ] **Step 1: Write the playbook resolver**

Create `agent/skills/team-playbook.ts`:

```ts
import { defineDynamic, defineSkill } from "eve/skills";

const PLAYBOOKS: Record<string, { title: string; markdown: string }> = {
  growth: {
    title: "Growth analysis playbook",
    markdown:
      "When analyzing retention, use weekly cohorts anchored on signup week, " +
      "report curves not point estimates, and exclude trial accounts.",
  },
  finance: {
    title: "Finance analysis playbook",
    markdown:
      "Report revenue net of refunds and recognized over the subscription term. " +
      "Always reconcile against the close-of-month snapshot.",
  },
};

export default defineDynamic({
  events: {
    "session.started": async (_event, ctx) => {
      const team = ctx.session.auth.current?.attributes.team;
      const key = Array.isArray(team) ? team[0] : team;
      const playbook = key ? PLAYBOOKS[key] : undefined;
      if (!playbook) return null;

      return defineSkill({
        description:
          `Use when answering analysis questions for the ${key} team. ` +
          `Contains that team's standing conventions.`,
        markdown: `# ${playbook.title}\n\n${playbook.markdown}`,
      });
    },
  },
});
```

- [ ] **Step 2: Dev-only team stamp in the channel**

The scaffold's `agent/channels/eve.ts` currently authenticates with local/placeholder helpers. Add a dev-only `devTeam` auth entry AHEAD of the existing helpers (it returns `null` in production, so it is safe; Task 8 replaces this file's auth):

```ts
import { eveChannel } from "eve/channels/eve";
import { localDev, placeholderAuth, vercelOidc, type AuthFn } from "eve/channels/auth";

// Dev-only: stamp a team so Step 7's playbook resolver has something to read.
// Remove before Step 9.
const devTeam: AuthFn<Request> = () =>
  process.env.NODE_ENV === "production"
    ? null
    : {
        attributes: { team: "growth" },
        authenticator: "dev-team",
        principalId: "dev",
        principalType: "user",
      };

export default eveChannel({
  auth: [devTeam, vercelOidc(), localDev(), placeholderAuth()],
});
```

(Adjust imports to whatever `eve/channels/auth` exports in the installed eve version; keep the existing helpers in the list.)

- [ ] **Step 3: Typecheck and discovery check**

```bash
npx tsc --noEmit
npx eve info
```

Expected: no type errors; `team-playbook` listed under skills.

- [ ] **Step 4: Verify routing (manual TUI check)**

Run: `npm run dev` (restart after the channel change). Ask:

```text
What's our 8-week retention?
```

Expected: the model loads the Growth playbook via `load_skill` and applies Growth conventions (weekly cohorts, no trial accounts). Switch `team: "growth"` to `team: "finance"` in `agent/channels/eve.ts`, restart, ask the same question — the Finance playbook loads instead. Revert to `"growth"` before committing.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add dynamic team playbook skill"
```

---

### Task 7: Cost-based spend approval on run_sql

**Files:**
- Create: `agent/lib/cost.ts`
- Modify: `agent/tools/run_sql.ts` (add `approval`)

**Interfaces:**
- Consumes: `run_sql` tool from Task 2.
- Produces: `estimateScanGb(sql: string): number` from `agent/lib/cost.ts`; `run_sql` gains `approval: ({ toolInput }) => "user-approval" | "not-applicable"` gated at 50 GB.

- [ ] **Step 1: Write the estimator**

Create `agent/lib/cost.ts`:

```ts
// Illustrative: a real warehouse exposes a dry-run byte estimate.
export function estimateScanGb(sql: string): number {
  return /\bwhere\b/i.test(sql) ? 1 : 200; // unfiltered scans are the expensive ones
}
```

- [ ] **Step 2: Gate run_sql on it**

Replace the contents of `agent/tools/run_sql.ts`:

```ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { runReadOnlySql } from "../lib/sample-db";
import { estimateScanGb } from "../lib/cost";

const THRESHOLD_GB = 50;

export default defineTool({
  description: "Run a read-only SQL query against the analytics tables.",
  inputSchema: z.object({ sql: z.string() }),
  // Cost-based gate: only the expensive queries need a human yes.
  approval: ({ toolInput }) =>
    estimateScanGb(toolInput?.sql ?? "") > THRESHOLD_GB ? "user-approval" : "not-applicable",
  async execute({ sql }) {
    const { columns, rows } = await runReadOnlySql(sql);
    return { columns, rows: rows.slice(0, 500), truncated: rows.length > 500 };
  },
});
```

- [ ] **Step 3: Typecheck and discovery check**

```bash
npx tsc --noEmit
npx eve info
```

Expected: no type errors; `run_sql` still listed under tools.

- [ ] **Step 4: Verify pause/ask/resume (manual TUI check)**

Run: `npm run dev`. Ask (unfiltered → 200 GB → gate trips):

```text
Total revenue across all customers, all time, broken out by day.
```

Expected: the turn parks on an approval request (TUI shows an approve/deny control). Approve → the query runs and answers; deny → the tool is skipped and the model is told why. A cheap filtered query (e.g. "revenue for Acme") should run straight through with no prompt.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: gate expensive run_sql queries behind user approval"
```

---

### Task 8: Web chat dashboard + replace placeholderAuth

**Files:**
- Create: Next.js app via `npx eve add channel/web` (`next.config.ts`, `app/page.tsx`, `app/_components/agent-chat.tsx`, …)
- Modify: `app/_components/agent-chat.tsx` (minimal chat)
- Create: `agent/lib/auth.ts`
- Modify: `agent/channels/eve.ts` (real auth order; remove `devTeam` and `placeholderAuth`)

**Interfaces:**
- Consumes: channel from Task 6 (dev stamp removed here); `useEveAgent` from `eve/react`.
- Produces: `authenticate(request: Request): Promise<AppUser | null>` from `agent/lib/auth.ts` (stub returning `{ id: "demo-user", team: "growth" }`); channel auth `[appAuth, vercelOidc(), localDev()]`; `AgentChat` component rendering `agent.data.messages` and a submit form.

- [ ] **Step 1: Add the web channel**

```bash
npx eve add channel/web
npm install
```

Expected: `next.config.ts`, `app/page.tsx`, `app/_components/agent-chat.tsx` created; `next.config.ts` wraps config with `withEve`.

- [ ] **Step 2: Minimal chat component**

Replace the contents of `app/_components/agent-chat.tsx`:

```tsx
"use client";

import { useEveAgent } from "eve/react";

export function AgentChat() {
  const agent = useEveAgent();
  const isBusy = agent.status === "submitted" || agent.status === "streaming";

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const message = String(data.get("q") ?? "").trim();
        if (message) void agent.send(message);
      }}
    >
      {agent.data.messages.map((message) => (
        <article key={message.id}>
          <header>{message.role}</header>
          {message.parts.map((part, index) =>
            part.type === "text" ? <p key={index}>{part.text}</p> : null,
          )}
        </article>
      ))}
      <input name="q" disabled={isBusy} placeholder="Ask about the data…" />
      <button type="submit" disabled={isBusy}>
        Ask
      </button>
    </form>
  );
}
```

(`app/page.tsx` already imports and renders `AgentChat` — no other wiring needed.)

- [ ] **Step 3: Auth stub**

Create `agent/lib/auth.ts`:

```ts
export interface AppUser {
  id: string;
  team: string;
}

// Replace with your real session/provider lookup.
export async function authenticate(_request: Request): Promise<AppUser | null> {
  return { id: "demo-user", team: "growth" };
}
```

- [ ] **Step 4: Rewire the channel auth**

Replace the contents of `agent/channels/eve.ts` (removes the Task 6 `devTeam` stamp and `placeholderAuth()`; keeps catch-all helpers after app auth):

```ts
import { eveChannel } from "eve/channels/eve";
import { localDev, vercelOidc, type AuthFn } from "eve/channels/auth";
import { authenticate } from "../lib/auth";

const appAuth: AuthFn<Request> = async (request) => {
  const user = await authenticate(request); // your cookie/session/provider
  if (!user) return null;
  return {
    attributes: { team: user.team }, // the claim Step 7's playbook reads
    principalType: "user",
    principalId: user.id,
    authenticator: "app",
    issuer: "analytics-dashboard",
  };
};

export default eveChannel({
  auth: [appAuth, vercelOidc(), localDev()],
});
```

- [ ] **Step 5: Typecheck and discovery check**

```bash
npx tsc --noEmit
npx eve info
```

Expected: no type errors; `team-playbook` still listed; channel auth shows `appAuth` first.

- [ ] **Step 6: Verify dashboard (manual browser check)**

Run: `npm run dev`. Open the dashboard URL printed by the dev server. Ask a question, e.g.:

```text
Which customer has spent the most, and how much?
```

Expected: streaming reply rendered from `agent.data.messages`; the spend approval from Task 7 surfaces as a HITL prompt when triggered (the hook exposes it; the minimal component renders the text — approve/cancel UI controls are a follow-up if wanted).

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: add web chat dashboard with app auth"
```

---

### Task 9: Deploy to Vercel (OPTIONAL)

**Files:**
- Modify: none required beyond Task 8; deployment is CLI-driven.

**Interfaces:**
- Consumes: dashboard from Task 8.
- Produces: deployed app at a `*.vercel.app` URL; smoke test via `npx eve dev <url>`.

Requires a Vercel account and `vercel` CLI authenticated (`vercel login`). Skip if no Vercel account.

- [ ] **Step 1: Deploy**

```bash
vercel deploy
```

Expected: production URL printed (web app stays public; eve runtime sits behind it on the same origin; sandbox runs on Vercel Sandbox).

- [ ] **Step 2: Smoke-test the deployment**

```bash
npx eve dev https://your-analytics-app.vercel.app
```

Expected: the eve dev TUI attaches to the deployed app; ask a question and get a full assistant reply (query → sandbox analysis → chart → glossary → playbook → approval all live).

- [ ] **Step 3: Commit any leftover changes**

```bash
git add -A
git commit -m "chore: deploy analytics assistant to Vercel"
```

---

## Post-Plan Notes

- After 2026-08-27, GLM 5.2 remains available on AI Gateway at standard provider rates; switching models is a one-line change in `agent/agent.ts`.
- The free offer does not cover `zai/glm-5.2-fast` or Fast mode — do not add a Fast-mode toggle.
- Warehouse connection (Task 3) and deploy (Task 9) are the two optional tasks; everything else is required for a complete local assistant.