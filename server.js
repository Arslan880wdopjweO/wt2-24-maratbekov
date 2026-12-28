import app from "./app.js";
import { closePool } from "./models/db.js";

const server = app.listen(process.env.PORT || 3000, () => {
  console.log(`Museum catalog listening on port ${process.env.PORT || 3000}`);
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received; closing the HTTP server and PostgreSQL pool.`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
