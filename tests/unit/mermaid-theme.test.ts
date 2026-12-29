import { describe, expect, it } from "vitest";
import { DARK_PALETTE, LIGHT_PALETTE } from "../../src/mermaid/palette.ts";
import { generateMermaidTheme } from "../../src/mermaid/theme.ts";
import { contrastRatio, hexToRgb } from "./contrast.ts";

describe.each([
  ["light", LIGHT_PALETTE],
  ["dark", DARK_PALETTE],
])("generateMermaidTheme label contrast (%s)", (_name, palette) => {
  const theme = generateMermaidTheme(palette);
  const ratio = (token: string, background: string) =>
    contrastRatio(hexToRgb(String(theme[token])), hexToRgb(background));

  it("keeps labels outside nodes readable on the page surfaces", () => {
    expect(ratio("primaryTextColor", palette.base100)).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(ratio("primaryTextColor", palette.base200)).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it.each([
    "quadrant1TextFill",
    "quadrant2TextFill",
    "quadrant3TextFill",
    "quadrant4TextFill",
    "quadrantPointTextFill",
  ])("keeps %s readable on the primary-derived quadrants", (token) => {
    expect(ratio(token, palette.primary)).toBeGreaterThanOrEqual(4.5);
  });
});
