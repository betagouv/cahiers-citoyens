import { nodeRuntime, runBotJob } from "./bot-job";

process.exitCode = await runBotJob(process.env, nodeRuntime());
