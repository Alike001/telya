import { expect, it } from "vitest";
import { createEndOfSpeech } from "./listen";
import { parsePreferences, DEFAULT_PREFERENCES } from "../app/components/preferences";

it("ends a turn after a pause, not between words", () => {
  const judge = createEndOfSpeech();
  expect(judge(0.1, 100)).toBe("listening");
  expect(judge(0, 900)).toBe("listening");
  expect(judge(0.1, 1_200)).toBe("listening");
  expect(judge(0, 2_600)).toBe("finished");
});

it("gives up when nobody speaks and caps a long turn", () => {
  const silent = createEndOfSpeech();
  expect(silent(0.001, 8_000)).toBe("listening");
  expect(silent(0.001, 9_100)).toBe("nothing");
  const long = createEndOfSpeech();
  for (let at = 0; at <= 25_000; at += 500) long(0.2, at);
  expect(long(0.2, 25_100)).toBe("finished");
});

it("ignores damaged preferences", () => {
  expect(parsePreferences("{")).toEqual(DEFAULT_PREFERENCES);
  expect(parsePreferences(JSON.stringify({ rate: 99, hideBalances: "yes" }))).toEqual(DEFAULT_PREFERENCES);
  expect(parsePreferences(JSON.stringify({ rate: 1.2, speakFirst: false }))).toMatchObject({ rate: 1.2, speakFirst: false });
});
