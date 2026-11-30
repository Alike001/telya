import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LandingPage, VERIFIED_EVIDENCE } from "./landing-page";

describe("landing page honesty", () => {
  const html = renderToStaticMarkup(<LandingPage signInConfigured={false} />);

  it("labels the example and does not present the closed route as available", () => {
    expect(html).toContain("Illustration. Not a live payment.");
    expect(html).toContain("Not available yet");
    expect(html).toContain("Sign-in is not configured");
  });

  it("links proof only to complete public transaction hashes", () => {
    for (const item of VERIFIED_EVIDENCE) for (const link of item.links) {
      expect(link.href).toMatch(/\/tx\/(?:0x)?[0-9a-f]{64}$/);
    }
  });
});
