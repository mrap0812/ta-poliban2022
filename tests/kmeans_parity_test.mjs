// Memastikan port JavaScript (demo GitHub Pages) memberi hasil IDENTIK dengan
// implementasi PHP pada data uji TA 2022 dan pada data acak.
// Jalankan: node tests/kmeans_parity_test.mjs   (butuh php di PATH)
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const KM = require('../demo/kmeans.js');

const php = `require 'includes/kmeans.php';
$in = json_decode(stream_get_contents(STDIN), true);
$r = kmeans_run($in['points'], $in['centroids']);
$r['labels'] = kmeans_label_by_severity($r['centroids'], $in['rank']);
$r['n_iter'] = count($r['iterations']); unset($r['iterations']);
echo json_encode($r);`;

const fixture = JSON.parse(execFileSync('php', ['-r', 'echo json_encode(require "tests/fixtures/ta2022.php");']));
let rnd = 7; const rand = () => ((rnd = (rnd * 1103515245 + 12345) % 2147483648) / 2147483648);
const cases = [['data TA 2022', fixture]];
for (let t = 0; t < 20; t++) {
  const q = () => Math.round(rand() * 4) / 4;
  const points = {}; for (let i = 0; i < 30; i++) points['n' + (6371000000000100 + i)] = Array.from({ length: 6 }, q);
  const centroids = { C1: Array.from({ length: 6 }, q), C2: Array.from({ length: 6 }, q), C3: Array.from({ length: 6 }, q) };
  cases.push([`acak #${t + 1}`, { points, centroids }]);
}

let fail = 0;
for (const [name, c] of cases) {
  const rank = { C1: 1, C2: 2, C3: 3 };
  const p = JSON.parse(execFileSync('php', ['-r', php], { input: JSON.stringify({ ...c, rank }) }));
  const j = KM.run(c.points, c.centroids);
  j.labels = KM.labelBySeverity(j.centroids, rank);
  const same = JSON.stringify(p.assignment) === JSON.stringify(j.assignment)
    && JSON.stringify(p.labels) === JSON.stringify(j.labels)
    && p.n_iter === j.iterations.length && p.converged === j.converged
    && Math.abs(p.sse - j.sse) < 1e-9;
  console.log(`${same ? '  ok   ' : '  GAGAL '}${name}`);
  if (!same) fail++;
}
console.log(fail ? `${fail} kasus GAGAL` : 'PHP dan JavaScript identik');
process.exit(fail ? 1 : 0);
