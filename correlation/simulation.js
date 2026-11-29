// Seeded simulation. rng and randn come from ../shared/stats.js.
function normalized(a) { let m = mean(a), v = a.map(x => x - m), norm = Math.hypot(...v); return v.map(x => x / norm); }
function sampleExact(r, n, seed) { const R = rng(seed); let x = normalized(Array.from({ length: n }, () => randn(R))), e = Array.from({ length: n }, () => randn(R)); let projection = e.reduce((s, v, i) => s + v * x[i], 0), z = normalized(e.map((v, i) => v - projection * x[i])); let y = x.map((v, i) => r * v + Math.sqrt(1 - r * r) * z[i]); return { x: x.map(v => v * Math.sqrt(n)), y: y.map(v => v * Math.sqrt(n)) }; }
// Population correlation rho. Each seed is a new sample, so r, the CI and p all move.
function samplePopulation(rho, n, seed) {
  const R = rng(seed), x = [], y = [], s = Math.sqrt(Math.max(0, 1 - rho * rho));
  for (let i = 0; i < n; i++) {
    const z1 = randn(R), z2 = randn(R);
    x.push(z1);
    y.push(rho * z1 + s * z2);
  }
  return { x, y };
}
