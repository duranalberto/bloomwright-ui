/**
 * constants.ts
 *
 * Build-time constants shared across the mermaid integration.
 *
 * ## RENDERER_VERSION
 * Part of every cache key, together with the palettes, any `cacheVersion`
 * option and the diagram source. Bump it when theme generation (theme.ts) or
 * SVG post-processing (transform.ts, hast.ts) would produce different output
 * for the same input; otherwise the cache serves stale SVGs. Changes in the
 * caller's renderer belong in `cacheVersion`.
 */
export const RENDERER_VERSION = "v4.11";

/** Name of the on-disk SVG cache subfolder. */
export const DEFAULT_MERMAID_CACHE_SUBDIR = "mermaid-cache";

/** Name of the per-build prepared-diagram manifest subfolder. */
export const DEFAULT_MERMAID_MANIFEST_SUBDIR = "mermaid-manifest";

/**
 * Default debounce window (ms) before the collected diagrams are flushed to the
 * render pipeline, so one batch covers the whole build.
 */
export const FLUSH_DEBOUNCE_MS = 800;

/** Default maximum number of diagrams per call to the render pipeline. */
export const CHUNK_SIZE = 15;

/**
 * Default pause (ms) between calls when a batch spans several chunks, for
 * rate-limited renderers. Skipped for fixtures; a local renderer can set 0.
 */
export const INTER_CHUNK_DELAY_MS = 22_000;
