import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");

function open() {
  fs.mkdirSync(path.join(DATA_DIR, "uploads"), { recursive: true });
  const sqlite = new Database(path.join(DATA_DIR, "tether.db"));
  sqlite.pragma("busy_timeout = 5000"); // set duluan supaya pragma berikutnya ikut menunggu lock
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  return drizzle(sqlite, { schema });
}

type DB = ReturnType<typeof open>;
const g = globalThis as unknown as { __tetherDb?: DB };
const real = () => g.__tetherDb ?? (g.__tetherDb = open());

/**
 * Koneksi dibuka saat pertama dipakai, bukan saat di-import.
 * `next build` meng-import route di beberapa worker paralel; membuka SQLite di sana
 * memicu "database is locked" secara acak.
 */
export const db = new Proxy({} as DB, {
  get(_, prop) {
    const d = real();
    const v = Reflect.get(d, prop, d);
    return typeof v === "function" ? v.bind(d) : v;
  },
});

export function runMigrations() {
  const folder = process.env.MIGRATIONS_DIR || path.join(process.cwd(), "src/db/migrations");
  migrate(db, { migrationsFolder: folder });
  db.insert(schema.settings).values({ id: 1 }).onConflictDoNothing().run();
}
