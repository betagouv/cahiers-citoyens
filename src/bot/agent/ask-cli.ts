import { nodeAskRuntime, runAskCli } from "./ask-command";

process.exitCode = await runAskCli(
  process.argv.slice(2),
  process.env,
  nodeAskRuntime(),
);
