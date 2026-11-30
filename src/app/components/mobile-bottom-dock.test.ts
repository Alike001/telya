import { describe, expect, it } from "vitest";

import { DOCK_TABS } from "./mobile-bottom-dock";
import { viewFromHash } from "./use-hash-view";

describe("mobile bottom dock", () => {
  it("links every tab to the workspace view it names", () => {
    for (const tab of DOCK_TABS) expect(viewFromHash(tab.href)).toBe(tab.id);
    expect(new Set(DOCK_TABS.map((tab) => tab.id)).size).toBe(4);
  });

  it("opens payment for an unknown hash", () => {
    expect(viewFromHash("#unknown")).toBe("composer");
    expect(viewFromHash("")).toBe("composer");
  });
});
