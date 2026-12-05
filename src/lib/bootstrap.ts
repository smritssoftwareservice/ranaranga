import { ensureDatabaseReady, registerSeedRunner } from "./db";
import { seedDatabase } from "../../db/seed";

registerSeedRunner(seedDatabase);

export async function initQuickEstateDb(): Promise<void> {
  await ensureDatabaseReady();
}
