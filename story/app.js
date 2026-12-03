"use strict";

const FONT = '"Noto Serif SC","Songti SC","SimSun","WenQuanYi Micro Hei",serif';
const COL = {
  blue: "#285978",
  orange: "#c75421",
  teal: "#0f766e",
  purple: "#6c4696",
  ink: "#1e293b",
  muted: "#64748b",
  faint: "#e2e8f0",
  axis: "#94a3b8",
  plane: [130, 189, 208],
  slices: ["#117888", "#a23d32", "#6c4696"],
};
const RESID = {
  mass: "#1577b8",
  massWidth: 3,
  massAlpha: 0.9,
  markWidth: 4,
  teal: "#149e94",
  purple: "#7d56b3",
};
const HOME = { elev: -156, azim: 42 };
const FLAT = {
  xy: { elev: -90, azim: 0 },
  xz: { elev: -180, azim: 0 },
  yz: { elev: -180, azim: -90 },
};
const OBLIQUE = {
  xy: { elev: -100, azim: 10 },
  xz: { elev: -162, azim: 22 },
  yz: { elev: -162, azim: -68 },
};
const STEPS = [
  ["cloud", "点云"],
  ["project", "投影"],
  ["corr", "相关"],
  ["plane", "平面"],
  ["slice", "固定"],
  ["peel", "剔除"],
  ["partial", "偏相关"],
  ["semi", "半偏"],
  ["hier", "分层"],
  ["vif", "共线"],
];

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const minus = (s) => String(s).replace(/-/g, "−");
function fnum(v, d = 2) {
  if (!isFinite(v)) return "";
  let digits = d;
  if (v !== 0 && Math.abs(v) < 0.5 * 10 ** -d) digits = d + 1;
  let s = Math.abs(v).toFixed(digits);
  if (Math.abs(v) < 1) s = s.replace(/^0/, "");
  return (v < 0 ? "−" : "") + s;
}
function b3(v) {
  return (v < 0 ? "−" : "") + Math.abs(v).toFixed(3);
}
function fp(p) {
  if (!(p >= 0)) return "";
  if (p < 0.001) return "p < .001";
  return "p = " + p.toFixed(3).replace(/^0/, "");
}
function judged(p) {
  return p < 0.05 ? "显著" : "不显著";
}
function pColor(p) {
  return p < 0.05 ? COL.teal : COL.orange;
}
function eqSigned(b0, terms) {
  let s = b3(b0);
  for (const [b, name] of terms) s += (b < 0 ? " − " : " + ") + Math.abs(b).toFixed(3) + " " + name;
  return s;
}
function pLine(p, extra) {
  return { text: `${fp(p)}，${judged(p)}${extra || ""}`, color: pColor(p) };
}
function tickText(v) {
  if (Math.abs(v) >= 10 || Math.abs(v - Math.round(v)) < 0.05) return minus(Math.round(v));
  return minus((Math.round(v * 10) / 10).toFixed(1));
}
function niceTicks(lo, hi, n = 4) {
  const span = hi - lo || 1;
  const step0 = span / n;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n + 0.6) || step0;
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(8));
  return out;
}
function damp(a, b, dt, speed) {
  return a + (b - a) * (1 - Math.exp(-speed * dt));
}
function dampAngle(a, b, dt, speed) {
  const d = ((b - a + 540) % 360) - 180;
  return a + d * (1 - Math.exp(-speed * dt));
}

function solve(A, b) {
  const n = b.length;
  const M = A.map((row, i) => row.concat(b[i]));
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const div = M[c][c];
    for (let k = c; k <= n; k++) M[c][k] /= div;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row) => row[n]);
}
function ols(y, cols) {
  const n = y.length, p = cols.length + 1;
  const A = Array.from({ length: p }, () => Array(p).fill(0));
  const rhs = Array(p).fill(0);
  for (let i = 0; i < n; i++) {
    const row = [1];
    for (let c = 0; c < cols.length; c++) row.push(cols[c][i]);
    for (let a = 0; a < p; a++) {
      rhs[a] += row[a] * y[i];
      for (let c = 0; c < p; c++) A[a][c] += row[a] * row[c];
    }
  }
  const coef = solve(A, rhs);
  const fitted = Array(n);
  let my = 0;
  for (let i = 0; i < n; i++) my += y[i];
  my /= n;
  let sse = 0, sst = 0;
  for (let i = 0; i < n; i++) {
    let yhat = 0;
    yhat += coef[0];
    for (let c = 0; c < cols.length; c++) yhat += coef[c + 1] * cols[c][i];
    fitted[i] = yhat;
    sse += (y[i] - yhat) ** 2;
    sst += (y[i] - my) ** 2;
  }
  return { coef, fitted, r2: 1 - sse / sst };
}
function corr(a, b) {
  const n = a.length;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = a[i] - ma, dy = b[i] - mb;
    sxy += dx * dy; sxx += dx * dx; syy += dy * dy;
  }
  return sxy / Math.sqrt(sxx * syy);
}
function products(a, b) {
  const n = a.length;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxx += (a[i] - ma) ** 2; syy += (b[i] - mb) ** 2; }
  const sx = Math.sqrt(sxx / n), sy = Math.sqrt(syy / n);
  const out = Array(n);
  for (let i = 0; i < n; i++) out[i] = ((a[i] - ma) / sx) * ((b[i] - mb) / sy);
  return out;
}
function padded(arr, p = 0.08) {
  let lo = Infinity, hi = -Infinity;
  for (const v of arr) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const d = hi - lo || 1;
  return [lo - d * p, hi + d * p];
}
function dataMin(arr) {
  let lo = Infinity, hi = -Infinity;
  for (const v of arr) { if (v < lo) lo = v; if (v > hi) hi = v; }
  return [lo, hi];
}
function symRange(arr, pad = 0.15) {
  let m = 0;
  for (const v of arr) m = Math.max(m, Math.abs(v));
  const d = m * (1 + pad) || 1;
  return [-d, d];
}
function mean(arr) {
  let s = 0;
  for (const v of arr) s += v;
  return s / arr.length;
}
function mul3(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function add3(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross3(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function unit3(a) {
  const L = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / L, a[1] / L, a[2] / L];
}
function rngSeed(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function gaussOf(rand) {
  const u = Math.max(1e-9, rand()), v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
function axisOf(pts) {
  const n = pts.length;
  const c = [0, 0, 0];
  for (const p of pts) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
  c[0] /= n; c[1] /= n; c[2] /= n;
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of pts) {
    const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += d[a] * d[b];
  }
  let v = [1, 1, 1];
  for (let k = 0; k < 40; k++) {
    v = unit3([
      C[0][0] * v[0] + C[0][1] * v[1] + C[0][2] * v[2],
      C[1][0] * v[0] + C[1][1] * v[1] + C[1][2] * v[2],
      C[2][0] * v[0] + C[2][1] * v[1] + C[2][2] * v[2],
    ]);
  }
  return { c, u: v };
}
function spanOf(vals, extra = []) {
  let lo = Infinity, hi = -Infinity;
  for (const v of vals) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (const v of extra) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const pad = (hi - lo) * 0.08 || 0.4;
  return [lo - pad, hi + pad];
}
function vifOf(x, y) {
  const r = corr(x, y);
  return 1 / (1 - r * r);
}
function vifText(v) {
  return (v < 10 ? v.toFixed(2) : v.toFixed(1)).replace(/^0/, "");
}
function sheetRect(origin, u, n, lenU, lenV) {
  const v = unit3(cross3(u, n));
  return { origin, u, v, lenU, lenV };
}
function buildVif() {
  const n = 90;
  const flatPts = [];
  const rf = rngSeed(7);
  for (let i = 0; i < n; i++) {
    const x = gaussOf(rf) * 1.15, y = gaussOf(rf) * 1.15;
    flatPts.push([x, y, 0.3 + 0.85 * x + 0.65 * y + gaussOf(rf) * 0.16]);
  }
  const rodPts = [];
  const rr = rngSeed(21);
  for (let i = 0; i < n; i++) {
    const t = gaussOf(rr) * 1.5;
    rodPts.push([
      t + gaussOf(rr) * 0.26,
      0.1 + 0.92 * t + gaussOf(rr) * 0.26,
      -0.2 + 0.5 * t + gaussOf(rr) * 0.1,
    ]);
  }
  const flatFit = ols(flatPts.map((p) => p[2]), [flatPts.map((p) => p[0]), flatPts.map((p) => p[1])]);
  const rodFit = ols(rodPts.map((p) => p[2]), [rodPts.map((p) => p[0]), rodPts.map((p) => p[1])]);
  const rodAxis = axisOf(rodPts);
  let n1 = unit3([-rodFit.coef[1], -rodFit.coef[2], 1]);
  n1 = unit3(add3(n1, mul3(rodAxis.u, -dot3(n1, rodAxis.u))));
  const side = unit3(cross3(rodAxis.u, n1));
  const tilt = 68 * Math.PI / 180;
  const n2 = unit3(add3(mul3(n1, Math.cos(tilt)), mul3(side, Math.sin(tilt))));
  let reach = 0;
  for (const p of rodPts) reach = Math.max(reach, Math.abs(dot3(add3(p, mul3(rodAxis.c, -1)), rodAxis.u)));
  const lenU = reach * 1.08, lenV = reach * 0.7;
  const sheets = [sheetRect(rodAxis.c, rodAxis.u, n1, lenU, lenV), sheetRect(rodAxis.c, rodAxis.u, n2, lenU, lenV)];
  const corners = [];
  for (const s of sheets) {
    for (const su of [-1, 1]) for (const sv of [-1, 1]) {
      corners.push(add3(s.origin, add3(mul3(s.u, su * s.lenU), mul3(s.v, sv * s.lenV))));
    }
  }
  const flatV = vifOf(flatPts.map((p) => p[0]), flatPts.map((p) => p[1]));
  const rodV = vifOf(rodPts.map((p) => p[0]), rodPts.map((p) => p[1]));
  const pack = (pts, extra) => ({
    pts,
    rx: spanOf(pts.map((p) => p[0]), extra.map((p) => p[0])),
    ry: spanOf(pts.map((p) => p[1]), extra.map((p) => p[1])),
    rz: spanOf(pts.map((p) => p[2]), extra.map((p) => p[2])),
  });
  const fx = flatPts.map((p) => p[0]), fy = flatPts.map((p) => p[1]);
  const fx0 = Math.min(...fx), fx1 = Math.max(...fx), fy0 = Math.min(...fy), fy1 = Math.max(...fy);
  const zCorner = (x, y) => flatFit.coef[0] + flatFit.coef[1] * x + flatFit.coef[2] * y;
  const flatExtra = [[fx0, fy0, zCorner(fx0, fy0)], [fx1, fy0, zCorner(fx1, fy0)], [fx0, fy1, zCorner(fx0, fy1)], [fx1, fy1, zCorner(fx1, fy1)]];
  return {
    flat: {
      ...pack(flatPts, flatExtra),
      grid: [fx0, fx1, fy0, fy1],
      fit: flatFit,
      sheets: [],
      lines: [
        { text: `VIF = 1 / (1 − r(x, y)²) = ${vifText(flatV)}`, color: COL.teal },
      ],
    },
    rod: {
      ...pack(rodPts, corners),
      fit: null,
      sheets: [
        { ...sheets[0], rgb: [130, 189, 208], alpha: 0.42 },
        { ...sheets[1], rgb: [199, 84, 33], alpha: 0.34 },
      ],
      spine: [add3(rodAxis.c, mul3(rodAxis.u, -lenU * 0.92)), add3(rodAxis.c, mul3(rodAxis.u, lenU * 0.92))],
      lines: [
        { text: `VIF = 1 / (1 − r(x, y)²) = ${vifText(rodV)}`, color: COL.orange },
      ],
    },
  };
}
const VIF = buildVif();

function build(kind) {
  let x, y, z, xl, yl, zl, slices, hi;
  if (kind === "phone") {
    x = CLASS.screen_time; y = CLASS.psqi; z = CLASS.depression;
    xl = "手机"; yl = "睡眠"; zl = "抑郁"; slices = [2, 6, 10]; hi = 86;
  } else if (kind === "exercise") {
    x = CLASS.exercise; y = CLASS.psqi; z = CLASS.depression;
    xl = "锻炼"; yl = "睡眠"; zl = "抑郁"; slices = [2, 6, 10]; hi = 23;
  } else {
    x = GEOM.x; y = GEOM.y; z = GEOM.z;
    xl = "x"; yl = "y"; zl = "z"; slices = [-1, 0, 1]; hi = GEOM.p;
  }
  const plane = ols(z, [x, y]);
  const zx = ols(z, [x]);
  const zy = ols(z, [y]);
  const xy = ols(x, [y]);
  const yx = ols(y, [x]);
  const u = x.map((v, i) => v - xy.fitted[i]);
  const v = z.map((v, i) => v - zy.fitted[i]);
  const yu = y.map((val, i) => val - yx.fitted[i]);
  const zv = z.map((val, i) => val - zx.fitted[i]);
  const partialFit = ols(v, [u]);
  const semiFit = ols(z, [u]);
  const partialFitX = ols(zv, [yu]);
  const semiFitX = ols(z, [yu]);
  const [x0, x1] = dataMin(x), [y0, y1] = dataMin(y);
  const zGrid = [];
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
    const xv = x0 + (x1 - x0) * i / 8, yv = y0 + (y1 - y0) * j / 8;
    zGrid.push(plane.coef[0] + plane.coef[1] * xv + plane.coef[2] * yv);
  }
  const rx = padded(x), ry = padded(y), rz = padded(z.concat(zGrid));
  return {
    kind, x, y, z, xl, yl, zl, slices, hi, n: x.length,
    plane, zx, zy, xy, yx, u, v, yu, zv, partialFit, semiFit, partialFitX, semiFitX,
    rx, ry, rz, x0, x1, y0, y1,
    mx: mean(x), my: mean(y), mz: mean(z),
    r: {
      xy: corr(x, y), xz: corr(x, z), yz: corr(y, z),
      partial: corr(u, v), semi: corr(u, z),
      partialX: corr(yu, zv), semiX: corr(yu, z),
    },
    tests: {
      xy: Stats.corrTest(x, y),
      xz: Stats.corrTest(x, z),
      yz: Stats.corrTest(y, z),
      partial: Stats.partialCorr(x, z, [y]),
      partialX: Stats.partialCorr(y, z, [x]),
      full: Stats.ols([x, y], z),
      onlyX: Stats.ols([x], z),
      onlyY: Stats.ols([y], z),
      yOnX: Stats.ols([x], y),
      xOnY: Stats.ols([y], x),
    },
    prod: { xy: products(x, y), xz: products(x, z), yz: products(y, z) },
  };
}

let kind = "phone";
let model = build(kind);
let step = "cloud";
let face = "xz";
let playing = false;
let playTimer = 0;
const view = { elev: HOME.elev, azim: HOME.azim, zoom: 1 };
const goal = {
  elev: HOME.elev, azim: HOME.azim, spin: 1,
  rays: 0, plane: 0, stems: 0, slices: 0, peel: 0,
  partial: 0, semi: 0, line: 0, bars: 0, panel: 0,
};
const now = { ...goal, elev: view.elev, azim: view.azim };

function project(nx, ny, nz, elev, azim) {
  const e = elev * Math.PI / 180, a = azim * Math.PI / 180;
  const x1 = nx * Math.cos(a) - ny * Math.sin(a);
  const y1 = nx * Math.sin(a) + ny * Math.cos(a);
  const z2 = y1 * Math.sin(e) + nz * Math.cos(e);
  const y2 = y1 * Math.cos(e) - nz * Math.sin(e);
  return { sx: x1, sy: -z2, depth: y2 };
}

function applyStep(id, keepCamera) {
  step = id;
  const faceCam = OBLIQUE[face];
  const base = {
    spin: 0, rays: 0, plane: 0, stems: 0, slices: 0, peel: 0,
    partial: 0, semi: 0, line: 0, bars: 0, panel: 0,
    elev: HOME.elev, azim: HOME.azim,
  };
  if (id === "cloud") Object.assign(goal, base, { spin: 1 });
  if (id === "project") Object.assign(goal, base, faceCam, { rays: 1, panel: 1 });
  if (id === "corr") Object.assign(goal, base, faceCam, { rays: 1, panel: 1, line: 1, bars: 1 });
  if (id === "plane") Object.assign(goal, base, { plane: 1, stems: 1 });
  if (id === "slice") Object.assign(goal, base, FLAT.xz, { plane: 1, slices: 1, panel: 1 });
  if (id === "peel") Object.assign(goal, base, { peel: 1, panel: 1 });
  if (id === "partial") Object.assign(goal, base, { plane: 0.45, slices: 0.85, partial: 1, panel: 1 });
  if (id === "semi") Object.assign(goal, base, { plane: 0.4, slices: 0.7, partial: 1, semi: 1, panel: 1 });
  if (id === "hier") Object.assign(goal, base, { panel: 1 });
  if (id === "vif") Object.assign(goal, base, { spin: 1, panel: 1, elev: -150, azim: 36 });
  if (keepCamera) {
    goal.elev = view.elev;
    goal.azim = view.azim;
    goal.spin = 0;
  }
  $("faces").hidden = !(id === "project" || id === "corr");
  $("totalToggle").hidden = id !== "semi" && id !== "hier";
  $("main").classList.toggle("show2", goal.panel > 0);
  $("main").classList.toggle("even", id === "vif");
  document.querySelectorAll("#steps button").forEach((b) => b.classList.toggle("on", b.dataset.step === id));
  document.querySelectorAll("#faces button").forEach((b) => b.classList.toggle("on", b.dataset.face === face));
}

function setKind(k) {
  kind = k;
  model = build(k);
  document.querySelectorAll("#sets button").forEach((b) => b.classList.toggle("on", b.dataset.kind === k));
  applyStep(step, true);
}

function chooseFace(f) {
  face = f;
  applyStep(step);
}

STEPS.forEach(([id, name]) => {
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.step = id;
  b.textContent = name;
  b.onclick = () => { stopPlay(); applyStep(id); };
  $("steps").appendChild(b);
});
[["phone", "手机"], ["exercise", "锻炼"], ["geom", "几何"]].forEach(([id, name]) => {
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.kind = id;
  b.textContent = name;
  b.onclick = () => setKind(id);
  $("sets").appendChild(b);
});
[["xy", () => model.xl + "·" + model.yl], ["xz", () => model.xl + "·" + model.zl], ["yz", () => model.yl + "·" + model.zl]].forEach(([id, label]) => {
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.face = id;
  b.onclick = () => chooseFace(id);
  b._label = label;
  $("faces").appendChild(b);
});
let xFirst = false;
let twoIv = false;
let showTotal = false;
function refreshOrderButton() {
  const flip = $("flipBtn");
  flip.textContent = xFirst ? `换成${model.yl}先入` : `换成${model.xl}先入`;
  flip.classList.toggle("on", xFirst);
  const two = $("orderBtn");
  two.hidden = kind === "geom" || step === "hier";
  two.textContent = "两个自变量";
  two.classList.toggle("on", twoIv);
  $("totalToggle").hidden = step !== "semi" && step !== "hier";
  const total = $("totalBtn");
  total.hidden = step === "hier";
  total.textContent = showTotal ? "取消" : "一共解释了多少";
  total.classList.toggle("on", showTotal);
}
function refreshFaceLabels() {
  $("faces").querySelectorAll("button").forEach((b) => { b.textContent = b._label(); });
  refreshOrderButton();
}
$("flipBtn").onclick = () => { xFirst = !xFirst; refreshOrderButton(); };
$("orderBtn").onclick = () => { twoIv = !twoIv; refreshOrderButton(); };
$("totalBtn").onclick = () => { showTotal = !showTotal; refreshOrderButton(); };

const c3 = $("c3"), c2 = $("c2");
const screenPts = [];
let dragging = false, moved = 0, lastX = 0, lastY = 0;

function localPoint(e, canvas) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
c3.addEventListener("pointerdown", (e) => {
  if (step === "hier") return;
  dragging = true; moved = 0;
  lastX = e.clientX; lastY = e.clientY;
  goal.spin = 0;
  c3.setPointerCapture(e.pointerId);
});
c3.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  moved += Math.abs(dx) + Math.abs(dy);
  lastX = e.clientX; lastY = e.clientY;
  view.azim -= dx * 0.45;
  view.elev -= dy * 0.35;
  goal.azim = view.azim;
  goal.elev = view.elev;
});
c3.addEventListener("pointerup", (e) => {
  dragging = false;
  if (moved < 5) pick3(localPoint(e, c3));
});
c3.addEventListener("wheel", (e) => {
  e.preventDefault();
  view.zoom = clamp(view.zoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.65, 2.4);
}, { passive: false });
c3.addEventListener("dblclick", () => { view.zoom = 1; applyStep(step); });
c2.addEventListener("pointerdown", (e) => {
  if (step !== "vif" && step !== "hier") { pick2(localPoint(e, c2)); return; }
  dragging = true; moved = 0;
  lastX = e.clientX; lastY = e.clientY;
  goal.spin = 0;
  c2.setPointerCapture(e.pointerId);
});
c2.addEventListener("pointermove", (e) => {
  if ((step !== "vif" && step !== "hier") || !dragging) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  moved += Math.abs(dx) + Math.abs(dy);
  lastX = e.clientX; lastY = e.clientY;
  view.azim -= dx * 0.45;
  view.elev -= dy * 0.35;
  goal.azim = view.azim;
  goal.elev = view.elev;
});
c2.addEventListener("pointerup", () => { if (step === "vif" || step === "hier") dragging = false; });
c2.addEventListener("wheel", (e) => {
  if (step !== "vif" && step !== "hier") return;
  e.preventDefault();
  view.zoom = clamp(view.zoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.65, 2.4);
}, { passive: false });

function pick3(p) {
  let best = -1, bd = 24;
  for (const s of screenPts) {
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    if (d < bd) { bd = d; best = s.i; }
  }
  if (best >= 0) model.hi = best;
}
function pick2(p) {
  let best = -1, bd = 24;
  for (const s of hit2) {
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    if (d < bd) { bd = d; best = s.i; }
  }
  if (best >= 0) model.hi = best;
}
const hit2 = [];

function stopPlay() {
  playing = false;
  clearTimeout(playTimer);
  $("play").classList.remove("on");
  $("play").textContent = "播放";
}
$("play").onclick = () => {
  if (playing) { stopPlay(); return; }
  playing = true;
  $("play").classList.add("on");
  $("play").textContent = "暂停";
  const order = STEPS.map((s) => s[0]);
  let i = order.indexOf(step);
  if (i < 0 || i === order.length - 1) i = -1;
  const advance = () => {
    if (!playing) return;
    i += 1;
    if (i >= order.length) { stopPlay(); return; }
    applyStep(order[i]);
    playTimer = setTimeout(advance, 3400);
  };
  advance();
};

addEventListener("keydown", (e) => {
  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== " ") return;
  e.preventDefault();
  if (e.key === " ") { $("play").click(); return; }
  stopPlay();
  const order = STEPS.map((s) => s[0]);
  let i = order.indexOf(step) + (e.key === "ArrowRight" ? 1 : -1);
  i = clamp(i, 0, order.length - 1);
  applyStep(order[i]);
});

const params = new URLSearchParams(location.search);
if (params.get("data")) kind = params.get("data");
if (params.get("face")) face = params.get("face");
if (params.get("iv") === "2") twoIv = true;
if (params.get("order") === "x") xFirst = true;
if (params.get("total") === "1") showTotal = true;
model = build(kind);
applyStep(params.get("step") || "cloud");
document.querySelectorAll("#sets button").forEach((b) => b.classList.toggle("on", b.dataset.kind === kind));
refreshFaceLabels();

function fit(canvas) {
  const r = canvas.getBoundingClientRect();
  const dpr = devicePixelRatio || 1;
  const w = Math.max(1, Math.round(r.width * dpr));
  const h = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return { w: r.width, h: r.height, dpr };
}

function drawScene(canvas, scene) {
  const box = fit(canvas);
  if (box.w < 24) return;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(box.dpr, 0, 0, box.dpr, 0, 0);
  const w = box.w, h = box.h;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, w, h);
  const placed = scene.lines ? planReadout(ctx, { x: 0, y: 0, w, h }, scene.lines, 20) : null;
  let cx, cy, scale;
  if (placed && placed.side) {
    const p = placed.plot;
    cx = p.x + p.w * 0.5;
    cy = p.y + p.h * 0.54;
    const room = Math.min(p.w, p.h);
    scale = (room * 0.5 - 48) / 1.85 * view.zoom;
  } else {
    const capH = placed ? placed.block.h : 0;
    cx = w * 0.5;
    cy = capH + (h - capH) * 0.54;
    const room = Math.min(w, Math.max(80, h - capH));
    scale = (room * 0.5 - 48) / 1.85 * view.zoom;
  }
  const Nx = (v) => (v - scene.rx[0]) / (scene.rx[1] - scene.rx[0]) * 2 - 1;
  const Ny = (v) => (v - scene.ry[0]) / (scene.ry[1] - scene.ry[0]) * 2 - 1;
  const Nz = (v) => (v - scene.rz[0]) / (scene.rz[1] - scene.rz[0]) * 2 - 1;
  function W(nx, ny, nz) {
    const p = project(nx, ny, nz, now.elev, now.azim);
    return { x: cx + p.sx * scale, y: cy - p.sy * scale, z: p.depth };
  }
  const P = (x, y, z) => W(Nx(x), Ny(y), Nz(z));
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "#e8eef3";
  ctx.lineWidth = 1;
  ctx.beginPath();
  const C = {};
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) C[`${x},${y},${z}`] = W(x, y, z);
  const seg = (a, b) => { ctx.moveTo(C[a].x, C[a].y); ctx.lineTo(C[b].x, C[b].y); };
  for (const x of [-1, 1]) for (const y of [-1, 1]) seg(`${x},${y},-1`, `${x},${y},1`);
  for (const x of [-1, 1]) for (const z of [-1, 1]) seg(`${x},-1,${z}`, `${x},1,${z}`);
  for (const y of [-1, 1]) for (const z of [-1, 1]) seg(`-1,${y},${z}`, `1,${y},${z}`);
  ctx.stroke();
  function axis(name, color, lo, hi, map) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    const a = map(lo), b = map(hi);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
    ctx.font = `600 26px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const gap = Math.max(28, ctx.measureText(name).width * 0.55 + 10);
    ctx.fillText(name, b.x + dx / L * gap, b.y + dy / L * gap);
  }
  const names = scene.labels || { x: "x", y: "y", z: "z" };
  axis(names.x, COL.blue, scene.rx[0], scene.rx[1], (v) => W(Nx(v), -1, -1));
  axis(names.y, COL.teal, scene.ry[0], scene.ry[1], (v) => W(-1, Ny(v), -1));
  axis(names.z, COL.purple, scene.rz[0], scene.rz[1], (v) => W(-1, -1, Nz(v)));
  const quads = [];
  if (scene.fit) {
    const [x0, x1, y0, y1] = scene.grid || [scene.rx[0], scene.rx[1], scene.ry[0], scene.ry[1]], g = 8;
    const zAt = (xv, yv) => scene.fit.coef[0] + scene.fit.coef[1] * xv + scene.fit.coef[2] * yv;
    for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) {
      const xa = x0 + (x1 - x0) * i / g, xb = x0 + (x1 - x0) * (i + 1) / g;
      const ya = y0 + (y1 - y0) * j / g, yb = y0 + (y1 - y0) * (j + 1) / g;
      const pts = [[xa, ya], [xb, ya], [xb, yb], [xa, yb]].map(([xv, yv]) => P(xv, yv, zAt(xv, yv)));
      quads.push({ pts, rgb: [130, 189, 208], alpha: 0.4, depth: (pts[0].z + pts[2].z) / 2 });
    }
  }
  for (const s of scene.sheets || []) {
    const g = 6;
    for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) {
      const corner = (iu, iv) => {
        const su = -1 + 2 * iu / g, sv = -1 + 2 * iv / g;
        return add3(s.origin, add3(mul3(s.u, su * s.lenU), mul3(s.v, sv * s.lenV)));
      };
      const raw = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
      const pts = raw.map((p) => P(p[0], p[1], p[2]));
      quads.push({ pts, rgb: s.rgb, alpha: s.alpha, depth: (pts[0].z + pts[2].z) / 2 });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) {
    const [r, g, b] = q.rgb;
    ctx.beginPath();
    q.pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath();
    ctx.fillStyle = `rgba(${r},${g},${b},${q.alpha})`;
    ctx.strokeStyle = `rgba(${r},${g},${b},0.45)`;
    ctx.lineWidth = 0.6;
    ctx.fill();
    ctx.stroke();
  }
  if (scene.spine) {
    const a = P(...scene.spine[0]), b = P(...scene.spine[1]);
    ctx.strokeStyle = COL.ink;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  if (scene.stems && scene.fit) {
    ctx.lineCap = "round";
    ctx.lineWidth = RESID.massWidth;
    ctx.strokeStyle = RESID.mass;
    ctx.globalAlpha = RESID.massAlpha;
    for (const p of scene.pts) {
      const z0 = scene.fit.coef[0] + scene.fit.coef[1] * p[0] + scene.fit.coef[2] * p[1];
      const a = P(p[0], p[1], p[2]), b = P(p[0], p[1], z0);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  const dots = scene.pts.map((p) => P(p[0], p[1], p[2])).sort((a, b) => b.z - a.z);
  const dot = pointSize(Math.min(w, h), 780, 7.2);
  ctx.fillStyle = COL.blue;
  for (const p of dots) {
    ctx.globalAlpha = DOT_ALPHA;
    ctx.beginPath();
    ctx.arc(p.x, p.y, dot.r, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (placed) paintReadout(ctx, placed, "#f8fafc");
}

function draw3d() {
  if (step === "vif") { drawScene(c3, VIF.flat); return; }
  if (step === "hier") { drawHier2d(c3); return; }
  const box = fit(c3);
  const ctx = c3.getContext("2d");
  ctx.setTransform(box.dpr, 0, 0, box.dpr, 0, 0);
  const w = box.w, h = box.h;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, w, h);
  const paired = $("main").classList.contains("show2");
  const capLines = step === "plane" ? planeLines() : step === "slice" ? slice3dLines() : null;
  const placed = capLines ? planReadout(ctx, { x: 0, y: 0, w, h }, capLines, 20) : null;
  let cx, cy, scale;
  if (placed && placed.side) {
    const p = placed.plot;
    cx = p.x + p.w * 0.5;
    cy = p.y + p.h * 0.46;
    scale = Math.min(p.w, p.h) * (paired ? 0.26 : 0.31) * view.zoom;
  } else {
    const capH = placed ? placed.block.h : 0;
    cx = w * 0.48;
    cy = capH * 0.42 + h * 0.5;
    scale = Math.min(w, Math.max(120, h - capH * 0.35)) * (paired ? 0.2 : 0.26) * view.zoom;
  }
  const N = {
    x: (v) => (v - model.rx[0]) / (model.rx[1] - model.rx[0]) * 2 - 1,
    y: (v) => (v - model.ry[0]) / (model.ry[1] - model.ry[0]) * 2 - 1,
    z: (v) => (v - model.rz[0]) / (model.rz[1] - model.rz[0]) * 2 - 1,
  };
  function W(nx, ny, nz) {
    const p = project(nx, ny, nz, now.elev, now.azim);
    return { x: cx + p.sx * scale, y: cy - p.sy * scale, z: p.depth };
  }
  const P = (x, y, z) => W(N.x(x), N.y(y), N.z(z));

  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "#e8eef3";
  ctx.lineWidth = 1;
  ctx.beginPath();
  const C = {};
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    C[`${x},${y},${z}`] = W(x, y, z);
  }
  function seg(a, b) {
    ctx.moveTo(C[a].x, C[a].y);
    ctx.lineTo(C[b].x, C[b].y);
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) seg(`${x},${y},-1`, `${x},${y},1`);
  for (const x of [-1, 1]) for (const z of [-1, 1]) seg(`${x},-1,${z}`, `${x},1,${z}`);
  for (const y of [-1, 1]) for (const z of [-1, 1]) seg(`-1,${y},${z}`, `1,${y},${z}`);
  ctx.stroke();

  function axis(axisName, color, ticks, map) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.6;
    const a = map(ticks.lo), b = map(ticks.hiEdge);
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
    if (L < 56) { ctx.globalAlpha = 1; return; }
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.font = `600 28px ${FONT}`;
    const tw = ctx.measureText(axisName).width;
    let lx = b.x + dx / L * 28, ly = b.y + dy / L * 28;
    const padX = tw / 2 + 4, padY = 16;
    const bounds = placed && placed.side ? placed.plot : { x: 0, y: 0, w, h };
    lx = clamp(lx, bounds.x + padX, bounds.x + bounds.w - padX);
    ly = clamp(ly, bounds.y + padY, bounds.y + bounds.h - padY);
    ctx.fillStyle = "rgba(248,250,252,0.9)";
    ctx.fillRect(lx - tw / 2 - 6, ly - 18, tw + 12, 36);
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(axisName, lx, ly);
    ctx.font = `600 20px ${FONT}`;
    ctx.fillStyle = COL.ink;
    const span = ticks.hiEdge - ticks.lo || 1;
    for (const t of ticks.values) {
      if (t < ticks.lo + span * 0.12) continue;
      const p = map(t);
      ctx.fillText(tickText(t), p.x + (-dy / L) * 24, p.y + (dx / L) * 24);
    }
  }
  const xt = niceTicks(model.rx[0], model.rx[1], 3);
  const yt = niceTicks(model.ry[0], model.ry[1], 3);
  const zt = niceTicks(model.rz[0], model.rz[1], 3);
  axis(model.xl, COL.blue, { lo: model.rx[0], hiEdge: model.rx[1], values: xt }, (v) => W(N.x(v), -1, -1));
  axis(model.yl, COL.teal, { lo: model.ry[0], hiEdge: model.ry[1], values: yt }, (v) => W(-1, N.y(v), -1));
  axis(model.zl, COL.purple, { lo: model.rz[0], hiEdge: model.rz[1], values: zt }, (v) => W(-1, -1, N.z(v)));

  if (now.rays > 0.02) {
    const t = now.rays;
    ctx.globalAlpha = 0.16 * t;
    let quad;
    if (face === "xz") quad = [[model.x0, model.ry[0], model.rz[0]], [model.x1, model.ry[0], model.rz[0]], [model.x1, model.ry[0], model.rz[1]], [model.x0, model.ry[0], model.rz[1]]];
    if (face === "xy") quad = [[model.x0, model.y0, model.rz[0]], [model.x1, model.y0, model.rz[0]], [model.x1, model.y1, model.rz[0]], [model.x0, model.y1, model.rz[0]]];
    if (face === "yz") quad = [[model.rx[0], model.y0, model.rz[0]], [model.rx[0], model.y1, model.rz[0]], [model.rx[0], model.y1, model.rz[1]], [model.rx[0], model.y0, model.rz[1]]];
    ctx.beginPath();
    quad.forEach((q, i) => {
      const p = P(q[0], q[1], q[2]);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = "#b7d4cf";
    ctx.fill();
    for (let i = 0; i < model.n; i++) {
      const x = model.x[i], y = model.y[i], z = model.z[i];
      let sx = x, sy = y, sz = z;
      if (face === "xz") sy = y + (model.ry[0] - y) * t;
      if (face === "xy") sz = z + (model.rz[0] - z) * t;
      if (face === "yz") sx = x + (model.rx[0] - x) * t;
      const a = P(x, y, z), b = P(sx, sy, sz);
      const hot = i === model.hi;
      ctx.lineCap = "round";
      ctx.globalAlpha = (hot ? 1 : RESID.massAlpha) * t;
      ctx.strokeStyle = hot ? COL.orange : RESID.mass;
      ctx.lineWidth = hot ? RESID.markWidth : RESID.massWidth;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      if (hot) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = COL.orange;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 4.5, 0, 7);
        ctx.fill();
      }
    }
    if (now.line > 0.25) {
      const pair = facePair();
      const a0 = Math.min(...pair.a), a1 = Math.max(...pair.a);
      ctx.globalAlpha = Math.min(1, now.line);
      ctx.strokeStyle = COL.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let k = 0; k <= 24; k++) {
        const av = a0 + (a1 - a0) * k / 24;
        const bv = pair.fit.coef[0] + pair.fit.coef[1] * av;
        const p = face === "xz" ? P(av, model.ry[0], bv)
          : face === "xy" ? P(av, bv, model.rz[0])
          : P(model.rx[0], av, bv);
        if (k === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  if (now.plane > 0.02) {
    const g = 11;
    const tris = [];
    for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) {
      const xa = model.x0 + (model.x1 - model.x0) * i / g;
      const xb = model.x0 + (model.x1 - model.x0) * (i + 1) / g;
      const ya = model.y0 + (model.y1 - model.y0) * j / g;
      const yb = model.y0 + (model.y1 - model.y0) * (j + 1) / g;
      const zAt = (xv, yv) => model.plane.coef[0] + model.plane.coef[1] * xv + model.plane.coef[2] * yv;
      const pts = [[xa, ya], [xb, ya], [xb, yb], [xa, yb]].map(([xv, yv]) => P(xv, yv, zAt(xv, yv)));
      const depth = (pts[0].z + pts[1].z + pts[2].z + pts[3].z) / 4;
      tris.push({ pts, depth });
    }
    tris.sort((a, b) => b.depth - a.depth);
    const [pr, pg, pb] = COL.plane;
    ctx.fillStyle = `rgba(${pr},${pg},${pb},${0.38 * now.plane})`;
    ctx.strokeStyle = `rgba(40,89,120,${0.28 * now.plane})`;
    ctx.lineWidth = 0.6;
    for (const t of tris) {
      ctx.beginPath();
      t.pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  if (now.slices > 0.02) {
    ctx.globalAlpha = now.slices;
    ctx.lineWidth = 2.4;
    model.slices.forEach((yv, k) => {
      ctx.strokeStyle = COL.slices[k];
      ctx.beginPath();
      for (let i = 0; i <= 28; i++) {
        const xv = model.x0 + (model.x1 - model.x0) * i / 28;
        const zv = model.plane.coef[0] + model.plane.coef[1] * xv + model.plane.coef[2] * yv;
        const p = P(xv, yv, zv);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    });
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = COL.blue;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i <= 28; i++) {
      const xv = model.x0 + (model.x1 - model.x0) * i / 28;
      const zv = model.zx.coef[0] + model.zx.coef[1] * xv;
      const p = P(xv, model.my, zv);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  if (now.stems > 0.02) {
    ctx.lineCap = "round";
    for (let i = 0; i < model.n; i++) {
      const z1 = model.z[i];
      const z0 = z1 + (model.plane.fitted[i] - z1) * now.stems;
      const a = P(model.x[i], model.y[i], z1);
      const b = P(model.x[i], model.y[i], z0);
      const hot = i === model.hi;
      ctx.strokeStyle = hot ? COL.orange : RESID.mass;
      ctx.globalAlpha = hot ? 1 : RESID.massAlpha;
      ctx.lineWidth = hot ? RESID.markWidth : RESID.massWidth;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  if (now.peel > 0.02) {
    const i = model.hi;
    const t = now.peel;
    const x = model.x[i], y = model.y[i], z = model.z[i];
    const xh = x + (model.xy.fitted[i] - x) * t;
    const zh = z + (model.zy.fitted[i] - z) * t;
    const p = P(x, y, z), px = P(xh, y, z), pz = P(x, y, zh);
    ctx.lineCap = "round";
    ctx.lineWidth = RESID.markWidth;
    ctx.strokeStyle = RESID.teal;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(px.x, px.y); ctx.stroke();
    ctx.strokeStyle = RESID.purple;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(pz.x, pz.y); ctx.stroke();
  }

  screenPts.length = 0;
  const order = [];
  for (let i = 0; i < model.n; i++) {
    if (i === model.hi) continue;
    order.push({ i, p: P(model.x[i], model.y[i], model.z[i]) });
  }
  order.sort((a, b) => b.p.z - a.p.z);
  const dot = pointSize(Math.min(w, h), 780, 7.2);
  for (const o of order) {
    screenPts.push({ i: o.i, x: o.p.x, y: o.p.y });
    ctx.beginPath();
    ctx.fillStyle = COL.blue;
    ctx.globalAlpha = DOT_ALPHA;
    ctx.arc(o.p.x, o.p.y, dot.r, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const hp = P(model.x[model.hi], model.y[model.hi], model.z[model.hi]);
  screenPts.push({ i: model.hi, x: hp.x, y: hp.y });
  ctx.beginPath();
  ctx.fillStyle = COL.orange;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = dot.stroke;
  ctx.arc(hp.x, hp.y, dot.hi, 0, 7);
  ctx.fill();
  ctx.stroke();

  if (step === "cloud" || step === "plane" || step === "peel") {
    const label = `${tickText(model.x[model.hi])}  ${tickText(model.y[model.hi])}  ${tickText(model.z[model.hi])}`;
    ctx.font = `600 24px ${FONT}`;
    ctx.fillStyle = COL.orange;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(label, hp.x + 12, hp.y - 10);
  }

  if (placed) paintReadout(ctx, placed, "#f8fafc");
}

function clauseParts(text) {
  const parts = [];
  let buf = "";
  let depth = 0;
  for (const ch of Array.from(text)) {
    if (ch === "(" || ch === "（") depth++;
    if ((ch === ")" || ch === "）") && depth) depth--;
    buf += ch;
    if (depth === 0 && "，,、；;+＋".includes(ch)) {
      parts.push(buf);
      buf = "";
    }
  }
  if (buf) parts.push(buf);
  return parts.filter((p) => p.length);
}

function wrapClauses(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return [text];
  const parts = clauseParts(text);
  const lines = [];
  let buf = "";
  const width = (s) => ctx.measureText(s).width;
  for (const part of parts) {
    const piece = part.replace(/^\s+/, "");
    if (!buf) { buf = piece; continue; }
    if (width(buf + piece) <= max) { buf += piece; continue; }
    const prev = clauseParts(buf);
    const glued = (prev.length ? prev[prev.length - 1] : "") + piece;
    if (width(piece) < 88 && prev.length >= 2 && width(glued) <= max) {
      prev.pop();
      const head = prev.join("").replace(/^\s+/, "");
      if (head && width(head) <= max) {
        lines.push(head);
        buf = glued.replace(/^\s+/, "");
        continue;
      }
    }
    lines.push(buf);
    buf = piece;
  }
  if (buf) lines.push(buf);
  const out = [];
  for (const line of lines) {
    if (width(line) <= max) out.push(...packTokens(ctx, line, max));
    else out.push(...packTokens(ctx, line, max));
  }
  for (let i = 0; i < out.length - 1; i++) {
    const m = out[i].match(/[+＋]\s*$/);
    if (!m) continue;
    const head = out[i].slice(0, -m[0].length).trimEnd();
    const next = `${m[0].trim()} ${out[i + 1].replace(/^\s+/, "")}`;
    if (head && width(head) <= max && width(next) <= max) {
      out[i] = head;
      out[i + 1] = next;
    }
  }
  return out;
}

function packTokens(ctx, text, max) {
  const chars = Array.from(text);
  const tokens = [];
  for (let i = 0; i < chars.length; i++) {
    let j = i;
    if ((chars[j] === "−" || chars[j] === "-") && j + 1 < chars.length && /[0-9.]/.test(chars[j + 1])) j++;
    const start = j;
    while (j < chars.length && /[0-9.]/.test(chars[j])) j++;
    if (j > start && chars.slice(start, j).some((c) => /[0-9]/.test(c))) {
      tokens.push(chars.slice(i, j).join(""));
      i = j - 1;
    } else tokens.push(chars[i]);
  }
  const lines = [];
  let buf = "";
  const width = (s) => ctx.measureText(s).width;
  for (const tok of tokens) {
    if (buf && width(buf + tok) > max) {
      lines.push(buf.replace(/\s+$/, ""));
      buf = tok.trim() ? tok : "";
    } else buf += tok;
  }
  if (buf) lines.push(buf.replace(/\s+$/, ""));
  if (lines.length >= 2 && /^\s*\p{Script=Han}{1,2}$/u.test(lines[lines.length - 1])) {
    const prev = Array.from(lines[lines.length - 2]);
    if (prev.length > 2 && /\p{Script=Han}/u.test(prev[prev.length - 1])) {
      const moved = prev.pop();
      lines[lines.length - 2] = prev.join("").replace(/\s+$/, "");
      lines[lines.length - 1] = moved + lines[lines.length - 1].trim();
    }
  }
  return lines.filter((s) => s.length);
}

function layoutCaption(ctx, lines, width, size) {
  ctx.font = `600 ${size}px ${FONT}`;
  const max = Math.max(80, width - 28);
  const wrapped = [];
  for (const line of lines) {
    for (const text of wrapClauses(ctx, line.text, max)) wrapped.push({ text, color: line.color });
  }
  const lh = size + 8;
  return { wrapped, h: 12 + wrapped.length * lh + 8, lh, size };
}

function caption(ctx, x, y, w, lines, size, fill) {
  const block = layoutCaption(ctx, lines, w, size);
  paintCaption(ctx, x, y, w, block, fill);
  return block.h;
}

// Keep each sentence on its own line and keep the font size. When that block
// would squeeze the figure, move the sentences beside it so the figure keeps
// the height.
function planReadout(ctx, area, lines, size) {
  const top = layoutCaption(ctx, lines, area.w, size);
  const below = Math.max(0, area.h - top.h);
  const topFigure = Math.min(area.w, below);
  const keepTop = topFigure >= 180 && top.h <= area.h * 0.4;
  if (keepTop) {
    return {
      side: false,
      block: top,
      cap: { x: area.x, y: area.y, w: area.w },
      plot: { x: area.x, y: area.y + top.h, w: area.w, h: Math.max(28, below) },
    };
  }
  const captionFloor = Math.min(220, Math.max(150, area.w * 0.34));
  const plotW = Math.max(150, Math.min(area.w - captionFloor, Math.max(area.h, Math.round(area.w * 0.48))));
  const col = Math.max(120, area.w - plotW);
  const block = layoutCaption(ctx, lines, col, size);
  return {
    side: true,
    block,
    cap: { x: area.x, y: area.y, w: col },
    plot: { x: area.x + col, y: area.y, w: Math.max(28, area.w - col), h: area.h },
  };
}
function paintReadout(ctx, placed, fill) {
  if (placed.side) {
    ctx.save();
    ctx.fillStyle = fill || "#fff";
    ctx.fillRect(placed.cap.x, placed.cap.y, placed.cap.w, placed.plot.h);
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(placed.cap.x + placed.cap.w - 0.5, placed.cap.y);
    ctx.lineTo(placed.cap.x + placed.cap.w - 0.5, placed.cap.y + placed.plot.h);
    ctx.stroke();
    ctx.restore();
    paintCaption(ctx, placed.cap.x, placed.cap.y, placed.cap.w, placed.block, fill, false);
    return placed.plot;
  }
  paintCaption(ctx, placed.cap.x, placed.cap.y, placed.cap.w, placed.block, fill, true);
  return placed.plot;
}

function paintCaption(ctx, x, y, w, block, fill, rule = true) {
  ctx.save();
  ctx.fillStyle = fill || "#fff";
  ctx.fillRect(x, y, w, block.h);
  if (rule) {
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + block.h - 0.5);
    ctx.lineTo(x + w, y + block.h - 0.5);
    ctx.stroke();
  }
  ctx.font = `600 ${block.size}px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  block.wrapped.forEach((line, i) => {
    ctx.fillStyle = line.color || COL.ink;
    ctx.fillText(line.text, x + 14, y + 12 + block.lh * i + block.lh / 2);
  });
  ctx.restore();
}

function planeLines() {
  const m = model.tests.full;
  return [
    { text: `${model.zl} = b0 + b1 ${model.xl} + b2 ${model.yl}`, color: COL.ink },
    { text: "= " + eqSigned(m.coef[0], [[m.coef[1], model.xl], [m.coef[2], model.yl]]), color: COL.ink },
    { text: `R² = ${fnum(m.r2, 3)}，F(2, ${m.df_resid}) = ${m.F.toFixed(2)}`, color: COL.ink },
    pLine(m.pF),
    { text: `b1 ${model.xl} = ${b3(m.coef[1])}，${fp(m.p[1])}，${judged(m.p[1])}`, color: pColor(m.p[1]) },
    { text: `b2 ${model.yl} = ${b3(m.coef[2])}，${fp(m.p[2])}，${judged(m.p[2])}`, color: pColor(m.p[2]) },
  ];
}

function slice3dLines() {
  const m = model.tests.full;
  return [
    { text: `固定${model.yl}，交线斜率都是 β${model.xl} = ${b3(m.coef[1])}`, color: COL.ink },
    pLine(m.p[1]),
  ];
}

function faceLines() {
  const pair = facePair();
  const lines = [
    { text: `r = Σ z${pair.al} · z${pair.bl} / n`, color: COL.ink },
    { text: `r(${pair.test.df}) = ${fnum(pair.test.r, 3)}，${fp(pair.test.p)}，${judged(pair.test.p)}`, color: pColor(pair.test.p) },
  ];
  if (step === "corr") {
    const [b0, b] = pair.reg.coef;
    lines.push({ text: `${pair.bl} = ${eqSigned(b0, [[b, pair.al]])}`, color: COL.ink });
    lines.push({ text: `斜率 b = ${b3(b)}，p 与 r 相同`, color: COL.ink });
  }
  return lines;
}

function sliceLines() {
  const simple = model.tests.onlyX;
  const held = model.tests.full;
  return [
    { text: `只用${model.xl}：${model.zl} = ${eqSigned(simple.coef[0], [[simple.coef[1], model.xl]])}`, color: COL.ink },
    { text: `b = ${b3(simple.coef[1])}，${fp(simple.p[1])}，${judged(simple.p[1])}`, color: pColor(simple.p[1]) },
    { text: `固定${model.yl} = k：${model.zl} = (b0 + b2 k) + b1 ${model.xl}`, color: COL.ink },
    { text: `b1 = ${b3(held.coef[1])}，${fp(held.p[1])}，${judged(held.p[1])}`, color: pColor(held.p[1]) },
  ];
}

function peelLines(symbol, reg, test) {
  return [
    { text: `${symbol} = ${eqSigned(reg.coef[0], [[reg.coef[1], model.yl]])} + ${symbol}⊥`, color: COL.ink },
    { text: `r(${test.df}) = ${fnum(test.r, 3)}，${fp(test.p)}，${judged(test.p)}`, color: pColor(test.p) },
    { text: `${symbol}⊥ = 观测 − 由${model.yl}做的预测`, color: COL.ink },
  ];
}

function partialLines() {
  const pc = model.tests.partial;
  const b = model.tests.full.coef[1];
  return [
    { text: `偏相关 r(${model.xl}⊥, ${model.zl}⊥)`, color: COL.ink },
    { text: `r(${pc.df}) = ${fnum(pc.r, 3)}，${fp(pc.p)}，${judged(pc.p)}`, color: pColor(pc.p) },
    { text: `斜率 b = ${b3(b)} = β${model.xl}`, color: COL.ink },
  ];
}

function semiLines() {
  const sr = model.r.semi;
  const delta = model.tests.full.r2 - model.tests.onlyY.r2;
  const p = model.tests.full.p[1];
  return [
    { text: `半偏 sr = r(${model.xl}⊥, ${model.zl}) = ${fnum(sr, 3)}`, color: COL.ink },
    pLine(p, "，与偏相关同一个 p"),
    { text: `sr² = ΔR² = ${fnum(delta, 4)}`, color: COL.ink },
  ];
}
function d3(v) {
  if (!isFinite(v)) return "";
  let s = Math.abs(v).toFixed(3);
  if (Math.abs(v) < 1) s = s.replace(/^0/, "");
  return (v < 0 ? "−" : "") + s;
}
function shownSquare(r) {
  const rText = d3(r);
  const r2Text = d3(r * r);
  const squared = d3(Number(r.toFixed(3)) ** 2);
  return { rText, r2Text, ok: squared === r2Text };
}
function totalSentence(fullR2, names) {
  const shown = Number(fullR2.toFixed(3));
  const pct = (shown * 100).toFixed(1);
  return `${names}一共解释了${model.zl}变异的 ${pct}%（R² = ${d3(fullR2)}）`;
}
function entryOrder() {
  const full = model.tests.full;
  const yFirst = !xFirst;
  const first = yFirst ? model.yl : model.xl;
  const added = yFirst ? model.xl : model.yl;
  const zero = yFirst ? model.tests.yz : model.tests.xz;
  const baseR2 = yFirst ? model.tests.onlyY.r2 : model.tests.onlyX.r2;
  const fullR2 = full.r2;
  const delta = fullR2 - baseR2;
  const money = { baseText: d3(baseR2), fullText: d3(fullR2), deltaText: d3(delta) };
  const zeroR = d3(zero.r);
  const zeroSq = { ok: d3(Number(zero.r.toFixed(3)) ** 2) === money.baseText, rText: zeroR };
  const semiR = yFirst ? model.r.semi : model.r.semiX;
  const semiRText = d3(semiR);
  const addsUp = d3(Number(fullR2.toFixed(3)) - Number(baseR2.toFixed(3))) === money.deltaText;
  return {
    first, added, control: first, money, zeroSq,
    semiSq: { ok: d3(Number(semiR.toFixed(3)) ** 2) === money.deltaText, rText: semiRText },
    partial: yFirst ? model.tests.partial : model.tests.partialX,
    u: yFirst ? model.u : model.yu,
    v: yFirst ? model.v : model.zv,
    partialFit: yFirst ? model.partialFit : model.partialFitX,
    semiFit: yFirst ? model.semiFit : model.semiFitX,
    beta: yFirst ? full.coef[1] : full.coef[2],
    p: yFirst ? full.p[1] : full.p[2],
    zeroEq: zeroSq.ok
      ? `零阶 r(${first}, ${model.zl})² = (${zeroR})² = ${money.baseText}`
      : `零阶 r(${first}, ${model.zl}) = ${zeroR}，r² = ${money.baseText}`,
    deltaEq: addsUp
      ? `ΔR²${added} = ${money.fullText} − ${money.baseText} = ${money.deltaText}`
      : `ΔR²${added} = ${money.deltaText}`,
    baseName: first,
    df: full.df_resid,
    totalText: totalSentence(fullR2, `${model.xl}和${model.yl}`),
    baseR2, delta, fullR2,
  };
}
function r2Phrase(sq) {
  return sq.ok ? `r² = (${sq.rText})² = ${sq.r2Text}` : `r² = ${sq.r2Text}`;
}
function orderPartialLines(o) {
  const sq = shownSquare(o.partial.r);
  return [
    { text: `偏相关 r(${o.added}⊥${o.control}, ${model.zl}⊥${o.control})`, color: COL.ink },
    { text: `r(${o.partial.df}) = ${sq.rText}，${r2Phrase(sq)}，${fp(o.p)}，${judged(o.p)}`, color: pColor(o.p) },
    { text: `斜率 b = ${b3(o.beta)} = β${o.added}`, color: COL.ink },
  ];
}
function orderSemiLines(o) {
  const sq = o.semiSq;
  const r2 = sq.ok ? `r² = (${sq.rText})² = ${o.money.deltaText} = ΔR²` : `r² = ${o.money.deltaText} = ΔR²`;
  return [
    { text: `半偏 r(${o.added}⊥${o.control}, ${model.zl}) = ${sq.rText}`, color: COL.ink },
    { text: r2, color: COL.ink },
    pLine(o.p, "，与偏相关同一个 p"),
  ];
}

function otherPredictor() {
  if (kind === "phone") return { name: "锻炼", data: CLASS.exercise };
  if (kind === "exercise") return { name: "手机", data: CLASS.screen_time };
  return null;
}
function twoModel() {
  const extra = otherPredictor();
  if (!extra) return null;
  const controls = [model.y, extra.data];
  const ux = Stats.ols(controls, model.x).resid;
  const vz = Stats.ols(controls, model.z).resid;
  const full = Stats.ols(controls.concat([model.x]), model.z);
  const base = Stats.ols(controls, model.z);
  const delta = full.r2 - base.r2;
  const money = { baseText: d3(base.r2), fullText: d3(full.r2), deltaText: d3(delta) };
  const addsUp = d3(Number(full.r2.toFixed(3)) - Number(base.r2.toFixed(3))) === money.deltaText;
  const sr = Stats.semiPartialCorr(model.x, model.z, controls);
  return {
    names: model.yl + "+" + extra.name,
    added: model.xl,
    baseName: model.yl + "+" + extra.name,
    ux, vz,
    partial: Stats.partialCorr(model.x, model.z, controls),
    sr,
    semiSq: { ok: d3(Number(Number(sr).toFixed(3)) ** 2) === money.deltaText, rText: d3(sr) },
    b: full.coef[3],
    p: full.p[3],
    baseR2: base.r2,
    delta,
    fullR2: full.r2,
    money,
    df: full.df_resid,
    deltaEq: addsUp
      ? `ΔR²${model.xl} = ${money.fullText} − ${money.baseText} = ${money.deltaText}`
      : `ΔR²${model.xl} = ${money.deltaText}`,
    partialFit: ols(vz, [ux]),
    semiFit: ols(model.z, [ux]),
    totalText: totalSentence(full.r2, `${model.xl}、${model.yl}和${extra.name}`),
  };
}
function hierPair() {
  const yFirst = !xFirst;
  const name = yFirst ? model.yl : model.xl;
  const added = yFirst ? model.xl : model.yl;
  const xs = yFirst ? model.y : model.x;
  const reg = yFirst ? model.tests.onlyY : model.tests.onlyX;
  const full = model.tests.full;
  const baseN = Number(reg.r2.toFixed(3));
  const fullN = Number(full.r2.toFixed(3));
  const dN = Number((fullN - baseN).toFixed(3));
  return {
    name, added, xs, reg, full,
    bFirst: yFirst ? full.coef[2] : full.coef[1],
    bAdd: yFirst ? full.coef[1] : full.coef[2],
    pFirst: yFirst ? full.p[2] : full.p[1],
    pAdd: yFirst ? full.p[1] : full.p[2],
    baseN, fullN, dN,
  };
}
function twoPartialLines(m) {
  const sq = shownSquare(m.partial.r);
  return [
    { text: `偏相关 r(${model.xl}⊥${m.names}, ${model.zl}⊥${m.names})`, color: COL.ink },
    { text: `r(${m.partial.df}) = ${sq.rText}，${r2Phrase(sq)}，${fp(m.p)}，${judged(m.p)}`, color: pColor(m.p) },
    { text: `斜率 b = ${b3(m.b)} = β${model.xl}`, color: COL.ink },
  ];
}
function twoSemiLines(m) {
  const sq = shownSquare(m.sr);
  const deltaText = d3(m.delta);
  const r2 = sq.ok && sq.r2Text === deltaText ? `r² = (${sq.rText})² = ${deltaText} = ΔR²` : `r² = ${deltaText} = ΔR²`;
  return [
    { text: `半偏 r(${model.xl}⊥${m.names}, ${model.zl}) = ${d3(m.sr)}`, color: COL.ink },
    { text: r2, color: COL.ink },
    pLine(m.p, "，与偏相关同一个 p"),
  ];
}

function plotArea(ctx, area, xr, yr, xlab, ylab, square = true) {
  const room = Math.min(area.w, area.h);
  const box = room >= 340
    ? { l: 108, r: 64, t: 28, b: 78, tick: 22, title: 28, ylab: 78, xlab: 42 }
    : room >= 230
      ? { l: 78, r: 28, t: 14, b: 54, tick: 18, title: 22, ylab: 52, xlab: 28 }
      : { l: 64, r: 14, t: 8, b: 44, tick: 18, title: 22, ylab: 46, xlab: 24 };
  let pw = area.w - box.l - box.r;
  let ph = area.h - box.t - box.b;
  if (pw < 48) { box.l = 52; box.r = 12; pw = Math.max(24, area.w - box.l - box.r); }
  if (ph < 48) { box.t = 8; box.b = 36; ph = Math.max(24, area.h - box.t - box.b); }
  let ox = area.x + box.l;
  let oy = area.y + box.t;
  if (square) {
    const side = Math.min(pw, ph);
    ox += (pw - side) / 2;
    oy += (ph - side) / 2;
    pw = side;
    ph = side;
  }
  const X = (v) => ox + (v - xr[0]) / (xr[1] - xr[0]) * pw;
  const Y = (v) => oy + (yr[1] - v) / (yr[1] - yr[0]) * ph;
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(X(xr[0]), Y(yr[0]));
  ctx.lineTo(X(xr[1]), Y(yr[0]));
  ctx.moveTo(X(xr[0]), Y(yr[0]));
  ctx.lineTo(X(xr[0]), Y(yr[1]));
  ctx.stroke();
  ctx.font = `600 ${box.tick}px ${FONT}`;
  ctx.fillStyle = COL.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const t of niceTicks(xr[0], xr[1], 4)) {
    if (t < xr[0] + (xr[1] - xr[0]) * 0.04 || t > xr[1] - (xr[1] - xr[0]) * 0.04) continue;
    ctx.fillText(tickText(t), X(t), Y(yr[0]) + 10);
  }
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const t of niceTicks(yr[0], yr[1], 4)) {
    if (t < yr[0] + (yr[1] - yr[0]) * 0.05 || t > yr[1] - (yr[1] - yr[0]) * 0.05) continue;
    ctx.fillText(tickText(t), X(xr[0]) - 12, Y(t));
  }
  ctx.font = `600 ${box.title}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(xlab, ox + pw / 2, oy + ph + box.xlab);
  ctx.save();
  ctx.translate(ox - Math.min(box.ylab, box.l - 12), oy + ph / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textBaseline = "middle";
  ctx.fillText(ylab, 0, 0);
  ctx.restore();
  return {
    X, Y, side: pw,
    m: {
      l: ox - area.x,
      t: oy - area.y,
      r: area.x + area.w - (ox + pw),
      b: area.y + area.h - (oy + ph),
    },
  };
}

const DOT_ALPHA = 0.75;
function pointSize(span, fullSpan, fullR) {
  const k = clamp(span / fullSpan, 0.4, 1);
  return { r: fullR * k, hi: fullR * (12 / 6.5) * k, stroke: Math.max(1.15, 2.4 * k) };
}
function dots(ctx, X, Y, xs, ys, color, side) {
  const { r, hi, stroke } = pointSize(side || 520, 520, 6.5);
  hit2.length = 0;
  ctx.fillStyle = color || COL.blue;
  for (let i = 0; i < xs.length; i++) {
    if (i === model.hi) continue;
    const x = X(xs[i]), y = Y(ys[i]);
    hit2.push({ i, x, y });
    ctx.globalAlpha = DOT_ALPHA;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const x = X(xs[model.hi]), y = Y(ys[model.hi]);
  hit2.push({ i: model.hi, x, y });
  ctx.beginPath();
  ctx.fillStyle = COL.orange;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = stroke;
  ctx.arc(x, y, hi, 0, 7);
  ctx.fill();
  ctx.stroke();
  return { x, y };
}

function clipPlot(ctx, area, sc) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x + sc.m.l, area.y + sc.m.t, area.w - sc.m.l - sc.m.r, area.h - sc.m.t - sc.m.b);
  ctx.clip();
}

function drawLine(ctx, sc, xr, coef, color, width, dash) {
  const x0 = xr[0], x1 = xr[1];
  const y0 = coef[0] + coef[1] * x0, y1 = coef[0] + coef[1] * x1;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(sc.X(x0), sc.Y(y0));
  ctx.lineTo(sc.X(x1), sc.Y(y1));
  ctx.stroke();
  ctx.restore();
}

function tag(ctx, x, y, text, color, anchor) {
  ctx.font = `600 24px ${FONT}`;
  const w = ctx.measureText(text).width;
  const align = anchor || "left";
  const left = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.fillRect(left - 5, y - 16, w + 10, 32);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

function facePair() {
  if (face === "xy") return { a: model.x, b: model.y, al: model.xl, bl: model.yl, r: model.r.xy, prod: model.prod.xy, fit: model.yx, ma: model.mx, mb: model.my, test: model.tests.xy, reg: model.tests.yOnX };
  if (face === "yz") return { a: model.y, b: model.z, al: model.yl, bl: model.zl, r: model.r.yz, prod: model.prod.yz, fit: model.zy, ma: model.my, mb: model.mz, test: model.tests.yz, reg: model.tests.onlyY };
  return { a: model.x, b: model.z, al: model.xl, bl: model.zl, r: model.r.xz, prod: model.prod.xz, fit: model.zx, ma: model.mx, mb: model.mz, test: model.tests.xz, reg: model.tests.onlyX };
}

function drawFace(ctx, w, h) {
  const pair = facePair();
  const strip = step === "corr" ? 168 : 0;
  const placed = planReadout(ctx, { x: 0, y: 0, w, h: h - strip }, faceLines(), 22);
  paintReadout(ctx, placed, "#fff");
  const area = placed.plot;
  const xr = padded(pair.a, 0.08), yr = padded(pair.b, 0.1);
  const sc = plotArea(ctx, area, xr, yr, pair.al, pair.bl);
  if (now.line > 0.05) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, now.line);
    clipPlot(ctx, area, sc);
    drawLine(ctx, sc, xr, pair.fit.coef, COL.ink, 3.2);
    ctx.restore();
  }
  if (now.bars > 0.08) {
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sc.X(pair.ma), sc.Y(yr[0])); ctx.lineTo(sc.X(pair.ma), sc.Y(yr[1]));
    ctx.moveTo(sc.X(xr[0]), sc.Y(pair.mb)); ctx.lineTo(sc.X(xr[1]), sc.Y(pair.mb));
    ctx.stroke();
    ctx.setLineDash([]);
    const hx = pair.a[model.hi], hy = pair.b[model.hi];
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = COL.orange;
    ctx.fillRect(Math.min(sc.X(pair.ma), sc.X(hx)), Math.min(sc.Y(pair.mb), sc.Y(hy)), Math.abs(sc.X(hx) - sc.X(pair.ma)), Math.abs(sc.Y(hy) - sc.Y(pair.mb)));
    ctx.restore();
  }
  dots(ctx, sc.X, sc.Y, pair.a, pair.b, undefined, sc.side);
  if (strip && now.bars > 0.02) drawProducts(ctx, pair, w, h, strip);
}

function drawProducts(ctx, pair, w, h, strip) {
  const prods = pair.prod;
  const order = prods.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const abs = prods.map((v) => Math.abs(v)).sort((a, b) => a - b);
  const max = Math.max(1.1, abs[Math.floor(abs.length * 0.94)] || 1);
  const top = h - strip + 16, bot = h - 14, mid = (top + bot) / 2;
  const left = 54, right = w - 16;
  const slot = (right - left) / order.length;
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left, mid); ctx.lineTo(right, mid); ctx.stroke();
  const grow = Math.min(1, now.bars);
  const room = mid - top - 4;
  for (let k = 0; k < order.length; k++) {
    const { v, i } = order[k];
    const x = left + slot * k;
    const bh = Math.min(room, (Math.abs(v) / max) * room) * grow;
    ctx.fillStyle = i === model.hi ? COL.orange : (v >= 0 ? COL.blue : "#c0846a");
    ctx.globalAlpha = i === model.hi ? 1 : 0.8;
    ctx.fillRect(x, v >= 0 ? mid - bh : mid, Math.max(slot - 0.4, 0.8), bh);
  }
  ctx.globalAlpha = 1;
  const meanP = prods.reduce((s, v) => s + v, 0) / prods.length;
  const my = mid - clamp(meanP / max, -1, 1) * room;
  ctx.strokeStyle = COL.orange;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, my); ctx.lineTo(right, my); ctx.stroke();
  tag(ctx, right - 2, my - 12, "平均 = r = " + fnum(pair.r, 3), COL.orange, "right");
}

function drawSlice(ctx, w, h) {
  const placed = planReadout(ctx, { x: 0, y: 0, w, h }, sliceLines(), 22);
  paintReadout(ctx, placed, "#fff");
  const area = placed.plot;
  const xr = padded(model.x, 0.14);
  const ys = model.z.slice();
  for (const yv of model.slices) {
    ys.push(model.plane.coef[0] + model.plane.coef[1] * model.x0 + model.plane.coef[2] * yv);
    ys.push(model.plane.coef[0] + model.plane.coef[1] * model.x1 + model.plane.coef[2] * yv);
  }
  const yr = padded(ys, 0.1);
  const sc = plotArea(ctx, area, xr, yr, model.xl, model.zl);
  clipPlot(ctx, area, sc);
  ctx.globalAlpha = Math.min(1, now.slices);
  model.slices.forEach((yv, k) => {
    const coef = [model.plane.coef[0] + model.plane.coef[2] * yv, model.plane.coef[1]];
    drawLine(ctx, sc, xr, coef, COL.slices[k], 3.2);
  });
  drawLine(ctx, sc, xr, model.zx.coef, COL.blue, 2.6, [7, 5]);
  ctx.restore();
  dots(ctx, sc.X, sc.Y, model.x, model.z, undefined, sc.side);
  model.slices.forEach((yv, k) => {
    const coef = [model.plane.coef[0] + model.plane.coef[2] * yv, model.plane.coef[1]];
    const xv = model.x1;
    const yvLine = coef[0] + coef[1] * xv;
    tag(ctx, sc.X(xv) - 6, sc.Y(yvLine) - 12, "b = " + b3(model.plane.coef[1]), COL.slices[k], "right");
    tag(ctx, sc.X(model.x0) + 8, sc.Y(coef[0] + coef[1] * model.x0) - 12, model.yl + " = " + tickText(yv), COL.slices[k]);
  });
  const hx = model.x[model.hi], hz = model.z[model.hi];
  const px = sc.X(hx);
  const rightSide = px > area.x + area.w * 0.62;
  tag(ctx, rightSide ? px - 8 : px + 10, sc.Y(hz) - 14, model.yl + " " + tickText(model.y[model.hi]), COL.orange, rightSide ? "right" : "left");
}

function drawPeel(ctx, w, h) {
  const gap = 12;
  const hh = (h - gap) / 2;
  drawOnePeel(ctx, { x: 0, y: 0, w, h: hh }, model.y, model.x, model.yl, model.xl, model.xy, RESID.teal, peelLines(model.xl, model.tests.xOnY, model.tests.xy));
  hitSave();
  drawOnePeel(ctx, { x: 0, y: hh + gap, w, h: hh }, model.y, model.z, model.yl, model.zl, model.zy, RESID.purple, peelLines(model.zl, model.tests.onlyY, model.tests.yz));
  hitMerge();
}
let holdHits = [];
function hitSave() { holdHits = hit2.splice(0, hit2.length); }
function hitMerge() { hit2.push(...holdHits); }

function drawOnePeel(ctx, area, xs, ys, xl, yl, fit, color, lines) {
  const placed = planReadout(ctx, area, lines, 20);
  paintReadout(ctx, placed, "#fff");
  area = placed.plot;
  const xr = padded(xs, 0.08), yr = padded(ys, 0.1);
  const sc = plotArea(ctx, area, xr, yr, xl, yl);
  clipPlot(ctx, area, sc);
  ctx.globalAlpha = RESID.massAlpha * Math.min(1, now.peel);
  ctx.strokeStyle = RESID.mass;
  ctx.lineWidth = RESID.massWidth;
  ctx.lineCap = "butt";
  for (let i = 0; i < model.n; i++) {
    const y1 = ys[i];
    const y0 = y1 + (fit.fitted[i] - y1) * now.peel;
    ctx.beginPath();
    ctx.moveTo(sc.X(xs[i]), sc.Y(y1));
    ctx.lineTo(sc.X(xs[i]), sc.Y(y0));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  drawLine(ctx, sc, xr, fit.coef, COL.ink, 3);
  const i = model.hi;
  const y1 = ys[i], y0 = y1 + (fit.fitted[i] - y1) * now.peel;
  ctx.strokeStyle = color;
  ctx.lineWidth = RESID.markWidth;
  ctx.lineCap = "butt";
  ctx.beginPath();
  ctx.moveTo(sc.X(xs[i]), sc.Y(y1));
  ctx.lineTo(sc.X(xs[i]), sc.Y(y0));
  ctx.stroke();
  ctx.restore();
  dots(ctx, sc.X, sc.Y, xs, ys, undefined, sc.side);
  const resid = (y1 - fit.fitted[i]) * now.peel;
  const px = sc.X(xs[i]), py = sc.Y(y1);
  const text = `${yl}⊥ = ${fnum(resid, 2)}`;
  const spot = placeTag(ctx, area, sc, px, py, text);
  if (spot) tag(ctx, spot.x, spot.y, text, color, spot.anchor);
  else if (placed.side) tag(ctx, placed.cap.x + 14, Math.min(placed.cap.y + placed.block.h + 22, placed.cap.y + placed.plot.h - 16), text, color, "left");
}

function placeTag(ctx, area, sc, px, py, text) {
  ctx.font = `600 24px ${FONT}`;
  const tw = ctx.measureText(text).width;
  const regions = [
    [area.x + sc.m.l + 4, area.x + sc.m.l + sc.side - 4, area.y + sc.m.t + 8, area.y + sc.m.t + sc.side - 8],
    [area.x + 6, area.x + area.w - 6, area.y + 16, area.y + area.h - 8],
  ];
  const tries = [
    [px + 18, py - 36, "left"],
    [px - 18, py - 36, "right"],
    [px + 18, py + 32, "left"],
    [px - 18, py + 32, "right"],
  ];
  for (const [boxL, boxR, boxT, boxB] of regions) {
    for (const [x, y, anchor] of tries) {
      const left = anchor === "right" ? x - tw : x;
      const right = left + tw;
      const top = y - 18;
      const bot = y + 18;
      const clear = right < px - 16 || left > px + 16 || bot < py - 16 || top > py + 16;
      if (clear && left >= boxL && right <= boxR && top >= boxT && bot <= boxB) return { x, y, anchor };
    }
  }
  return null;
}

function drawPartial(ctx, w, h) {
  const placed = planReadout(ctx, { x: 0, y: 0, w, h }, partialLines(), 22);
  paintReadout(ctx, placed, "#fff");
  const area = placed.plot;
  const xr = symRange(model.u), yr = symRange(model.v);
  const sc = plotArea(ctx, area, xr, yr, model.xl + "⊥", model.zl + "⊥");
  crossZero(ctx, sc, xr, yr);
  clipPlot(ctx, area, sc);
  ctx.globalAlpha = Math.min(1, now.partial);
  drawLine(ctx, sc, xr, model.partialFit.coef, COL.ink, 3.2);
  const i = model.hi;
  ctx.setLineDash([7, 4]);
  ctx.lineWidth = RESID.markWidth;
  ctx.lineCap = "butt";
  ctx.strokeStyle = RESID.teal;
  ctx.beginPath();
  ctx.moveTo(sc.X(0), sc.Y(model.v[i]));
  ctx.lineTo(sc.X(model.u[i]), sc.Y(model.v[i]));
  ctx.stroke();
  ctx.strokeStyle = RESID.purple;
  ctx.beginPath();
  ctx.moveTo(sc.X(model.u[i]), sc.Y(0));
  ctx.lineTo(sc.X(model.u[i]), sc.Y(model.v[i]));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  dots(ctx, sc.X, sc.Y, model.u, model.v, undefined, sc.side);
}

function crossZero(ctx, sc, xr, yr) {
  if (xr[0] < 0 && xr[1] > 0 && yr[0] < 0 && yr[1] > 0) {
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sc.X(0), sc.Y(yr[0])); ctx.lineTo(sc.X(0), sc.Y(yr[1]));
    ctx.moveTo(sc.X(xr[0]), sc.Y(0)); ctx.lineTo(sc.X(xr[1]), sc.Y(0));
    ctx.stroke();
  }
}

function panelPlot(ctx, area, lines, ys, yr, ylab, coef, zeroCross, xs, xlab) {
  const xu = xs || model.u;
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.w, area.h);
  ctx.clip();
  const placed = planReadout(ctx, area, lines, 20);
  paintReadout(ctx, placed, "#fff");
  const plot = placed.plot;
  const xr = symRange(xu);
  const sc = plotArea(ctx, plot, xr, yr, xlab || (model.xl + "⊥"), ylab);
  if (zeroCross) crossZero(ctx, sc, xr, yr);
  clipPlot(ctx, plot, sc);
  drawLine(ctx, sc, xr, coef, COL.ink, 3);
  ctx.restore();
  dots(ctx, sc.X, sc.Y, xu, ys, undefined, sc.side);
  ctx.restore();
}

function legendBits(spec) {
  const pBit = { text: `${fp(spec.p)}，${judged(spec.p)}`, color: pColor(spec.p) };
  if (spec.zeroEq) {
    return [
      { swatch: COL.teal, text: spec.zeroEq },
      { swatch: COL.orange, text: spec.deltaEq.replace("ΔR²", "半偏 r² = ΔR²") },
      pBit,
    ];
  }
  return [
    { swatch: COL.teal, text: `R² ${spec.names} ${d3(spec.baseR2)}` },
    { swatch: COL.orange, text: `ΔR² ${model.xl} ${d3(spec.delta)}` },
    pBit,
  ];
}
function placeBits(ctx, bits, w) {
  const gap = 16;
  let chosen = null;
  for (let size = 16; size >= 13; size--) {
    ctx.font = `600 ${size}px ${FONT}`;
    const rows = [[]];
    let used = 0;
    for (const b of bits) {
      const width = (b.swatch ? 20 : 0) + ctx.measureText(b.text).width;
      const row = rows[rows.length - 1];
      const gapNeed = row.length ? gap : 0;
      if (row.length && used + gapNeed + width > w) {
        rows.push([]);
        used = 0;
      }
      const here = rows[rows.length - 1];
      const g2 = here.length ? gap : 0;
      here.push({ ...b, width });
      used += g2 + width;
    }
    chosen = { size, rows, gap };
    if (rows.length <= 1 || size === 13) break;
  }
  return chosen;
}
function drawSemi(ctx, w, h) {
  const m = twoIv ? twoModel() : null;
  const spec = m || entryOrder();
  const placed = placeBits(ctx, legendBits(spec), w - 32);
  const head = showTotal && spec.totalText ? 46 : 0;
  const barH = 12 + head + 40 + placed.rows.length * (placed.size + 8) + 8;
  const gap = 8;
  const ph = (h - barH - gap) / 2;
  const top = { x: 0, y: 0, w, h: ph };
  const bot = { x: 0, y: ph + gap, w, h: ph };
  if (!m) {
    const xlab = `${spec.added}⊥${spec.control}`;
    panelPlot(ctx, top, orderPartialLines(spec), spec.v, symRange(spec.v), `${model.zl}⊥${spec.control}`, spec.partialFit.coef, true, spec.u, xlab);
    const hitsTop = hit2.splice(0, hit2.length);
    panelPlot(ctx, bot, orderSemiLines(spec), model.z, padded(model.z, 0.1), model.zl, spec.semiFit.coef, false, spec.u, xlab);
    hit2.push(...hitsTop);
    drawBar(ctx, 16, h - barH + 8, w - 32, barH - 14, spec, placed);
    return;
  }
  panelPlot(ctx, top, twoPartialLines(m), m.vz, symRange(m.vz), model.zl + "⊥", m.partialFit.coef, true, m.ux, model.xl + "⊥" + m.names);
  const hitsTop = hit2.splice(0, hit2.length);
  panelPlot(ctx, bot, twoSemiLines(m), model.z, padded(model.z, 0.1), model.zl, m.semiFit.coef, false, m.ux, model.xl + "⊥" + m.names);
  hit2.push(...hitsTop);
  drawBar(ctx, 16, h - barH + 8, w - 32, barH - 14, spec, placed);
}

function drawHier2d(canvas) {
  const box = fit(canvas);
  if (box.w < 24) return;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(box.dpr, 0, 0, box.dpr, 0, 0);
  ctx.clearRect(0, 0, box.w, box.h);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, box.w, box.h);
  const hpair = hierPair();
  const reg = hpair.reg;
  const lines = [
    { text: `${model.zl} = ${eqSigned(reg.coef[0], [[reg.coef[1], hpair.name]])}`, color: COL.ink },
    { text: `b = ${b3(reg.coef[1])}，${fp(reg.p[1])}，${judged(reg.p[1])}`, color: pColor(reg.p[1]) },
    { text: `R² = ${d3(reg.r2)}`, color: COL.ink },
  ];
  const placed = planReadout(ctx, { x: 0, y: 0, w: box.w, h: box.h }, lines, 20);
  paintReadout(ctx, placed, "#fff");
  const area = placed.plot;
  const xr = padded(hpair.xs, 0.1), yr = padded(model.z, 0.1);
  const sc = plotArea(ctx, area, xr, yr, hpair.name, model.zl);
  clipPlot(ctx, area, sc);
  drawLine(ctx, sc, xr, reg.coef, COL.ink, 3);
  ctx.restore();
  dots(ctx, sc.X, sc.Y, hpair.xs, model.z, undefined, sc.side);
}
function drawHier3d(canvas) {
  const hpair = hierPair();
  const m = hpair.full;
  const zAt = (x, y) => model.plane.coef[0] + model.plane.coef[1] * x + model.plane.coef[2] * y;
  const x0 = Math.min(...model.x), x1 = Math.max(...model.x);
  const y0 = Math.min(...model.y), y1 = Math.max(...model.y);
  const pts = model.x.map((x, i) => [x, model.y[i], model.z[i]]);
  drawScene(canvas, {
    pts,
    rx: spanOf(model.x, []),
    ry: spanOf(model.y, []),
    rz: spanOf(model.z, [zAt(x0, y0), zAt(x1, y0), zAt(x0, y1), zAt(x1, y1)]),
    grid: [x0, x1, y0, y1],
    fit: model.plane,
    stems: true,
    sheets: [],
    labels: { x: model.xl, y: model.yl, z: model.zl },
    lines: [
      { text: `${model.zl} = ${eqSigned(m.coef[0], [[hpair.bFirst, hpair.name], [hpair.bAdd, hpair.added]])}`, color: COL.ink },
      { text: `b ${hpair.name} = ${b3(hpair.bFirst)}，${fp(hpair.pFirst)}，${judged(hpair.pFirst)}`, color: pColor(hpair.pFirst) },
      { text: `b ${hpair.added} = ${b3(hpair.bAdd)}，${fp(hpair.pAdd)}，${judged(hpair.pAdd)}`, color: pColor(hpair.pAdd) },
      { text: `R² = ${d3(m.r2)}`, color: COL.ink },
      { text: `ΔR² = ${d3(hpair.fullN)} − ${d3(hpair.baseN)} = ${d3(hpair.dN)}，等于${hpair.added}的半偏`, color: COL.ink },
    ],
  });
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawTotalMark(ctx, x, y, span, boxW, text) {
  let size = 16;
  ctx.font = `600 ${size}px ${FONT}`;
  while (size > 13 && ctx.measureText(text).width > boxW) {
    size -= 1;
    ctx.font = `600 ${size}px ${FONT}`;
  }
  const tw = ctx.measureText(text).width;
  const tx = Math.max(x, Math.min(x + Math.max(span, 24) / 2 - tw / 2, x + boxW - tw));
  ctx.fillStyle = COL.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(text, tx, y);
  const lineY = y + size + 5;
  const x2 = x + Math.max(span, 8);
  ctx.strokeStyle = COL.ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x, lineY);
  ctx.lineTo(x2, lineY);
  ctx.moveTo(x, lineY - 1);
  ctx.lineTo(x, lineY + 7);
  ctx.moveTo(x2, lineY - 1);
  ctx.lineTo(x2, lineY + 7);
  ctx.stroke();
}

function drawBar(ctx, x, y, w, h, spec, placed) {
  const r2y = spec ? spec.baseR2 : model.zy.r2;
  const delta = spec ? spec.delta : model.plane.r2 - r2y;
  const fullR2 = spec ? spec.fullR2 : model.plane.r2;
  const maxV = Math.max(0.55, fullR2 + 0.08);
  const head = showTotal && spec && spec.totalText ? 46 : 0;
  const trackY = y + 4 + head;
  const trackH = 40;
  if (head) {
    const span = Math.max(0, (r2y + Math.max(delta, 0)) / maxV * w);
    drawTotalMark(ctx, x, y, span, w, spec.totalText);
  }
  roundRect(ctx, x, trackY, w, trackH, 6);
  ctx.fillStyle = "#eef2f6";
  ctx.fill();
  const gw = Math.max(0, r2y / maxV * w);
  const dw = Math.max(0, delta / maxV * w);
  ctx.save();
  roundRect(ctx, x, trackY, w, trackH, 6);
  ctx.clip();
  ctx.fillStyle = COL.teal;
  ctx.fillRect(x, trackY, gw, trackH);
  ctx.fillStyle = COL.orange;
  ctx.fillRect(x + gw, trackY, dw, trackH);
  ctx.restore();
  ctx.font = `600 22px ${FONT}`;
  ctx.textBaseline = "middle";
  const ordered = spec && spec.zeroEq;
  const greenText = ordered ? spec.money.baseText : d3(r2y);
  const orangeText = (delta >= 0 ? "+" : "") + (ordered ? spec.money.deltaText : d3(delta));
  if (gw > 64) {
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.fillText(greenText, x + gw / 2, trackY + trackH / 2);
  }
  const inside = dw > ctx.measureText(orangeText).width + 12;
  ctx.textAlign = inside ? "center" : "left";
  ctx.fillStyle = inside ? "#fff" : COL.orange;
  const dxLab = inside ? x + gw + dw / 2 : x + gw + dw + 6;
  ctx.fillText(orangeText, dxLab, trackY + trackH / 2);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const bits = placed || placeBits(ctx, legendBits(spec), w);
  ctx.font = `600 ${bits.size}px ${FONT}`;
  let ly = trackY + trackH + 8;
  for (const row of bits.rows) {
    let tx = x;
    for (const bit of row) {
      if (bit.swatch) {
        ctx.fillStyle = bit.swatch;
        ctx.fillRect(tx, ly + 2, 14, 14);
        tx += 20;
      }
      ctx.fillStyle = bit.color || COL.ink;
      ctx.fillText(bit.text, tx, ly);
      tx += ctx.measureText(bit.text).width + bits.gap;
    }
    ly += bits.size + 8;
  }
}

function draw2d() {
  if (step === "vif") { drawScene(c2, VIF.rod); return; }
  if (step === "hier") { drawHier3d(c2); return; }
  const box = fit(c2);
  if (box.w < 24) return;
  const ctx = c2.getContext("2d");
  ctx.setTransform(box.dpr, 0, 0, box.dpr, 0, 0);
  ctx.clearRect(0, 0, box.w, box.h);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, box.w, box.h);
  hit2.length = 0;
  if (step === "project" || step === "corr") drawFace(ctx, box.w, box.h);
  else if (step === "slice") drawSlice(ctx, box.w, box.h);
  else if (step === "peel") drawPeel(ctx, box.w, box.h);
  else if (step === "partial") drawPartial(ctx, box.w, box.h);
  else if (step === "semi") drawSemi(ctx, box.w, box.h);
}

let last = performance.now();
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (goal.spin > 0.5 && !dragging) goal.azim += dt * 16;
  if (dragging) {
    now.elev = goal.elev;
    now.azim = goal.azim;
  } else {
    now.elev = dampAngle(now.elev, goal.elev, dt, 4.5);
    now.azim = dampAngle(now.azim, goal.azim, dt, 4.5);
  }
  view.elev = now.elev;
  view.azim = now.azim;
  for (const k of ["rays", "plane", "stems", "slices", "peel", "partial", "semi", "line", "bars"]) {
    now[k] = damp(now[k], goal[k], dt, 5);
  }
  refreshFaceLabels();
  draw3d();
  draw2d();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.go = (id) => applyStep(id);
window.setData = (k) => setKind(k);
window.setFace = chooseFace;
Object.defineProperty(window, "model", { get: () => model });
