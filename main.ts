// Boost X entry checker: validates POSTS.json, then copies it verbatim
// into the output directory and reads the copy back to confirm it matches.
// Node 22, no dependencies. Exits non-zero on any problem.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

const botDir = process.env.MAKEFUN_BOT_DIR ?? ".";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const sourcePath = join(botDir, "POSTS.json");

let raw: Buffer;
try {
  raw = readFileSync(sourcePath);
} catch {
  fail(`cannot read ${sourcePath}`);
}

let parsed: unknown;
try {
  parsed = JSON.parse(raw.toString("utf8"));
} catch {
  fail("POSTS.json is not valid JSON");
}

const posts = (parsed as { posts?: unknown })?.posts;
if (!Array.isArray(posts) || posts.length < 1 || posts.length > 4) {
  fail("POSTS.json must hold a \"posts\" list of 1 to 4 URLs");
}

const statusUrl = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/(\d+)$/;
const handles = new Set<string>();
const ids = new Set<string>();

for (const entry of posts) {
  if (typeof entry !== "string") fail("every post entry must be a string URL");
  if (entry.includes("<") || entry.includes(">")) {
    fail(`placeholder left in POSTS.json: ${entry}`);
  }
  const match = statusUrl.exec(entry.trim());
  if (!match) fail(`not an https x.com status URL: ${entry}`);
  const [, handle, id] = match;
  if (id.startsWith("0") || id.length < 15) {
    fail(
      `invalid status id "${id}" in ${entry}: ids must not start with 0 ` +
        `and must have at least 15 digits`,
    );
  }
  handles.add(handle.toLowerCase());
  if (ids.has(id)) {
    fail(`duplicate status id ${id} at entry "${entry}": each post must be unique`);
  }
  ids.add(id);
}

if (handles.size !== 1) {
  fail(`all posts must come from one handle, saw: ${[...handles].join(", ")}`);
}

mkdirSync(outputDir, { recursive: true });
const destPath = join(outputDir, "POSTS.json");
writeFileSync(destPath, raw);

const copied = readFileSync(destPath);
if (!copied.equals(raw)) fail("copied POSTS.json does not match the source bytes");

console.log(
  `ok: ${posts.length} post(s) from @${[...handles][0]} copied to ${destPath}`,
);
