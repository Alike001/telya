import "server-only";

import { createAuthMethodsHandler } from "../../../../server/api/auth-methods";

export const dynamic = "force-dynamic";
export const GET = createAuthMethodsHandler();
