import "server-only";

import { createAccountHandler } from "../../../../server/api/account";

export const dynamic = "force-dynamic";
export const GET = createAccountHandler();
