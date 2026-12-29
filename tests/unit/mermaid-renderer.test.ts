import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Element } from "hast";
import { mermaidRenderer } from "../../src/mermaid/renderer-integration.ts";
import {
  clearPreparedMermaidDiagrams,
  getMermaidStableId,
  renderMermaidFenceHtml,
  setPreparedMermaidDiagrams,
  type RegisteredDiagram,
} from "../../src/mermaid/index.ts";
import { serializeMermaidNode } from "../../src/mermaid/fence-html.ts";
import { DARK_PALETTE, LIGHT_PALETTE } from "../../src/mermaid/palette.ts";
import { fixtureRenderPipeline } from "../../src/mermaid/renderers.ts";
import type {
  MermaidPalette,
  MermaidRenderPipeline,
} from "../../src/mermaid/types.ts";
import type {
  CacheStoreFactory,
  DiagramCacheStore,
} from "../../src/shared/cache.ts";

afterEach(() => clearPreparedMermaidDiagrams());

function fixtureDiagram(stableId: string): RegisteredDiagram {
  const node: Element = {
    type: "element",
    tagName: "svg",
    properties: { id: "x", viewBox: "0 0 10 10" },
    children: [],
  };
  return {
    node,
    stableId,
    cacheKey: `c-${stableId}`,
    assetHref: `/_app/mermaid/${stableId}.svg`,
    assetHrefDark: `/_app/mermaid/${stableId}-dark.svg`,
  };
}

describe("mermaidRenderer integration (bloomwright-ui owns SVG creation)", () => {
  it("is a named Astro integration owning the mermaid build hooks", () => {
    const integration = mermaidRenderer();
    expect(integration.name).toBe("bloomwright-mermaid-renderer");
    expect(integration.hooks["astro:build:start"]).toBeTypeOf("function");
    expect(integration.hooks["astro:build:generated"]).toBeTypeOf("function");
    expect(integration.hooks["astro:build:done"]).toBeTypeOf("function");
    // It renders/emits; it must NOT augment the Markdown processor (mdx does).
    expect(integration.hooks["astro:config:setup"]).toBeUndefined();
  });
});

describe("renderMermaidFenceHtml (the .md path bloomwright-mdx calls)", () => {
  const code = "graph TD\n  A --> B";

  it("serializes a prepared diagram to container HTML with inline SVG", () => {
    const id = getMermaidStableId(code);
    setPreparedMermaidDiagrams(new Map([[id, fixtureDiagram(id)]]));

    const html = renderMermaidFenceHtml(code);
    expect(html).toContain('class="mermaid-diagram-container"');
    expect(html).toContain('class="mermaid-diagram-image"');
    expect(html).toContain("<svg");
    expect(html).toContain("/_app/mermaid/");
  });

  it("serializes a label line break as one break in the inline SVG", () => {
    const id = getMermaidStableId(code);
    const diagram = fixtureDiagram(id);
    diagram.node.children = [
      {
        type: "element",
        tagName: "foreignObject",
        properties: {},
        children: [
          { type: "element", tagName: "br", properties: {}, children: [] },
        ],
      },
    ];
    setPreparedMermaidDiagrams(new Map([[id, diagram]]));

    for (const html of [
      renderMermaidFenceHtml(code),
      serializeMermaidNode(diagram).svgHtml!,
    ]) {
      expect(html).not.toContain("</br>");
      expect(html.match(/<br/g)).toHaveLength(1);
      expect(html).toContain("<br/>");
    }
  });

  it("throws loudly when the diagram was never prepared", () => {
    expect(() => renderMermaidFenceHtml("graph ZZ\n  X --> Y")).toThrow(
      /was not prepared/,
    );
  });
});

/** In-memory cache factory whose contents survive across integration runs. */
function memoryCacheFactory(): CacheStoreFactory {
  const buckets = new Map<string, Map<string, unknown>>();
  return <T>(namespace: string, version: string): DiagramCacheStore<T> => {
    const bucket = buckets.get(namespace) ?? new Map<string, unknown>();
    buckets.set(namespace, bucket);
    return {
      namespace,
      version,
      get: async (key) => (bucket.get(key) as T) ?? null,
      getSync: (key) => (bucket.get(key) as T) ?? null,
      set: async (key, value) => void bucket.set(key, value),
      clear: async () => bucket.clear(),
      readAllSync: () => Array.from(bucket.values()) as T[],
      ensureDir: async () => {},
    };
  };
}

describe("mermaidRenderer durable cache invalidation", () => {
  let sourceDir: string;

  beforeAll(async () => {
    sourceDir = await mkdtemp(path.join(tmpdir(), "bmx-mermaid-src-"));
    await writeFile(
      path.join(sourceDir, "page.md"),
      "```mermaid\ngraph TD\n  Cache --> Bust\n```\n",
    );
  });

  afterAll(async () => {
    await rm(sourceDir, { recursive: true, force: true });
  });

  function harness() {
    const cache = memoryCacheFactory();
    let renders = 0;
    const render: MermaidRenderPipeline = (diagrams, themes) => {
      renders++;
      return fixtureRenderPipeline(diagrams, themes);
    };

    async function build(light: MermaidPalette, cacheVersion?: string) {
      const integration = mermaidRenderer({
        render,
        cache,
        ...(cacheVersion ? { cacheVersion } : {}),
        remoteCache: false,
        themes: new Map([
          ["light", light],
          ["dark", DARK_PALETTE],
        ]),
        batching: { flushDebounceMs: 0 },
        sources: {
          include: [`${sourceDir.replaceAll("\\", "/")}/*.md`],
          ignore: [],
        },
      });
      const start = integration.hooks["astro:build:start"]!;
      const logger = { info() {}, warn() {} };
      await start({ logger } as unknown as Parameters<typeof start>[0]);
      return renders;
    }

    return build;
  }

  it("does not render an unchanged diagram again", async () => {
    const build = harness();
    expect(await build(LIGHT_PALETTE)).toBe(1);
    expect(await build(LIGHT_PALETTE)).toBe(1);
  });

  it("renders again when a palette changes", async () => {
    const build = harness();
    expect(await build(LIGHT_PALETTE)).toBe(1);
    expect(await build({ ...LIGHT_PALETTE, primary: "#000000" })).toBe(2);
  });

  it("renders again when cacheVersion changes", async () => {
    const build = harness();
    expect(await build(LIGHT_PALETTE, "a")).toBe(1);
    expect(await build(LIGHT_PALETTE, "b")).toBe(2);
  });
});
