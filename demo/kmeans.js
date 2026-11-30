/**
 * Port JavaScript dari includes/kmeans.php — logika dan urutan langkahnya sama
 * persis, sehingga hasil demo identik dengan aplikasi PHP (diuji oleh
 * tests/kmeans_parity_test.mjs).
 */
(function (root) {
  'use strict';

  function distance(a, b) {
    let s = 0;
    for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
    return Math.sqrt(s);
  }

  /**
   * @param {Object<string, number[]>} points    id => vektor
   * @param {Object<string, number[]>} centroids id_cluster => vektor centroid awal
   */
  function run(points, centroids, maxIter = 100) {
    const pids = Object.keys(points);
    const cids = Object.keys(centroids);
    if (!pids.length || !cids.length) throw new Error('Data dan centroid awal tidak boleh kosong.');
    const dim = centroids[cids[0]].length;
    for (const [id, v] of [...Object.entries(points), ...Object.entries(centroids)]) {
      if (v.length !== dim) throw new Error(`Dimensi vektor '${id}' tidak sama dengan jumlah kriteria (${dim}).`);
    }
    let cents = Object.fromEntries(cids.map((c) => [c, centroids[c].slice()]));
    const iterations = [];
    let assignment = null;
    let converged = false;

    for (let iter = 1; iter <= maxIter; iter++) {
      const distances = {};
      const next = {};
      for (const p of pids) {
        distances[p] = {};
        let best = null;
        for (const c of cids) {
          const d = distance(points[p], cents[c]);
          distances[p][c] = d;
          if (best === null || d < distances[p][best]) best = c; // seri → cluster lebih dulu
        }
        next[p] = best;
      }
      iterations.push({ centroids: cents, distances, assignment: next });

      if (assignment && pids.every((p) => assignment[p] === next[p])) { converged = true; break; }
      assignment = next;

      const updated = {};
      for (const c of cids) {
        const members = pids.filter((p) => assignment[p] === c);
        if (!members.length) { updated[c] = cents[c]; continue; } // cluster kosong: pertahankan centroid
        const sum = new Array(dim).fill(0);
        for (const p of members) points[p].forEach((v, i) => { sum[i] += v; });
        updated[c] = sum.map((s) => s / members.length);
      }
      cents = updated;
    }

    const last = iterations[iterations.length - 1];
    const own = {};
    let sse = 0;
    for (const p of pids) { own[p] = last.distances[p][last.assignment[p]]; sse += own[p] ** 2; }
    return { iterations, assignment: last.assignment, distances: own, centroids: last.centroids, converged, sse };
  }

  /** Cluster dengan rata-rata skor centroid tertinggi → label urutan keparahan 1, dst. */
  function labelBySeverity(centroids, severityRank) {
    const mean = (v) => v.reduce((a, b) => a + b, 0) / Math.max(v.length, 1);
    const ids = Object.keys(centroids).sort((a, b) =>
      mean(centroids[b]) - mean(centroids[a]) || (a < b ? -1 : a > b ? 1 : 0));
    const labels = Object.keys(severityRank).sort((a, b) => severityRank[a] - severityRank[b]);
    return Object.fromEntries(ids.map((c, i) => [c, labels[i] ?? c]));
  }

  const api = { distance, run, labelBySeverity };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KMeans = api;
})(typeof window !== 'undefined' ? window : globalThis);
