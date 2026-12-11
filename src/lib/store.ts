import { mkdir, open, readFile, rename } from "node:fs/promises";
import path from "node:path";
import type { Outcome } from "./reservations";
import { createSeedData } from "./seed";
import type { StoreData } from "./types";

const DATA_DIR = process.env.TABLEFLOW_DATA_DIR
  ? path.resolve(process.env.TABLEFLOW_DATA_DIR)
  : path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "store.json");

let queue: Promise<unknown> = Promise.resolve();

/** Runs store work one at a time so a read-check-write can never interleave with another. */
function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function atomicWrite(data: StoreData): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  const tempFile = path.join(DATA_DIR, `store.${process.pid}.${Date.now()}.tmp`);
  const handle = await open(tempFile, "w");
  try {
    await handle.writeFile(`${JSON.stringify(data, null, 2)}\n`, "utf8");
    await handle.sync();
  } finally {
    await handle.close();
  }
  await rename(tempFile, DATA_FILE);
}

function isStoreData(value: unknown): value is StoreData {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as StoreData;
  return Array.isArray(record.tables) && Array.isArray(record.reservations);
}

async function readOrSeed(): Promise<StoreData> {
  try {
    const parsed: unknown = JSON.parse(await readFile(DATA_FILE, "utf8"));
    if (!isStoreData(parsed)) {
      throw new Error(`Store file ${DATA_FILE} has an unexpected shape`);
    }
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error("Failed to read reservation store", error);
      throw error;
    }
    const seeded = createSeedData();
    await atomicWrite(seeded);
    return seeded;
  }
}

export function readStore(): Promise<StoreData> {
  return enqueue(readOrSeed);
}

/** Reads, applies a pure change, and writes only when the change succeeded. */
export function transact<T>(work: (current: StoreData) => Outcome<T>): Promise<Outcome<T>> {
  return enqueue(async () => {
    const current = await readOrSeed();
    const outcome = work(current);
    if (outcome.ok && outcome.store !== current) {
      await atomicWrite(outcome.store);
    }
    return outcome;
  });
}
