'use strict';
// UI state, rendering and event handlers.
const $ = id => document.getElementById(id);
const arr = DATA.exercise_mood;
const fmt = v => Number.isFinite(v) ? v.toFixed(3).replace(/^(-?)0\./, '$1.').replace('-', '−') : '—';
const pformat = p => p < .001 ? '&lt; .001' : fmt(p);
const selections = { pearson: { x: 'exercise', y: 'depression', method: 'Pearson', name: 'r', desc: '两个连续变量，观察线性关系。' }, spearman: { x: 'sleep_quality', y: 'depression', method: 'Spearman', name: 'rₛ', desc: '睡眠质量为 1–5 级顺序变量：先排名，再计算等级相关。' }, point: { x: 'club', y: 'depression', method: '点二列', name: 'rpb', desc: '社团参与为 0 / 1 变量，另一变量是连续的抑郁得分。计算上等价于 Pearson 相关。' } };
let active = 'pearson';
let simMode = 'exact';
function rankAxis(key) { return labels[key].replace(/（[^）]*）/, '') + '（等级）'; }
function setTabs(buttons, current) {
  buttons.forEach(o => {
    const on = o === current;
    o.classList.toggle('on', on);
    o.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}
// Classroom example: one correlation method at a time.
function drawSingle() {
  const choice = selections[active];
  const x = arr[choice.x];
  const y = arr[choice.y];
  const ranked = active === 'spearman';
  const xStat = ranked ? ranks(x) : x;
  const yStat = ranked ? ranks(y) : y;
  const r = corr(xStat, yStat);
  const p = pval(r, x.length);
  const ci = ranked ? ci95Spearman(r, x.length) : ci95(r, x.length);
  const ciName = ranked || active === 'point' ? '近似 95% CI' : '95% CI';

  graph('mainPlot', xStat, yStat, {
    xlab: ranked ? rankAxis(choice.x) : labels[choice.x],
    ylab: ranked ? rankAxis(choice.y) : labels[choice.y],
    fit: $('classFitLine').checked,
    jitter: ranked,
  });

  let extra = '';
  if (ranked)
    extra = `<p class="note">横纵轴是平均秩，拟合线也按秩计算。重叠的点做了轻微抖动，只为看清，不进入 rₛ。</p><p class="note">区间是近似的，标准误用 Bonett 与 Wright（2000）：√((1 + r²/2) / (n − 3))。</p>`;
  if (active === 'point') {
    const g1 = [], g0 = [];
    for (let i = 0; i < x.length; i++) (x[i] ? g1 : g0).push(y[i]);
    extra = `<p class="note">Fisher z 区间是近似的。这里的 p 等于合并方差的独立样本 t 检验。参加 − 未参加的抑郁均值差 = ${fmt(mean(g1) - mean(g0))}。</p>`;
  }

  $('mainStats').innerHTML = `
    <h3>${choice.method} 相关结果</h3>
    <div class="result">n = ${x.length}</div>
    <div class="result">${choice.name} = <strong>${fmt(r)}</strong></div>
    <div class="result">${ciName} = <strong>[${fmt(ci[0])}, ${fmt(ci[1])}]</strong></div>
    <div class="result">p ${p < 0.001 ? '&lt; .001' : '= ' + fmt(p)}</div>
    ${extra}
  `;
}

const pairs = [['exercise', 'depression'], ['screen_time', 'depression'], ['exercise', 'screen_time']];
function drawPair() {
  const n = arr.exercise.length;
  let rows = pairs.map(([x, y]) => { let r = corr(arr[x], arr[y]), p = pval(r, n); return { x, y, r, p, padj: Math.min(1, p * pairs.length) }; });
  $('pairTable').innerHTML = `<table class="pair-table"><thead><tr><th>变量对</th><th>r</th><th>95% CI</th><th>原始 p</th><th>Bonferroni p</th><th>结果</th></tr></thead><tbody>${rows.map(o => `<tr><td>${labels[o.x]} × ${labels[o.y]}</td><td>${fmt(o.r)}</td><td class="ci-col">${ciText(o.r, n)}</td><td>${pformat(o.p)}</td><td>${pformat(o.padj)}</td><td class="${o.padj < .05 ? 'sig' : 'ns'}">${o.padj < .05 ? '显著' : '不显著'}</td></tr>`).join('')}</tbody></table><p class="note">校正后 p 为 Bonferroni（原始 p × ${pairs.length}）。95% CI 未做校正。</p>`;
  rows.forEach((o, i) => graph('pair' + (i + 1), arr[o.x], arr[o.y], { xlab: labels[o.x], ylab: labels[o.y], mini: true, fit: $('classFitLine').checked }));
}
$('classFitLine').addEventListener('change', () => active === 'pair' ? drawPair() : drawSingle());
for (let b of document.querySelectorAll('#methods button'))
    b.onclick = () => { setTabs([...document.querySelectorAll('#methods button')], b); active = b.dataset.mode; $('single').classList.toggle('hidden', active === 'pair'); $('pair').classList.toggle('hidden', active !== 'pair'); if (active === 'pair')
        drawPair();
    else
        drawSingle(); };
function syncSimMode() {
  const exact = simMode === 'exact';
  $('simRLabel').textContent = exact ? '样本相关系数 r' : '总体相关系数 ρ';
  $('simModeNote').textContent = exact
    ? '精确 r：每个样本的相关都等于设定值，用来看这个 r 长什么样。换一批散点时，r、置信区间和 p 不变。'
    : '总体 ρ：按这个总体相关随机抽一个样本。换一批散点时，样本 r、置信区间和 p 都会变。';
}
function drawSim() {
  syncSimMode();
  let target = +$('wantR').value, n = +$('simN').value, seed = +$('seed').value;
  let d = simMode === 'exact' ? sampleExact(target, n, seed) : samplePopulation(target, n, seed);
  let r = corr(d.x, d.y), p = pval(r, n);
  $('wantRV').textContent = fmt(target);
  $('simNV').textContent = n;
  $('seedV').textContent = seed;
  graph('simPlot', d.x, d.y, { xlab: '模拟 X', ylab: '模拟 Y', fit: $('fitLine').checked });
  $('simStats').innerHTML = `<h3>当前模拟结果</h3><div class="result">样本量 n = <strong>${n}</strong></div><div class="result">Pearson r = <strong>${fmt(r)}</strong></div><div class="result">95% CI = <strong>${ciText(r, n)}</strong></div><div class="result">p ${p < .001 ? '&lt; .001' : '= ' + fmt(p)}</div>`;
}
for (let b of document.querySelectorAll('#simMode button'))
    b.onclick = () => { setTabs([...document.querySelectorAll('#simMode button')], b); simMode = b.dataset.mode; drawSim(); };
for (let id of ['wantR', 'simN', 'seed', 'fitLine'])
    $(id).addEventListener('input', drawSim);
$('reroll').onclick = () => { $('seed').value = 1 + (+$('seed').value % 99); drawSim(); };
for (let b of document.querySelectorAll('nav button'))
    b.onclick = () => { setTabs([...document.querySelectorAll('nav button')], b); for (let s of document.querySelectorAll('main section'))
        s.classList.toggle('on', s.id === b.dataset.page); };
window.addEventListener('resize', () => { if (active === 'pair') drawPair(); else drawSingle(); drawSim(); });
drawSingle();
drawSim();
