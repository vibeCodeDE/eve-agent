# Eve Data-Analytics-Agent — Design

**Datum:** 2026-08-18
**Status:** Genehmigt
**Repo:** `eve-agent` (leer, Git initialisiert, Node v24.19.0)

## Ziel

Ein eve-Agent (Daten-Analytics-Assistent) im Ordner `eve-agent`, gescaffoldet mit `npx eve@latest init .`, modelliert mit GLM 5.2 (`zai/glm-5.2`) — kostenlos bis 27. August 2026 via Blackbox auf dem Vercel AI Gateway (laut [Vercel-Changelog](https://vercel.com/changelog/glm-5-2-free-for-eve-agents-through-august-27-via-blackbox-on-ai-gateway)).

Der Agent wird schrittweise durch die 9 Steps des offiziellen [Build-an-Agent-Tutorials](https://eve.dev/docs/tutorial/first-agent) gebaut: vom sprechenden Grundgerüst bis zum deployten Analytics-Agent mit Query-Budget-Approval.

## Voraussetzungen

- Node.js 24+ und npm ✓ (v24.19.0 / 11.17.0 vorhanden)
- Modell-Credential: `AI_GATEWAY_API_KEY` (kostenloser Vercel-Account) oder `VERCEL_OIDC_TOKEN` via `vercel link`. Wird beim ersten Lauf eingerichtet; der TUI-`/model`-Flow führt durch das Einfügen des Keys.
- GLM 5.2 ist das Default-Modell des neuen Scaffolds — kein separates Z.ai-Konto nötig. Das Angebot gilt NICHT für `zai/glm-5.2-fast` oder Fast Mode.

## Architektur

Standard-eve-Layout nach Scaffold:

```
eve-agent/
├── package.json        (name: eve-agent, dev-Script: eve dev)
├── tsconfig.json
├── agent/
│   ├── agent.ts        (Modell: zai/glm-5.2, ggf. reasoning-Effort)
│   ├── instructions.md (Analyst-Persona)
│   ├── channels/eve.ts (eingebauter HTTP-API-Kanal aus dem Scaffold)
│   ├── tools/          (Schritt 3+)
│   ├── lib/            (geteilter Code)
│   └── sandbox/        (Schritt 6: Sandbox-Analyse)
└── evals/              (nach Bedarf)
```

Identity kommt aus dem Dateipfad — keine `name`/`id`-Felder auf `define*`-Aufrufen.

## Schritte (Tutorial-Ablauf)

1. **Scaffold in-place** — `npx eve@latest init .`; GLM 5.2 bleibt als Modell (explizit `zai/glm-5.2` in `agent/agent.ts` falls nötig); Dependencies `eve`, `ai`, `zod`; Dev-Server booten und Testfrage stellen.
2. **Wie es läuft** — Konzept: Sessions, Turns, durable Steps; kein Code.
3. **Warehouse-Tool** — Tool zum Abfragen des (im Tutorial bereitgestellten) Datasets; Agent lernt, gegen Daten zu antworten statt zu raten.
4. **State** — Agent merkt sich Metrik-Definitionen des Teams.
5. **Sandbox-Analyse** — Analyse-Code läuft isoliert in der Sandbox (`agent/sandbox/`), nicht im Hauptprozess.
6. **Reusable Skills** — On-Demand-Prozeduren in `agent/skills/`.
7. **Human Approval** — Query-Budget überschreiten verlangt Freigabe durch den Nutzer.
8. **Deploy** — Optional: Vercel-Deployment, Channels absichern.

Jeder Schritt endet mit Verifikation über `npm run dev` (TUI) bzw. die im Tutorial genannten Prüfungen.

## Persona (Step 1, `agent/instructions.md`)

```md
You are a senior data analyst. You answer questions about the team's data.

- Prefer exact numbers to hand-waving. If you can compute it, compute it.
- State the assumptions behind any number you report (date range, filters, grain).
- Use the tools available to you rather than guessing. If you cannot answer from
  the data, say so plainly.
```

## Fehlerbehandlung

- Credential fehlt beim ersten Lauf: `/model`-Flow im TUI nutzen oder `AI_GATEWAY_API_KEY` in `.env` setzen; danach `npm run dev` neu starten.
- GLM 5.2 nicht erreichbar (nach 27. August / Provider-Störung): Modell-String in `agent/agent.ts` auf einen anderen Gateway-Model-ID wechseln (z. B. `zai/glm-5.2-fast` oder beliebigen Provider über AI Gateway).
- Scaffold-Konflikte mit bestehendem Git-Repo: `init .` ergänzt nur fehlende Dependencies, überschreibt keine vorhandenen Dateien.

## Testing

- Schrittweise manuelle Verifikation über die eve-TUI (`npm run dev`) mit Tutorial-Beispielfragen.
- Evals (`evals/`) aus dem Tutorial übernehmen, sobald der Tutorial-Teil sie einführt.