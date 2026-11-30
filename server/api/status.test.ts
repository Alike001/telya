import { expect, it, vi } from "vitest";
import { createStatusHandler } from "./status.ts";

it("reports failures without details and shares one check per minute", async () => {
  let time = 0;
  const good = vi.fn(async () => true);
  const handler = createStatusHandler({ good, bad: async () => { throw new Error("secret-url"); } }, () => time);
  const body = await (await handler()).json();
  expect(body.checks).toMatchObject([{ id: "good", ok: true }, { id: "bad", ok: false }]);
  expect(JSON.stringify(body)).not.toContain("secret-url");
  await handler();
  expect(good).toHaveBeenCalledOnce();
  time = 61_000;
  await handler();
  expect(good).toHaveBeenCalledTimes(2);
});
