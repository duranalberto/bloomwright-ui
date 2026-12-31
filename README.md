# bloomwright-ui

A DaisyUI-based Astro UI kit and render core: presentation components and their pure logic, an
ECharts SSR engine and a Mermaid render pipeline whose renderer you supply. It is used by Astro
apps and by [`bloomwright-mdx`](https://github.com/duranalberto/bloomwright-mdx), which turns
Markdown code fences into these components. Dependencies point into this package, never out of it.

## Install

The package is not published to a registry. Install it from Git; it ships as source.

```bash
npm install git+https://github.com/duranalberto/bloomwright-ui.git
```

It needs Node `>=22.23.4` and the peers `astro` 7, `tailwindcss` 4, `daisyui` 5 and `echarts` 6.

## Setup

In your global stylesheet, include the DaisyUI parts the components use, let Tailwind scan the
package and import its styles:

```css
@import "tailwindcss";
@plugin "daisyui" {
  themes: light, dark;
  include:
    "button", "card", "badge", "mockup", "steps", "chat", "list", "modal",
    "table", "input", "select";
}
@source "../node_modules/bloomwright-ui/src"; /* relative to this file */
@import "bloomwright-ui/styles.css";
```

`bloomwright-ui/daisyui-preset.css` documents which component needs each part.

## Exports

| Entry                                  | Contents                                                                                                           |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `bloomwright-ui`                       | Shared types (`Icon`, `ButtonVariant`, …) and the logic below                                                      |
| `./components/display/*`               | `Callout`, `ChatBubble`, `List`, `Steps`, `MockupBrowser`, `MockupPhone`, `MockupWindow`, `SectionHeader`          |
| `./components/primitive/*`             | `SVGIcon`, `Button`, `GlassPanel`, `OverlayPanel`                                                                  |
| `./components/prose/*`                 | `CodeBlock`, `ProseTable`, `HeadingAnchor`, `VideoPlayer`                                                          |
| `./components/render/*`                | `EChart`, `MermaidDiagram`, `MermaidDiagramWrapper`                                                                |
| `./logic/*`                            | `callout`, `chat`, `list`, `steps`, `section-header`, `code-block`, `heading-anchor`                               |
| `./echarts`                            | SSR-to-SVG rendering, fence definitions, markup, chart option builders, artifact store                             |
| `./mermaid`                            | Pipeline, discovery, palettes, theme generation and the render port types                                          |
| `./mermaid-renderer`                   | The `mermaidRenderer()` Astro integration                                                                          |
| `./cache`                              | `DiagramCacheStore` and `createDiskCacheStore`                                                                     |
| `./runtime/*`                          | Client custom elements and scripts: `overlay-panel`, `video-player-shell`, `echart-shell`, `mermaid-diagram-shell` |
| `./styles.css`, `./daisyui-preset.css` | Component styles and the DaisyUI include reference                                                                 |

## Components

```astro
---
import EChart from "bloomwright-ui/components/render/EChart.astro";
---
<EChart option={{ xAxis: { type: "category", data: ["A", "B"] }, yAxis: {}, series: [{ type: "bar", data: [3, 7] }] }} />
```

`EChart` renders an SVG at build time, 760 by 420 by default. `render` is `"svg-inline"` (default)
or `"svg-file"`, which writes files only when an integration drives the artifact store, as
`bloomwrightMdx()` does. `hydrate` is `"none"` (default), `"load"`, `"idle"`, `"visible"` or
`"media"` (with `media`). `VideoPlayer` loads `hls.js` from the jsDelivr CDN.

## Mermaid diagrams

`mermaidRenderer()` finds ` ```mermaid ` fences and `defineMermaidDiagram()` calls before the
build, renders them through your pipeline and writes the SVGs to `_app/mermaid/`.

```js
// astro.config.mjs
import { defineConfig } from "astro/config";
import { mermaidRenderer } from "bloomwright-ui/mermaid-renderer";
import { LIGHT_PALETTE, DARK_PALETTE } from "bloomwright-ui/mermaid";
import { renderDiagrams } from "./render-diagrams.mjs"; // yours

export default defineConfig({
  integrations: [
    mermaidRenderer({
      render: renderDiagrams,
      themes: new Map([
        ["light", LIGHT_PALETTE],
        ["dark", DARK_PALETTE],
      ]),
    }),
  ],
});
```

```astro
---
import MermaidDiagram from "bloomwright-ui/components/render/MermaidDiagram.astro";
import { defineMermaidDiagram } from "bloomwright-ui/mermaid";

const flow = defineMermaidDiagram(`flowchart LR
  A --> B`);
---
<MermaidDiagram code={flow} />
```

The pre-scan reads the source text, so a definition must be a static string or a template literal
without interpolation. For MDX fences, add `bloomwrightMdx()` and map `MermaidDiagram` in the
content's `components`.

### The render pipeline

`render` is a `MermaidRenderPipeline`:

```ts
(
  diagrams: Array<{ id: string; code: string }>,
  themes: Map<string, MermaidPalette>,
) =>
  Promise<{
    results: Record<string, Map<string, string>>;
    service: RenderService;
  }>;
```

`results` holds one SVG per theme for each diagram id, and `service` says which SVG shape they
have: `RenderService.CloudflareWorker` for CSS scoped to a per-render id (what Mermaid emits),
`RenderService.MermaidInk` for a fixed `mermaid-svg` root id, or
`RenderService.FailurePlaceholder` when nothing rendered. The first theme is the base; the others
apply under `[data-theme="<name>"]`. `generateMermaidTheme(palette)` gives Mermaid
`themeVariables`. Without `render`, the build warns and emits offline fixtures.

### Options

| Option          | Default                                                                    | Purpose                                        |
| --------------- | -------------------------------------------------------------------------- | ---------------------------------------------- |
| `render`        | fixtures                                                                   | Your render pipeline                           |
| `themes`        | empty map                                                                  | Palettes keyed by theme name                   |
| `sources`       | `include: ["src/**/*.{md,mdx,astro,ts,tsx}"]`, `ignore: ["src/**/*.d.ts"]` | Files the pre-scan reads                       |
| `selectSources` | all documents                                                              | Filter, for example to skip drafts             |
| `cache`         | `createDiskCacheStore`                                                     | Storage factory                                |
| `cacheVersion`  | none                                                                       | Extra cache key salt                           |
| `remoteCache`   | `true`                                                                     | Reuse SVGs already published at Astro's `site` |
| `batching`      | `chunkSize: 15`, `flushDebounceMs: 800`, `interChunkDelayMs: 22000`        | How diagrams are sent to `render`              |
| `debug`         | off                                                                        | Only changes a log line                        |

Set `interChunkDelayMs: 0` for a renderer with no rate limit.

## Cache

- The default disk store lives in `.astro/`: `mermaid-cache` persists between builds and
  `mermaid-manifest` is cleared at the start of each one.
- An SVG's cache key covers its source, the palettes, `RENDERER_VERSION` and `cacheVersion`.
  Change `cacheVersion` when your renderer's output changes. Failed renders are not cached.
- Fixtures skip both the disk and the remote cache.
- With a custom `cache` that stores the manifest elsewhere, pass that manifest store to
  `<MermaidDiagram store={…}>`.

## Boundaries

`src/` imports no host-app alias and nothing from `bloomwright-mdx`, and reads no environment
variables: renderers, caches and themes are passed in. `npm run guard:leaf` checks this.

## Develop

`npm install`, then `npm run typecheck`, `npm test`, `npm run lint` and `npm run guard:leaf`.
`examples/` is a private Astro app that renders the display, primitive and prose components (no
charts or diagrams) through the `exports` map: run `npm install`, then `npm run build`,
`npm run check` or `npm run dev` there.

## License

MIT © Alberto Duran
