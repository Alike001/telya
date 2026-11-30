export type SavedChat = { readonly id: string; readonly title: string; readonly updatedAt: string };
export type SavedMessage = {
  readonly id: string;
  readonly role: "user" | "assistant";
  readonly content: string;
  readonly paymentId: string | null;
  readonly link: { readonly label: string; readonly href: string } | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const record = (value: unknown) => value && typeof value === "object" && !Array.isArray(value)
  ? value as Record<string, unknown> : null;

export function parseLink(value: unknown): SavedMessage["link"] {
  const link = record(value);
  return typeof link?.label === "string" && typeof link.href === "string" && /^(?:#[a-z-]+|\/[a-z0-9/-]*)$/.test(link.href)
    ? { label: link.label, href: link.href } : null;
}

export function parseSavedChats(value: unknown): readonly SavedChat[] | null {
  const list = record(value)?.conversations;
  if (!Array.isArray(list)) return null;
  return list.flatMap((item): SavedChat[] => {
    const chat = record(item);
    return chat && typeof chat.id === "string" && UUID.test(chat.id) && typeof chat.updatedAt === "string"
      ? [{ id: chat.id, title: typeof chat.title === "string" && chat.title.trim() ? chat.title : "Untitled chat", updatedAt: chat.updatedAt }]
      : [];
  });
}

export function parseSavedMessages(value: unknown): readonly SavedMessage[] | null {
  const list = record(value)?.messages;
  if (!Array.isArray(list)) return null;
  return list.flatMap((item): SavedMessage[] => {
    const message = record(item);
    if (!message || typeof message.id !== "string" || typeof message.content !== "string" ||
        (message.role !== "user" && message.role !== "assistant")) return [];
    const extra = record(message.structuredIntent);
    return [{
      id: message.id, role: message.role, content: message.content,
      paymentId: extra?.status === "review" && typeof extra.paymentId === "string" && UUID.test(extra.paymentId) ? extra.paymentId : null,
      link: parseLink(extra?.link),
    }];
  });
}

export function matchChats(chats: readonly SavedChat[], query: string): readonly SavedChat[] {
  const words = query.trim().toLowerCase();
  return words ? chats.filter((chat) => chat.title.toLowerCase().includes(words)) : chats;
}
