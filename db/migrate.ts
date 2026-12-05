import { runMigrations, getDbEngineInfo } from "../src/lib/db";

async function main() {
  console.log("Running QuickEstate PostgreSQL migrations...", getDbEngineInfo());
  await runMigrations();
  console.log("Migration 001_init.sql applied successfully.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
