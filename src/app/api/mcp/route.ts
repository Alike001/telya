import "server-only";

import { createMcpHandler } from "../../../server/mcp";
import { handleStellarRelayerRequest } from "../stellar/relayer/handler";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const handle = createMcpHandler({ relay: handleStellarRelayerRequest });
export { handle as GET, handle as POST, handle as OPTIONS, handle as DELETE };
