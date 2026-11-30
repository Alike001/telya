import { getDefaultAutoSelectFamilyAttemptTimeout, setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";

// Give slow but healthy links time to reach Stellar, Circle, Base and Neon.
if (getDefaultAutoSelectFamilyAttemptTimeout() < 2_500) setDefaultAutoSelectFamilyAttemptTimeout(2_500);
