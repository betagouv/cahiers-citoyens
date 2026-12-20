import { runAdminAccount } from "../src/lib/admin/admin-account-command";

process.exit(
  await runAdminAccount(process.argv.slice(2), process.env, (text) =>
    console.log(text),
  ),
);
