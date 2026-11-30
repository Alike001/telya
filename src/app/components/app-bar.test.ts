import { expect, it } from "vitest";
import { VIEWS } from "./app-bar";
import { viewFromHash } from "./use-hash-view";

it("links every tab to the view it names, and falls back to paying", () => {
  for (const item of VIEWS) expect(viewFromHash(`#${item.view}`)).toBe(item.view);
  expect(viewFromHash("#unknown")).toBe("composer");
});
