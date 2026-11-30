import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ConversationalHome, greeting } from "./conversational-home";

describe("conversation financial boundary", () => {
  it("shows no invented balance and no local payment success on first render", () => {
    const html = renderToStaticMarkup(<ConversationalHome />);
    // Signed out or unconfigured: say so, and never show an amount.
    expect(html).toMatch(/Unavailable|Sign in to see your money/);
    expect(html).not.toMatch(/\d[\d.,]*\s*USDC/);
    expect(html).not.toContain("$0.00");
    expect(html).not.toContain("Delivered");
    expect(html).not.toContain("submitted!");
  });
});

it("greets by the person's own clock", () => {
  expect([2, 9, 14, 21].map(greeting)).toEqual(["Good evening", "Good morning", "Good afternoon", "Good evening"]);
});
