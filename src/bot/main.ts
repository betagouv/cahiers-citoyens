import { nodeRuntime, runBotJob } from "./bot-job";
import { scrubEnv } from "./bot-env";

scrubEnv(process.env);
process.exitCode = await runBotJob(process.env, nodeRuntime());
