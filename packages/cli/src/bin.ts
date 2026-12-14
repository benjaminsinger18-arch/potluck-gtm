import { main } from "./cli";

// Output piped into `head` and the like: stop quietly when the reader goes away.
process.stdout.on("error", (e: NodeJS.ErrnoException) => { if (e.code === "EPIPE") process.exit(0); throw e; });

main().catch((e: Error) => {
  process.stderr.write(`potluck: ${e.message}\n`);
  process.exit(1);
});
