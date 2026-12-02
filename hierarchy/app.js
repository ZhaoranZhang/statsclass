"use strict";

const SETS = [
  ["phone", "手机", "screen_time"],
  ["exercise", "锻炼", "exercise"],
];
const FONT = '"Noto Serif SC","Songti SC","SimSun","WenQuanYi Micro Hei",serif';
const $ = (id) => document.getElementById(id);

function fnum(v, d) {
  const n = Number(v.toFixed(d));
  let s = Math.abs(n).toFixed(d);
  if (Math.abs(n) < 1) s = s.replace(/^0/, "");
  return (n < 0 ? "−" : "") + s;
}
function fp(p) {
  if (p < 0.001) return "p < .001";
  return "p = " + p.toFixed(3).replace(/^0/, "");
}
function judged(p) {
  return p < 0.05 ? "显著" : "不显著";
}
function splitMoney(base, full) {
  const delta = full - base;
  const start = Math.abs(delta) < 0.01 ? 4 : 3;
  for (let d = start; d <= 6; d++) {
    const a = Number(base.toFixed(d));
    const b = Number(full.toFixed(d));
    const g = Number(delta.toFixed(d));
    if (Number((b - a).toFixed(d)) === g) {
      return { d, baseText: fnum(a, d), fullText: fnum(b, d), deltaText: fnum(g, d) };
    }
  }
  const d = 4;
  return {
    d,
    baseText: fnum(base, d),
    fullText: fnum(full, d),
    deltaText: fnum(delta, d),
  };
}
function squareAt(r, d, targetText) {
  const rt = Number(r.toFixed(d));
  const sqText = fnum(Number((rt * rt).toFixed(d)), d);
  if (sqText === targetText) return { ok: true, rText: fnum(rt, d) };
  return { ok: false, rText: fnum(r, 3) };
}

let setKey = "phone";
let twoIv = false;

function modelFor() {
  const set = SETS.find((s) => s[0] === setKey);
  const y = CLASS.depression;
  const x = CLASS[set[2]];
  const sleep = CLASS.psqi;
  const extra = setKey === "phone"
    ? { name: "锻炼", data: CLASS.exercise }
    : { name: "手机", data: CLASS.screen_time };
  const controls = twoIv ? [sleep, extra.data] : [sleep];
  const m1 = Stats.ols(controls, y);
  const m2 = Stats.ols(controls.concat([x]), y);
  const sr = Stats.semiPartialCorr(x, y, controls);
  const pc = Stats.partialCorr(x, y, controls);
  const money = splitMoney(m1.r2, m2.r2);
  const sq = squareAt(sr, money.d, money.deltaText);
  const coef = m2.coef[controls.length + 1];
  const rx = Stats.ols(controls, x).resid;
  const df2 = m2.df_resid;
  const delta = m2.r2 - m1.r2;
  const F = (delta / 1) / ((1 - m2.r2) / df2);
  return {
    added: set[1],
    base: twoIv ? "睡眠+" + extra.name : "睡眠",
    count: twoIv ? "两个自变量" : "一个自变量",
    m1, m2, sr, pc, money, sq, coef, rx, y, F, df2,
    p: m2.p[controls.length + 1],
  };
}

function render() {
  const m = modelFor();
  const ctrl = `${m.added}⊥${m.base}`;
  $("step1").innerHTML = `${m.count}　${m.base}　　<b>R² = ${m.money.baseText}</b>`;
  $("step2").innerHTML = `再加入${m.added}　　<b>R² = ${m.money.fullText}</b>`;
  const scale = Math.max(0.55, m.m2.r2 + 0.08);
  const baseW = Math.max(0, m.m1.r2 / scale * 100);
  const addW = Math.max(0, (m.m2.r2 - m.m1.r2) / scale * 100);
  const addLabel = addW > 12 ? `+${m.money.deltaText}` : "";
  $("track").innerHTML =
    `<div class="seg base" style="width:${baseW}%">${m.money.baseText}</div>` +
    `<div class="seg add" style="width:${addW}%">${addLabel}</div>`;
  $("subtract").textContent = `ΔR² = ${m.money.fullText} − ${m.money.baseText} = ${m.money.deltaText}`;
  $("sr2").textContent = m.money.deltaText;
  $("delta").textContent = m.money.deltaText;
  $("formula").textContent = `半偏 r(${ctrl}, 抑郁)² = ΔR²`;
  $("square").textContent = m.sq.ok
    ? `r = ${m.sq.rText}，r² = (${m.sq.rText})² = ${m.money.deltaText}`
    : `r = ${m.sq.rText}，r² = ${m.money.deltaText}`;
  const verdict = `${fp(m.p)}，${judged(m.p)}`;
  $("judge").textContent = `F(1, ${m.df2}) = ${m.F.toFixed(3)}，${verdict}`;
  $("judge").className = "judge " + (m.p < 0.05 ? "sig" : "ns");
  const b = (m.coef < 0 ? "−" : "") + Math.abs(m.coef).toFixed(3);
  $("same").textContent = `偏相关 r(${m.pc.df}) = ${fnum(m.pc.r, 3)}，b = ${b}，同一个 p`;
  document.querySelectorAll("#which button[data-key]").forEach((btn) => {
    btn.classList.toggle("on", btn.dataset.key === setKey);
  });
  document.querySelectorAll("#which button[data-iv]").forEach((btn) => {
    btn.classList.toggle("on", (btn.dataset.iv === "2") === twoIv);
  });
  drawScatter(m, ctrl);
}

function drawScatter(m, ctrl) {
  const canvas = $("scatter");
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(rect.width * dpr));
  canvas.height = Math.max(1, Math.round(rect.height * dpr));
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = rect.width, h = rect.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  const xs = m.rx, ys = m.y;
  let xlo = Infinity, xhi = -Infinity, ylo = Infinity, yhi = -Infinity;
  for (let i = 0; i < xs.length; i++) {
    xlo = Math.min(xlo, xs[i]); xhi = Math.max(xhi, xs[i]);
    ylo = Math.min(ylo, ys[i]); yhi = Math.max(yhi, ys[i]);
  }
  const padX = (xhi - xlo || 1) * 0.08, padY = (yhi - ylo || 1) * 0.08;
  xlo -= padX; xhi += padX; ylo -= padY; yhi += padY;
  const box = { l: 78, r: 18, t: 16, b: 48 };
  const X = (v) => box.l + (v - xlo) / (xhi - xlo) * (w - box.l - box.r);
  const Y = (v) => box.t + (yhi - v) / (yhi - ylo) * (h - box.t - box.b);
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(X(xlo), Y(ylo)); ctx.lineTo(X(xhi), Y(ylo));
  ctx.moveTo(X(xlo), Y(ylo)); ctx.lineTo(X(xlo), Y(yhi));
  ctx.stroke();
  const fit = Stats.ols([xs], ys);
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(X(xlo), Y(fit.coef[0] + fit.coef[1] * xlo));
  ctx.lineTo(X(xhi), Y(fit.coef[0] + fit.coef[1] * xhi));
  ctx.stroke();
  ctx.fillStyle = "#285978";
  for (let i = 0; i < xs.length; i++) {
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.arc(X(xs[i]), Y(ys[i]), 5.5, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#1e293b";
  ctx.font = `600 18px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(ctrl, (box.l + w - box.r) / 2, h - 6);
  ctx.save();
  ctx.translate(18, (box.t + h - box.b) / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textBaseline = "middle";
  ctx.fillText("抑郁", 0, 0);
  ctx.restore();
}

const params = new URLSearchParams(location.search);
if (SETS.some((s) => s[0] === params.get("data"))) setKey = params.get("data");
if (params.get("iv") === "2") twoIv = true;

SETS.forEach(([key, name]) => {
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.key = key;
  b.textContent = name;
  b.onclick = () => { setKey = key; render(); };
  $("which").appendChild(b);
});
[["1", "一个自变量"], ["2", "两个自变量"]].forEach(([iv, name]) => {
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.iv = iv;
  b.textContent = name;
  b.onclick = () => { twoIv = iv === "2"; render(); };
  $("which").appendChild(b);
});

addEventListener("resize", render);
render();
