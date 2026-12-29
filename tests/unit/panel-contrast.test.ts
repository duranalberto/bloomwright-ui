import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DARK_PALETTE, LIGHT_PALETTE } from "../../src/mermaid/palette.ts";
import { contrastRatio, hexToRgb, type Rgb } from "./contrast.ts";

const css = readFileSync(
  new URL("../../src/styles/primitive/_panel.css", import.meta.url),
  "utf-8",
);

/** base-content percentage of the rule's own text colour. */
function textAlpha(selector: string): number {
  const rule = new RegExp(`^\\${selector} \\{([^}]*)\\}`, "m").exec(css)?.[1];
  const percent =
    /^\s*color:\s*color-mix\(in oklab, var\(--color-base-content\) (\d+)%/m.exec(
      rule ?? "",
    )?.[1];
  if (!percent) throw new Error(`No base-content text colour for ${selector}`);
  return Number(percent) / 100;
}

const blend = (fg: Rgb, bg: Rgb, alpha: number): Rgb =>
  fg.map((channel, i) => channel * alpha + bg[i]! * (1 - alpha)) as Rgb;

describe.each([".ui-panel-title", ".ui-panel-action"])(
  "%s text contrast",
  (selector) => {
    it.each([
      ["light", LIGHT_PALETTE],
      ["dark", DARK_PALETTE],
    ])("is at least 4.5:1 on the %s surfaces", (_name, palette) => {
      for (const surface of [palette.base100, palette.base200]) {
        const background = hexToRgb(surface);
        const text = blend(
          hexToRgb(palette.baseContent),
          background,
          textAlpha(selector),
        );
        expect(contrastRatio(text, background)).toBeGreaterThanOrEqual(4.5);
      }
    });
  },
);
