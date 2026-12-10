import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const tutorials = JSON.parse(readFileSync(process.cwd() + '/tools/video/spec.json', 'utf8'));
const timings = JSON.parse(readFileSync(process.cwd() + '/tools/video/timings.json', 'utf8'));
const FFMPEG = process.cwd() + '/.tools/ffmpeg/ffmpeg-9.1-essentials_build/bin/ffmpeg.exe';
const OUTDIR = process.cwd() + '/assets/tutorials';
const force = process.argv.includes('--force');

for (const t of tutorials) {
  const tid = t.id;
  const tm = timings[tid];
  if (!tm) { console.error('no timings for', tid); process.exit(1); }
  const concatPath = process.cwd() + `/tools/video/${tid}.concat.txt`;
  const outPath = `${OUTDIR}/${tid}.mp4`;
  if (!force && existsSync(outPath)) { console.log('skip', tid); continue; }
  const lines = [];
  for (let i = 0; i < t.steps.length; i++) {
    lines.push(`file '${process.cwd().replace(/\\/g, '/')}/assets/tutorials/${tid}_step${i}.png'`);
    lines.push('duration ' + tm.steps[i]);
  }
  lines.push(`file '${process.cwd().replace(/\\/g, '/')}/assets/tutorials/${tid}_step${t.steps.length - 1}.png'`);
  writeFileSync(concatPath, lines.join('\n'));
  if (existsSync(outPath)) unlinkSync(outPath);
  const r = spawnSync(FFMPEG, [
    '-y', '-f', 'concat', '-safe', '0', '-i', concatPath,
    '-t', String(tm.seconds),
    '-vf', 'fps=10,scale=960:540,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28',
    '-movflags', '+faststart', outPath
  ], { stdio: 'inherit' });
  if (r.status !== 0) { console.error('FAILED', tid, r.status); process.exit(1); }
  console.log('built', tid, tm.seconds + 's');
}
console.log('ALL DONE');
