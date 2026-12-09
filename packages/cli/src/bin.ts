import { main } from "./cli";

main().catch((e: Error) => {
  process.stderr.write(`potluck: ${e.message}\n`);
  process.exit(1);
});
