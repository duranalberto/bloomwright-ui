/**
 * Button type contract for the <Button> primitive.
 *
 * The unions carry the DaisyUI `btn-` prefix so <Button> can apply a member
 * directly as a class, with no lookup table.
 *
 * - `ButtonVariant` includes `btn-outline` as a first-class variant alongside
 *   the DaisyUI semantic colors.
 * - `ButtonSize` covers `btn-xs … btn-lg`.
 */
export type ButtonVariant =
  | "btn-neutral"
  | "btn-primary"
  | "btn-secondary"
  | "btn-accent"
  | "btn-info"
  | "btn-success"
  | "btn-warning"
  | "btn-error"
  | "btn-ghost"
  | "btn-link"
  | "btn-outline";

export type ButtonSize = "btn-xs" | "btn-sm" | "btn-md" | "btn-lg";
