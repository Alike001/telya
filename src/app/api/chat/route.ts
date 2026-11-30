import "server-only";

import { createChatHandler } from "../../../../server/api/chat";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
export const POST = createChatHandler();
