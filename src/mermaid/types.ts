/**
 * types.ts
 *
 * All type definitions for the mermaid integration.
 * Consolidates palette types, renderer contracts, and result shapes.
 */

export interface MermaidPalette {
  // ── Core surfaces (must be hex — Mermaid only accepts hex) ──────────────
  base100: string;
  base200: string;
  base300: string;
  baseContent: string;

  // ── Brand colors ────────────────────────────────────────────────────────
  primary: string;
  primaryContent: string;
  secondary: string;
  secondaryContent: string;
  accent: string;
  accentContent: string;
  neutral: string;
  neutralContent: string;

  // ── Semantic colors ─────────────────────────────────────────────────────
  info: string;
  success: string;
  warning: string;
  error: string;

  // ── Border tones ────────────────────────────────────────────────────────
  border: string;
  mutedBorder: string;

  // ── Subtle surfaces (used for clusters, labels, notes) ──────────────────
  subtleSurface: string;
  subtleSurface2: string;

  // ── Gantt semantic overrides ─────────────────────────────────────────────
  ganttActiveTaskBkg: string;
  ganttActiveTaskBorder: string;
  ganttDoneTaskBkg: string;
  ganttDoneTaskBorder: string;
  ganttCritBkg: string;
  ganttCritBorder: string;
  ganttExcludeBkg: string;
  ganttGridColor: string;
  ganttTodayLineColor: string;

  // ── Mode flag & typography ───────────────────────────────────────────────
  darkMode: boolean;
  fontFamily: string;
  fontSize: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Render service discriminated union
//
// Names the shape of the SVGs a pipeline returns, which selects the transform.
//
// Using a const enum-style object + union type keeps exhaustiveness checks
// working without needing a TypeScript enum (which Vite/ESM handles poorly).
// ─────────────────────────────────────────────────────────────────────────────

export const RenderService = {
  /**
   * One SVG per theme per diagram, CSS scoped to a per-render id. Any renderer
   * producing that shape uses this value, whether or not it is a Worker.
   */
  CloudflareWorker: "Cloudflare Worker",
  /** SVGs with a fixed `mermaid-svg` root id, as the mermaid.ink API returns. */
  MermaidInk: "mermaid.ink",
  /** All providers failed — placeholder SVGs were substituted. */
  FailurePlaceholder: "failure-placeholders",
  /** Resolved from disk or memory cache — original service is irrelevant. */
  Cache: "cache",
} as const;

export type RenderService = (typeof RenderService)[keyof typeof RenderService];

export interface RenderResult {
  /** Results: Map<DiagramId, Map<ThemeName, SvgContent>> */
  results: Record<string, Map<string, string>>;
  /** Which rendering backend produced these results. */
  service: RenderService;
}

/**
 * Contract every renderer must implement.
 * A renderer receives a batch of diagrams and a theme map,
 * and returns a full RenderResult including service identity.
 */
export interface MermaidRenderer {
  name: string;
  render(
    diagrams: Array<{ id: string; code: string }>,
    themes: Map<string, MermaidPalette>,
  ): Promise<RenderResult>;
  isEnabled(): boolean;
}

/**
 * The caller-owned render port, passed as `mermaidRenderer({ render })`. It
 * receives a batch of diagrams plus the theme palettes and returns one SVG per
 * theme per diagram. bloomwright-ui itself only invokes its built-in
 * `fixtureRenderPipeline` (dev/tests).
 */
export type MermaidRenderPipeline = (
  diagrams: Array<{ id: string; code: string }>,
  themes: Map<string, MermaidPalette>,
) => Promise<RenderResult>;

// ─────────────────────────────────────────────────────────────────────────────
// Batching is an integration option. Renderer endpoints and credentials live in
// the caller's `MermaidRenderPipeline`; the library holds no service config.
// ─────────────────────────────────────────────────────────────────────────────

/** Fully-resolved batching/rate-limit tuning (defaults from constants.ts). */
export interface MermaidBatchingConfig {
  chunkSize: number;
  flushDebounceMs: number;
  interChunkDelayMs: number;
}
