import { describe, it, expect } from "vitest";
import type { Icon } from "../../src/index.ts";

/** Baseline smoke test: the barrel exposes its type contracts. */
describe("bloomwright-ui baseline", () => {
  it("exposes the Icon type contract from the barrel", () => {
    const icon: Icon = { text: "", viewBox: "0 0 24 24", content: "<path/>" };
    expect(icon.viewBox).toBe("0 0 24 24");
  });
});
