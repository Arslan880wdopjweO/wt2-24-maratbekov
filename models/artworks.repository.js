import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dataFile = process.env.ARTWORKS_DATA_FILE
  ? path.resolve(process.env.ARTWORKS_DATA_FILE)
  : fileURLToPath(new URL("../data/artworks.json", import.meta.url));

let writeQueue = Promise.resolve();

async function readCurrent() {
  const contents = await readFile(dataFile, "utf8");
  return JSON.parse(contents);
}

async function readAll() {
  await writeQueue;
  return readCurrent();
}

function mutateRecords(change) {
  const operation = writeQueue.then(async () => {
    const records = await readCurrent();
    const { result, shouldWrite = true } = change(records);
    if (shouldWrite) {
      await writeFile(dataFile, `${JSON.stringify(records, null, 2)}\n`, "utf8");
    }
    return result;
  });
  writeQueue = operation.catch(() => {});
  return operation;
}

export async function findAll() {
  return readAll();
}

export async function findById(id) {
  const records = await readAll();
  return records.find((artwork) => artwork.id === id) ?? null;
}

export function create(artwork) {
  return mutateRecords((records) => {
    records.push(artwork);
    return { result: artwork };
  });
}

export function update(id, changes) {
  return mutateRecords((records) => {
    const index = records.findIndex((artwork) => artwork.id === id);
    if (index < 0) return { result: null, shouldWrite: false };
    records[index] = { ...records[index], ...changes };
    return { result: records[index] };
  });
}

export function remove(id) {
  return mutateRecords((records) => {
    const index = records.findIndex((artwork) => artwork.id === id);
    if (index < 0) return { result: false, shouldWrite: false };
    records.splice(index, 1);
    return { result: true };
  });
}
