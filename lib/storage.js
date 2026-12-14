import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
export const historyPath = path.resolve(moduleDir, "../data/history.json");
let writeQueue = Promise.resolve();

export class CorruptHistoryError extends Error {
  constructor(message = "History file is not valid JSON") {
    super(message);
    this.name = "CorruptHistoryError";
  }
}

export async function ensureHistoryFile() {
  await mkdir(path.dirname(historyPath), { recursive: true });
  try {
    await readFile(historyPath, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    await writeFile(historyPath, "[]\n", "utf8");
  }
}

export async function readHistory() {
  let text;
  try {
    text = await readFile(historyPath, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  let history;
  try {
    history = JSON.parse(text);
  } catch {
    throw new CorruptHistoryError();
  }
  if (!Array.isArray(history)) throw new CorruptHistoryError("History root must be an array");
  return history;
}

function enqueueWrite(operation) {
  writeQueue = writeQueue.then(operation, operation);
  return writeQueue;
}

async function writeHistory(history) {
  await mkdir(path.dirname(historyPath), { recursive: true });
  await writeFile(historyPath, JSON.stringify(history, null, 2) + "\n", "utf8");
}

export function appendHistory({ input, result, createdAt = new Date().toISOString() }) {
  return enqueueWrite(async () => {
    const history = await readHistory();
    const record = { id: randomUUID(), input, result, createdAt };
    history.push(record);
    await writeHistory(history);
    return record;
  });
}

export function syncSeedPersonalElement(personalElement) {
  return enqueueWrite(async () => {
    let history;
    try {
      history = await readHistory();
    } catch (error) {
      if (error instanceof CorruptHistoryError) {
        console.error("History is corrupted; the seed personal element was not updated.");
        return;
      }
      throw error;
    }
    const seedIndex = history.findIndex((record) => record.id === "seed-variant-24");
    if (seedIndex === -1) return;
    history[seedIndex] = { ...history[seedIndex], personalElement };
    await writeHistory(history);
  });
}

export function clearHistory() {
  return enqueueWrite(async () => {
    await writeHistory([]);
  });
}
