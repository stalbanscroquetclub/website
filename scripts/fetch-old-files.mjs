// One-off: download every photo and document still hosted by the old Wix site,
// save them in this project, and point the pages at the local copies.
// Run with:  npm run fetch-old-files
// Safe to run more than once – files already downloaded are skipped.

import { readdir, readFile, writeFile, mkdir, stat } from "node:fs/promises";
import path from "node:path";

const SRC = "src";
const IMG_DIR = "src/images/archive";
const FILE_DIR = "src/files";
const MAX = 1600; // longest side of downloaded photos, in pixels

const IMG_RE = /https:\/\/static\.wixstatic\.com\/media\/([0-9a-f]{6}_[0-9a-f]{20,40}[A-Za-z0-9_~]*?\.(?:jpe?g|png|gif|webp))/gi;
const FILE_RE = /https:\/\/www\.stalbanscroquet\.co\.uk\/_files\/ugd\/([0-9a-f]{6}_[0-9a-f]{32}\.(?:pdf|docx?|xlsx?))(?:\?[^)\s"']*)?/gi;

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (/\.(md|yaml|yml|njk)$/.test(e.name)) yield p;
  }
}

const exists = (p) => stat(p).then(() => true, () => false);

async function download(url, dest) {
  if (await exists(dest)) return true;
  const res = await fetch(url);
  if (!res.ok) { console.warn(`  ✗ ${res.status} ${url}`); return false; }
  await writeFile(dest, Buffer.from(await res.arrayBuffer()));
  return true;
}

await mkdir(IMG_DIR, { recursive: true });
await mkdir(FILE_DIR, { recursive: true });
let changedFiles = 0, got = 0, failed = 0;

for await (const file of walk(SRC)) {
  let text = await readFile(file, "utf8");
  const before = text;

  for (const [full, name] of [...text.matchAll(IMG_RE)]) {
    const local = name.replace(/~mv2.*?(\.\w+)$/, "$1").replace(/(_[0-9a-f]{32})[0-9a-f]+/, "$1").toLowerCase();
    // Ask Wix for a resized copy so phone photos aren't several megabytes
    const ok = await download(`https://static.wixstatic.com/media/${name}/v1/fit/w_${MAX},h_${MAX},q_85/${name}`, path.join(IMG_DIR, local))
      || await download(full, path.join(IMG_DIR, local));
    if (ok) { text = text.split(full).join(`/images/archive/${local}`); got++; } else failed++;
  }
  for (const [full, name] of [...text.matchAll(FILE_RE)]) {
    const ok = await download(full, path.join(FILE_DIR, name));
    if (ok) { text = text.split(full).join(`/files/${name}`); got++; } else failed++;
  }

  if (text !== before) { await writeFile(file, text); changedFiles++; console.log(`  ✓ ${file}`); }
}

console.log(`\nDone: ${got} links now point at local copies, in ${changedFiles} files.` + (failed ? ` ${failed} could not be downloaded (listed above).` : ""));
