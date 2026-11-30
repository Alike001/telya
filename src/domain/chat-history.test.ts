import { expect, it } from "vitest";
import { matchChats, parseLink, parseSavedChats, parseSavedMessages } from "./chat-history";

const id = "506ddb14-f5c9-4302-ac42-62a5fdd63abf";

it("keeps only well-formed chats", () => {
  expect(parseSavedChats({ conversations: [{ id, title: "Pay Ada", updatedAt: "x" }, { id: "bad" }, { id, title: null, updatedAt: "y" }] }))
    .toEqual([{ id, title: "Pay Ada", updatedAt: "x" }, { id, title: "Untitled chat", updatedAt: "y" }]);
  expect(parseSavedChats({})).toBeNull();
});

it("links a saved review to its payment without restoring an approve button", () => {
  const [message] = parseSavedMessages({ messages: [{ id: "m", role: "assistant", content: "c", structuredIntent: { status: "review", paymentId: id } }] })!;
  expect(message).toMatchObject({ paymentId: id, link: null });
});

it("accepts only links inside the app", () => {
  expect(parseLink({ label: "a", href: "#activity" })).not.toBeNull();
  for (const href of ["https://x.example", "//x.example", "javascript:alert(1)"]) expect(parseLink({ label: "a", href })).toBeNull();
});

it("searches titles", () => {
  expect(matchChats([{ id, title: "Pay Ada", updatedAt: "" }], "ada")).toHaveLength(1);
  expect(matchChats([{ id, title: "Pay Ada", updatedAt: "" }], "bob")).toHaveLength(0);
});
