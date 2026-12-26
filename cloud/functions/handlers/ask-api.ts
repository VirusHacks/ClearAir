import { ASK_MAX_BODY_BYTES } from "../../../lib/ask/config";
import { askRoutes } from "../app/ask";
import { lambdaHandler } from "../app/http";
import { contextFromEnv } from "./factory";

/** Ask ClearAir: its own function, so its longer timeout, larger body limit and Bedrock access stay off the public reads. */
export const handler = lambdaHandler(askRoutes, () => contextFromEnv(), { maxBodyBytes: ASK_MAX_BODY_BYTES });
