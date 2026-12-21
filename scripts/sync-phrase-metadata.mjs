// Run with --check to report differences without updating the collections.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { inferPattern, inferTags } from '../src/data/phrase-data.js';

const directory = new URL('../src/data/collections/phrases/', import.meta.url);
const check = process.argv.includes('--check');
let total = 0;
let patterns = 0;
let tags = 0;

for (const name of await readdir(directory)) {
  if (!name.endsWith('.json') || name === '_manifest.json') continue;

  const filepath = fileURLToPath(new URL(name, directory));
  const collection = JSON.parse(await readFile(filepath, 'utf8'));
  let changed = false;
  for (const item of collection.items) {
    total++;
    const pattern = inferPattern(item.english);
    const expectedTags = inferTags(item.category, item.english, pattern);
    if (item.pattern !== pattern) {
      patterns++;
      item.pattern = pattern;
      changed = true;
    }
    if (JSON.stringify(item.tags) !== JSON.stringify(expectedTags)) {
      tags++;
      item.tags = expectedTags;
      changed = true;
    }
  }

  if (changed && !check) {
    const options = await resolveConfig(filepath);
    await writeFile(filepath, await format(JSON.stringify(collection), { ...options, filepath }));
  }
}

process.stdout.write(
  `Phrases: ${total}, pattern mismatches: ${patterns}, tag mismatches: ${tags}\n`
);
if (check && (patterns || tags)) process.exitCode = 1;
