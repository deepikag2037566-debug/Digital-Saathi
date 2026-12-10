import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { TUTORIALS } = await import(pathToFileURL(process.cwd() + '/tools/video/catalog.mjs').href);
const i18n = JSON.parse(readFileSync(process.cwd() + '/tools/video/i18n.json', 'utf8'));
const timings = JSON.parse(readFileSync(process.cwd() + '/tools/video/timings.json', 'utf8'));
const LANGS = ['en', 'hi', 'kn', 'te', 'ta'];
const out = TUTORIALS.map(t => {
  const tm = timings[t.id];
  const entry = {
    id: t.id,
    module: t.module,
    file: `assets/tutorials/${t.id}.mp4`,
    poster: `assets/tutorials/${t.id}.jpg`,
    seconds: tm.seconds,
    stepSeconds: tm.steps,
    scenes: t.scenes,
    audio: {},
    vtt: {},
    en: { title: t.title, desc: t.desc, steps: t.steps },
  };
  for (const lang of LANGS) {
    entry.audio[lang] = `assets/tutorials/audio/${t.id}.${lang}.mp3`;
    entry.vtt[lang] = `assets/tutorials/subs/${t.id}.${lang}.vtt`;
  }
  for (const lang of ['hi', 'kn', 'te', 'ta']) {
    const tr = i18n[lang] && i18n[lang][t.id];
    entry[lang] = tr ? { title: tr.title, desc: tr.desc, steps: tr.steps } : entry.en;
  }
  return entry;
});
const js = 'window.VISUAL_TUTORIALS = ' + JSON.stringify(out, null, 2) + ';\n';
writeFileSync(process.cwd() + '/assets/tutorials-data.js', js);
console.log('wrote', out.length, 'tutorials');
