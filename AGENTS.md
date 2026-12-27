# bloomwright-ui — Agent Instructions

> Keep this file **≤ 110 lines / ≤ 5 KB**. Paired with 1-line `CLAUDE.md` (`@AGENTS.md`).
> Put detailed doc navigation in `docs/README.md`.

## Mission & Core Boundaries

- **Purpose:** DaisyUI-based Astro UI kit and render core — presentation components, pure domain logic, ECharts SSR engine, Mermaid render pipeline (caller-owned `MermaidRenderPipeline` port), cache store, client web components, and styles.
- **Dependency direction:** `albertoduran` → `bloomwright-mdx` → `bloomwright-ui` (and `albertoduran` → `bloomwright-ui`). `bloomwright-ui` is the leaf render core.
- **Core layout:**
  - `src/components/{display,primitive,prose,render}/` — Astro UI components
  - `src/logic/` — pure, framework-free domain resolvers
  - `src/echarts/` — ECharts SSR-to-SVG engine, fence parse/compile, markup, artifacts
  - `src/mermaid/` — Mermaid batch pipeline, HAST transform, theme/palette, `mermaidRenderer()` Astro integration
  - `src/runtime/` — client web component shells (`*.ts`)
  - `src/shared/`, `src/styles/`, `src/types/` — cache ports, CSS bundle & DaisyUI preset, shared types
  - `tests/unit/` — Vitest unit suites; `examples/` — dev-only Astro smoke app (not published)

## Non-Negotiable Rules

1. **Leaf Render-Core Boundary:** NEVER import `bloomwright-mdx` or any host-application alias (`@data/*`, `@utils/*`, `@content/*`, `@integrations/*`, `@appTypes/*`, `@components/*`, `@layouts/*`, `@runtime/*`).
2. **Zero Ambient Environment:** NEVER read `process.env` or call `loadEnv()` inside `src/`. All inputs (render pipelines, cache stores, themes) must be passed explicitly via options/factories (enforced by `npm run guard:leaf`).
3. **Peer Dependencies:** `astro`, `tailwindcss`, `daisyui`, and `echarts` are peer dependencies; do not bundle or hardcode host-specific versions.
4. **Downstream Impact:** Public export changes (`package.json` `exports`) or component/pipeline contract changes can affect `bloomwright-mdx` and `albertoduran`.
5. **Task Sizing & TDD:** Classify every task first (`Trivial` → direct check only; `Standard` → Red-Green-Refactor TDD via `tdd-workflow`; `Complex` → gated 4-Agent Pipeline via `dev-pipeline`). Preserve test integrity: never weaken or skip assertions to force a pass.

## Environment & Commands

> Tier 1 (`native`): runs directly on the macOS host with Node `22` (`>=22.23.4` per `package.json`, pinned in `mise.toml`). No Dev Container.

```bash
# Typecheck, unit tests, and leaf-invariant guard:
npm run typecheck     # tsc --noEmit
npm test              # vitest run
npm run guard:leaf    # assert zero host/bloomwright-mdx imports and zero ambient env reads

# Lint & format:
npm run lint          # eslint .
npm run format        # prettier --write .

# Dev-only Astro smoke app (run inside examples/):
cd examples && npm run build && npm run check
```

## Task → Doc Routing (Read Selectively)

Do not read `docs/` or specs in bulk. Locate headings with `rg -n` and read only the relevant section:

| Read | When the task |
| :--- | :--- |
| `docs/README.md` | needs to locate repository documentation or the `examples/` smoke app |
| `README.md` | checks package overview, `exports` map entrypoints, or usage examples |
| `SPEC.md` | modifies public API contracts, render-core ports, or boundary rules (`NFR1`) |
| `EPIC.md` | checks milestone status (`BUI-*`) or remaining release deliverables |
| `../GROUP.md` | assesses cross-repo boundaries with `bloomwright-mdx` or `albertoduran` |

## Context Discipline

- Search with `rg` scoped to `src/`, `tests/`, or `scripts/`.
- Never read `package-lock.json`, `node_modules/`, `dist/`, `.astro/`, `coverage/`, or `.pipeline/`.
- Use `npx vitest run --reporter=dot` for concise test output.
- Read bounded line ranges for `SPEC.md` / `EPIC.md` instead of loading large specs whole unless needed.
- Follow `.workspace/standards/git.md` (Conventional Commits enforced by `.git/hooks/commit-msg`, `<type>/<kebab-slug>` branches).
