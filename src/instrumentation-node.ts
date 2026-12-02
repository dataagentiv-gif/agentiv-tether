import { runMigrations } from "./db/client";
import { startWorker } from "./worker/loop";

runMigrations();
startWorker();
