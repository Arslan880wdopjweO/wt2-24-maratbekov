import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dataFile = process.env.ARTWORKS_DATA_FILE
  ? path.resolve(process.env.ARTWORKS_DATA_FILE)
  : fileURLToPath(new URL("../data/artworks.json", import.meta.url));

let writeQueue = Promise.resolve();

async function readAll() {
  await writeQueue;
  const contents = await readFile(dataFile, "utf8");
  return JSON.parse(contents);
}

function persist(records) {
  const write = writeQueue.then(() => writeFile(dataFile, `${JSON.stringify(records, null, 2)}\n`, "utf8"));
  writeQueue = write.catch(() => {});
  return write;
}

export async function findAll() {
  return readAll();
}

export async function findById(id) {
  const records = await readAll();
  return records.find((artwork) => artwork.id === id) ?? null;
}

export async function create(artwork) {
  const records = await readAll();
  records.push(artwork);
  await persist(records);
  return artwork;
}

export async function update(id, changes) {
  const records = await readAll();
  const index = records.findIndex((artwork) => artwork.id === id);
  if (index < 0) return null;
  records[index] = { ...records[index], ...changes };
  await persist(records);
  return records[index];
}

export async function remove(id) {
  const records = await readAll();
  const next = records.filter((artwork) => artwork.id !== id);
  if (next.length === records.length) return false;
  await persist(next);
  return true;
}
