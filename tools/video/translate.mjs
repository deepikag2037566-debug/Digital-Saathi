import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { TUTORIALS } = await import(pathToFileURL(process.cwd() + '/tools/video/catalog.mjs').href);

const DELIM = '@@@@';
const TARGETS = ['hi','kn','te','ta'];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function gtranslate(text, tl) {
  const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=' + tl + '&dt=t';
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'q=' + encodeURIComponent(text),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const out = (data[0] || []).map(p => (p && p[0]) || '').join('');
      if (!out) throw new Error('empty');
      return out;
    } catch (e) {
      console.warn('  translate attempt', attempt + 1, e.message);
      await sleep(1500 * (attempt + 1));
    }
  }
  throw new Error('translate failed');
}

const out = {};
for (const tl of TARGETS) out[tl] = {};

for (const tl of TARGETS) {
  console.log('===', tl, '===');
  for (let i = 0; i < TUTORIALS.length; i++) {
    const t = TUTORIALS[i];
    const bundle = [t.title, t.desc, ...t.steps].join(DELIM);
    console.log(`[${i+1}/${TUTORIALS.length}] ${t.id}`);
    let translated = '';
    try { translated = await gtranslate(bundle, tl); }
    catch (e) { console.error('FAILED', t.id, e.message); translated = bundle; }
    const parts = translated.split(DELIM);
    if (parts.length !== 2 + t.steps.length) {
      console.warn('  part count mismatch:', parts.length, 'expected', 2 + t.steps.length, '-> per-string fallback');
      const fb = {};
      try { fb.title = await gtranslate(t.title, tl); } catch { fb.title = t.title; }
      try { fb.desc = await gtranslate(t.desc, tl); } catch { fb.desc = t.desc; }
      fb.steps = [];
      for (const s of t.steps) {
        try { fb.steps.push(await gtranslate(s, tl)); await sleep(200); }
        catch { fb.steps.push(s); }
      }
      out[tl][t.id] = fb;
    } else {
      out[tl][t.id] = {
        title: parts[0].trim(),
        desc: parts[1].trim(),
        steps: parts.slice(2).map(s => s.trim()),
      };
    }
    await sleep(350);
  }
}

writeFileSync(process.cwd() + '/tools/video/i18n.json', JSON.stringify(out, null, 2));
console.log('WROTE i18n.json');
