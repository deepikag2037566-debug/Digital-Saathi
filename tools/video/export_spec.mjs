import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { TUTORIALS } = await import(pathToFileURL(process.cwd() + '/tools/video/catalog.mjs').href);
writeFileSync(process.cwd() + '/tools/video/spec.json', JSON.stringify(TUTORIALS));
console.log('spec written', TUTORIALS.length);
