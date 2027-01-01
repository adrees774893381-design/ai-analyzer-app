# MUSAAED AI (مساعد)

Arabic-first Android assistant (mobile app in `artifacts/musaaed-ai`). Setup, limits and APK build: `artifacts/musaaed-ai/SETUP.md`.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string; API AI calls also require the Replit-managed `AI_INTEGRATIONS_OPENAI_*` server variables.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

_Populate as you build — short repo map plus pointers to the source-of-truth file for DB schema, API contracts, theme files, etc._

## Architecture decisions

- MUSAAED AI calls the existing API server for chat and transcription. The server uses Replit-managed OpenAI integration secrets; the app contains no provider key or direct provider request.
- Conversation history stays in device AsyncStorage; the API server does not persist chats or tool results.
- Safety rules are enforced in `artifacts/musaaed-ai/lib/policy.ts` and the Kotlin service, never left to the model. Screen actions require per-step user approval; messaging is prepared but not sent.
- The local Android Accessibility Service is only available in a custom native build. The user must opt in and enable it manually in Android Settings; Expo Go gets `null`.
- The APK workflow is unverified and has not produced an artifact. Replit workspace currently lacks Android SDK/Java/Gradle, and no GitHub repository is connected.
- Do not publish the app or API or change project visibility without an explicit user request.

## Product

_Describe the high-level user-facing capabilities of this app once they exist._

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
