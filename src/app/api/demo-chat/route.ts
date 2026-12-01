import "server-only";

import { createDemoChatHandler } from "../../../server/demo-chat";
import { generateReply } from "../../../../server/ai/reply";

export const dynamic = "force-dynamic";
export const maxDuration = 20;
export const POST = createDemoChatHandler(generateReply);
