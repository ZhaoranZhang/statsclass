// Pure correlation, ranking, p-values and confidence intervals.
// lg, betacf and ibeta are loaded from ../shared/stats.js.
function mean(a) { return a.reduce((s, v) => s + v, 0) / a.length; }
function corr(x, y) { let mx = mean(x), my = mean(y), xy = 0, xx = 0, yy = 0; for (let i = 0; i < x.length; i++) {
    let a = x[i] - mx, b = y[i] - my;
    xy += a * b;
    xx += a * a;
    yy += b * b;
} return xy / Math.sqrt(xx * yy); }
function ranks(a) { let sorted = a.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v), r = new Array(a.length); for (let i = 0; i < sorted.length;) {
    let j = i + 1;
    while (j < sorted.length && sorted[i].v === sorted[j].v)
        j++;
    let val = (i + 1 + j) / 2;
    for (let k = i; k < j; k++)
        r[sorted[k].i] = val;
    i = j;
} return r; }
function ci95(r, n) { if (n <= 3)
    return [NaN, NaN]; const z = Math.atanh(Math.max(-0.999999999999, Math.min(0.999999999999, r))), delta = 1.95996398454 / Math.sqrt(n - 3); return [Math.tanh(z - delta), Math.tanh(z + delta)]; }
// Bonett & Wright (2000): Var(artanh r_s) ≈ (1 + r²/2) / (n − 3). This interval is approximate.
function ci95Spearman(r, n) { if (n <= 3)
    return [NaN, NaN]; const z = Math.atanh(Math.max(-0.999999999999, Math.min(0.999999999999, r))), delta = 1.95996398454 * Math.sqrt((1 + r * r / 2) / (n - 3)); return [Math.tanh(z - delta), Math.tanh(z + delta)]; }
const ciText = (r, n) => { const c = ci95(r, n); return `[${fmt(c[0])}, ${fmt(c[1])}]`; };
function pval(r, n) { let t = r * Math.sqrt((n - 2) / (1 - r * r)); return ibeta((n - 2) / (n - 2 + t * t), (n - 2) / 2, .5); }
