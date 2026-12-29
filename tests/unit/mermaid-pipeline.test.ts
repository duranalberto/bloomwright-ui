import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Element } from "hast";
import {
  createPipeline,
  resolveRemoteCacheBaseUrl,
  type PipelineConfig,
  type RegisteredDiagram,
} from "../../src/mermaid/pipeline.ts";
import { fixtureRenderPipeline } from "../../src/mermaid/renderers.ts";
import {
  createDiskCacheStore,
  MERMAID_CACHE_NAMESPACE,
  MERMAID_MANIFEST_NAMESPACE,
} from "../../src/shared/cache.ts";
import { DARK_PALETTE, LIGHT_PALETTE } from "../../src/mermaid/palette.ts";
import { getMermaidStableId } from "../../src/mermaid/definition.ts";
import {
  RenderService,
  type MermaidPalette,
  type MermaidRenderPipeline,
} from "../../src/mermaid/types.ts";

const fixtureConfig: PipelineConfig = {
  render: fixtureRenderPipeline,
  fixture: true,
  batching: { chunkSize: 15, flushDebounceMs: 0, interChunkDelayMs: 0 },
  remoteCacheEnabled: false,
};

let baseDir: string;

beforeAll(async () => {
  baseDir = await mkdtemp(path.join(tmpdir(), "bmx-mermaid-"));
});

afterAll(async () => {
  await rm(baseDir, { recursive: true, force: true });
});

describe("DiagramPipeline (fixture mode via option)", () => {
  it("prepares diagrams for synchronous lookup, persists the manifest, and emits SVG pairs", async () => {
    const outDir = await mkdtemp(path.join(tmpdir(), "bmx-mermaid-out-"));
    const svgBus = createDiskCacheStore<Element>(
      MERMAID_CACHE_NAMESPACE,
      "test",
      baseDir,
    );
    const manifestBus = createDiskCacheStore<RegisteredDiagram>(
      MERMAID_MANIFEST_NAMESPACE,
      "test",
      baseDir,
    );
    await svgBus.ensureDir();
    await manifestBus.clear();

    const themes = new Map<string, MermaidPalette>([
      ["light", LIGHT_PALETTE],
      ["dark", DARK_PALETTE],
    ]);
    const pipeline = createPipeline(
      svgBus,
      manifestBus,
      themes,
      "test",
      undefined,
      fixtureConfig,
    );

    const code = "graph TD\n  Registry --> Assets";
    const stableId = getMermaidStableId(code);

    await pipeline.prepareDiagrams(new Map([[stableId, code]]));

    const diagram = pipeline.getDiagram(stableId);
    expect(diagram?.stableId).toBe(stableId);
    expect(diagram?.node.tagName).toBe("svg");
    expect(diagram?.assetHref).toMatch(
      new RegExp(`/_app/mermaid/${stableId}-.*\\.svg$`),
    );
    expect(diagram?.assetHrefDark).toMatch(
      new RegExp(`/_app/mermaid/${stableId}-.*-dark\\.svg$`),
    );

    // The manifest store (read by the render bridge in a fresh module) has it.
    expect(manifestBus.getSync(stableId)?.stableId).toBe(stableId);

    await pipeline.emitAssets(pathToFileURL(`${outDir}/`));
    const emitted = await readdir(path.join(outDir, "_app", "mermaid"));
    expect(emitted).toContain(path.basename(diagram!.assetHref));
    expect(emitted).toContain(path.basename(diagram!.assetHrefDark));

    const darkSvg = await readFile(
      path.join(outDir, "_app", "mermaid", path.basename(diagram!.assetHrefDark)),
      "utf-8",
    );
    expect(darkSvg).toContain("data-mermaid-standalone-background");

    await rm(outDir, { recursive: true, force: true });
  });
});

describe("injected render pipeline (caller-owned port, SPEC §4.7)", () => {
  it("invokes the caller's pipeline with the batch + themes and uses its SVGs", async () => {
    const svgBus = createDiskCacheStore<Element>(
      MERMAID_CACHE_NAMESPACE,
      "test-injected",
      baseDir,
    );
    const manifestBus = createDiskCacheStore<RegisteredDiagram>(
      MERMAID_MANIFEST_NAMESPACE,
      "test-injected",
      baseDir,
    );
    await svgBus.ensureDir();
    await manifestBus.clear();

    const seenBatches: Array<Array<{ id: string; code: string }>> = [];
    const render: MermaidRenderPipeline = async (diagrams, themes) => {
      seenBatches.push(diagrams);
      const results: Record<string, Map<string, string>> = {};
      for (const d of diagrams) {
        const perTheme = new Map<string, string>();
        for (const name of themes.keys()) {
          const id = `mermaid-${d.id}-${name}`;
          perTheme.set(
            name,
            `<svg id="${id}" viewBox="0 0 100 50" xmlns="http://www.w3.org/2000/svg"><style>#${id} .node text{fill:#111}</style><g class="node"><text>${name}</text></g></svg>`,
          );
        }
        results[d.id] = perTheme;
      }
      return { results, service: RenderService.CloudflareWorker };
    };

    const themes = new Map<string, MermaidPalette>([
      ["light", LIGHT_PALETTE],
      ["dark", DARK_PALETTE],
    ]);
    const pipeline = createPipeline(
      svgBus,
      manifestBus,
      themes,
      "test-injected",
      undefined,
      {
        render,
        fixture: false,
        batching: { chunkSize: 15, flushDebounceMs: 0, interChunkDelayMs: 0 },
        remoteCacheEnabled: false,
      },
    );

    const code = "graph LR\n  A --> B";
    const stableId = getMermaidStableId(code);
    await pipeline.prepareDiagrams(new Map([[stableId, code]]));

    // The caller's pipeline was invoked with exactly our diagram.
    expect(seenBatches).toHaveLength(1);
    expect(seenBatches[0]!.map((d) => d.id)).toEqual([stableId]);

    // Its SVG output was accepted and, because fixture:false, cached to disk.
    const diagram = pipeline.getDiagram(stableId);
    expect(diagram?.node.tagName).toBe("svg");
    expect(await svgBus.get(diagram!.cacheKey)).not.toBeNull();
  });
});

describe("resolveRemoteCacheBaseUrl (option, not env)", () => {
  it("uses the deployed site cache when enabled", () => {
    expect(resolveRemoteCacheBaseUrl("https://example.com/", true)).toBe(
      "https://example.com",
    );
  });

  it("returns null when the remote cache is disabled", () => {
    expect(resolveRemoteCacheBaseUrl("https://example.com/", false)).toBeNull();
  });

  it("returns null when no site is configured", () => {
    expect(resolveRemoteCacheBaseUrl(undefined, true)).toBeNull();
  });
});

describe("palette-aware cache keys", () => {
  const code = "graph TD\n  Palette --> Key";
  const stableId = getMermaidStableId(code);

  async function prepare(themes: Map<string, MermaidPalette>) {
    const svgBus = createDiskCacheStore<Element>(
      MERMAID_CACHE_NAMESPACE,
      "test-palette",
      baseDir,
    );
    const manifestBus = createDiskCacheStore<RegisteredDiagram>(
      MERMAID_MANIFEST_NAMESPACE,
      "test-palette",
      baseDir,
    );
    const pipeline = createPipeline(
      svgBus,
      manifestBus,
      themes,
      "test-palette",
      undefined,
      fixtureConfig,
    );
    await pipeline.prepareDiagrams(new Map([[stableId, code]]));
    return pipeline.getDiagram(stableId)!;
  }

  const themesWith = (light: MermaidPalette) =>
    new Map<string, MermaidPalette>([
      ["light", light],
      ["dark", DARK_PALETTE],
    ]);

  it("keeps the same key for the same palettes", async () => {
    const first = await prepare(themesWith({ ...LIGHT_PALETTE }));
    const second = await prepare(themesWith({ ...LIGHT_PALETTE }));
    expect(second.cacheKey).toBe(first.cacheKey);
  });

  it("changes the key and asset href when one colour changes", async () => {
    const first = await prepare(themesWith(LIGHT_PALETTE));
    const second = await prepare(
      themesWith({ ...LIGHT_PALETTE, primary: "#000000" }),
    );
    expect(second.cacheKey).not.toBe(first.cacheKey);
    expect(second.assetHref).not.toBe(first.assetHref);
  });

  it("ignores property order within a palette", async () => {
    const reordered = Object.fromEntries(
      Object.entries(LIGHT_PALETTE).reverse(),
    ) as unknown as MermaidPalette;
    const first = await prepare(themesWith(LIGHT_PALETTE));
    const second = await prepare(themesWith(reordered));
    expect(second.cacheKey).toBe(first.cacheKey);
  });

  it("changes the key when the theme order changes (first theme is the base)", async () => {
    const first = await prepare(themesWith(LIGHT_PALETTE));
    const second = await prepare(
      new Map([...themesWith(LIGHT_PALETTE)].reverse()),
    );
    expect(second.cacheKey).not.toBe(first.cacheKey);
  });
});

describe("rate-limit pause between chunks", () => {
  const diagrams = new Map(
    ["graph TD\n  A --> B", "graph TD\n  C --> D"].map(
      (code) => [getMermaidStableId(code), code] as const,
    ),
  );

  async function prepare(config: PipelineConfig, version: string) {
    const svgBus = createDiskCacheStore<Element>(
      MERMAID_CACHE_NAMESPACE,
      version,
      baseDir,
    );
    const manifestBus = createDiskCacheStore<RegisteredDiagram>(
      MERMAID_MANIFEST_NAMESPACE,
      version,
      baseDir,
    );
    const pipeline = createPipeline(
      svgBus,
      manifestBus,
      new Map([["light", LIGHT_PALETTE]]),
      version,
      undefined,
      config,
    );
    await pipeline.prepareDiagrams(diagrams);
  }

  it("is skipped for offline fixtures", async () => {
    await prepare(
      {
        ...fixtureConfig,
        batching: {
          chunkSize: 1,
          flushDebounceMs: 0,
          interChunkDelayMs: 60_000,
        },
      },
      "test-pause-fixture",
    );
  });

  it("still applies to an injected render pipeline", async () => {
    const calls: number[] = [];
    await prepare(
      {
        render: (batch, themes) => {
          calls.push(performance.now());
          return fixtureRenderPipeline(batch, themes);
        },
        fixture: false,
        batching: { chunkSize: 1, flushDebounceMs: 0, interChunkDelayMs: 200 },
        remoteCacheEnabled: false,
      },
      "test-pause-injected",
    );
    expect(calls).toHaveLength(2);
    expect(calls[1]! - calls[0]!).toBeGreaterThanOrEqual(180);
  });
});

describe("published SVGs reused as a remote cache by clean builds", () => {
  const code = "graph TD\n  Reuse --> Published";
  const stableId = getMermaidStableId(code);
  const themes = new Map<string, MermaidPalette>([
    ["light", LIGHT_PALETTE],
    ["dark", DARK_PALETTE],
  ]);

  /** Runs `count` builds; each starts cold and can only reuse the last publish. */
  async function buildGenerations(
    count: number,
    style: (id: string) => string,
  ) {
    let renders = 0;
    const render: MermaidRenderPipeline = async (diagrams, renderThemes) => {
      renders++;
      const results: Record<string, Map<string, string>> = {};
      for (const d of diagrams) {
        const perTheme = new Map<string, string>();
        for (const name of renderThemes.keys()) {
          const id = `mermaid-${d.id}-${name}`;
          perTheme.set(
            name,
            `<svg id="${id}" viewBox="0 0 100 50" xmlns="http://www.w3.org/2000/svg">${style(id)}<g class="node"><foreignObject width="80" height="40"><div xmlns="http://www.w3.org/1999/xhtml"><p>one<br/>two</p></div></foreignObject></g></svg>`,
          );
        }
        results[d.id] = perTheme;
      }
      return { results, service: RenderService.CloudflareWorker };
    };

    let published: { href: string; body: string } | null = null;
    vi.stubGlobal("fetch", async (url: string | URL) =>
      published && String(url).endsWith(published.href)
        ? new Response(published.body)
        : new Response(null, { status: 404 }),
    );

    const generations: Array<{ light: string; dark: string }> = [];
    try {
      for (let generation = 0; generation < count; generation++) {
        const dir = await mkdtemp(path.join(baseDir, "generation-"));
        const svgBus = createDiskCacheStore<Element>(
          MERMAID_CACHE_NAMESPACE,
          "test-reuse",
          dir,
        );
        const manifestBus = createDiskCacheStore<RegisteredDiagram>(
          MERMAID_MANIFEST_NAMESPACE,
          "test-reuse",
          dir,
        );
        await svgBus.ensureDir();
        await manifestBus.clear();
        const pipeline = createPipeline(
          svgBus,
          manifestBus,
          themes,
          "test-reuse",
          "https://example.test",
          {
            render,
            fixture: false,
            batching: {
              chunkSize: 15,
              flushDebounceMs: 0,
              interChunkDelayMs: 0,
            },
            remoteCacheEnabled: true,
          },
        );

        await pipeline.prepareDiagrams(new Map([[stableId, code]]));
        const diagram = pipeline.getDiagram(stableId)!;
        await pipeline.emitAssets(pathToFileURL(`${dir}/`));
        const read = (href: string) =>
          readFile(
            path.join(dir, "_app", "mermaid", path.basename(href)),
            "utf-8",
          );
        const light = await read(diagram.assetHref);
        const dark = await read(diagram.assetHrefDark);
        generations.push({ light, dark });
        published = { href: diagram.assetHref, body: light };
      }
    } finally {
      vi.unstubAllGlobals();
    }

    // Only the first build rendered; the rest reused the published asset.
    expect(renders).toBe(1);
    return generations;
  }

  const themedStyle = (id: string) =>
    `<style>#${id} .node p{fill:#111}</style>`;

  it("keeps one line break and identical bytes across generations", async () => {
    const generations = await buildGenerations(3, themedStyle);

    for (const { light, dark } of generations) {
      expect(light.match(/<br/g)).toHaveLength(1);
      expect(dark.match(/<br/g)).toHaveLength(1);
    }
    expect(generations[1]).toEqual(generations[0]);
    expect(generations[2]).toEqual(generations[0]);
  });

  it("emits well-formed self-closed breaks", async () => {
    const [{ light, dark }] = (await buildGenerations(1, themedStyle)) as [
      { light: string; dark: string },
    ];

    for (const svg of [light, dark]) {
      expect(svg).not.toContain("</br>");
      expect(svg).toContain("<br/>");
    }
  });

  it("does not accumulate style elements when the render has none", async () => {
    const generations = await buildGenerations(3, () => "");

    expect(generations[1]).toEqual(generations[0]);
    expect(generations[2]).toEqual(generations[0]);
  });
});
