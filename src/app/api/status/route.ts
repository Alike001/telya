import "server-only";

import { createStatusHandler } from "../../../../server/api/status";

export const dynamic = "force-dynamic";
export const GET = createStatusHandler();
