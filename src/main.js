import {
  c,
  formatElement,
  formatOhm,
  solveLMatch,
  sweepReturnLoss,
  traceNetwork,
} from './rf.js';
import { drawSmithChart, drawSweepChart } from './chart.js';
import { buildLabUrl, mountSuiteSwitcher, parseHandoffParams, showHandoffBanner } from './suite.js';

const state = {
  z0: 50,
  freqHz: 433e6,
  load: c(100, 0),
  elements: [],
  solutions: [],
};

const $ = (id) => document.getElementById(id);

function currentTrace() {
  return traceNetwork(state.load, state.elements, state.freqHz, state.z0);
}

function setLoad(r, x) {
  state.load = c(r, x);
  $('sl-r').value = String(Math.round(r));
  $('sl-x').value = String(Math.round(x));
  $('val-r').textContent = String(Math.round(r));
  $('val-x').textContent = String(Math.round(x));
}

function renderChain() {
  const box = $('chain');
  if (!state.elements.length) {
    box.innerHTML = '<div class="muted">还没有加入元件。</div>';
    return;
  }
  box.innerHTML = state.elements
    .map(
      (el, i) => `<div class="chain-item"><span>${i + 1}. ${formatElement(el)}</span><button class="btn" data-del="${i}" type="button">去掉</button></div>`,
    )
    .join('');
}

function renderSolutions() {
  const box = $('solutions');
  if (!state.solutions.length) {
    box.innerHTML = '<div class="muted">当前负载没有可用的 L 型匹配，或尚未求解。</div>';
    return;
  }
  box.innerHTML = state.solutions
    .map((sol, i) => {
      const names = sol.elements.map(formatElement).join(' → ') || '无需元件';
      return `<div class="sol-item"><span>${sol.topology}：${names}<br /><span class="muted">驻波比 ${sol.vswr.toFixed(3)}</span></span><button class="btn" data-sol="${i}" type="button">采用</button></div>`;
    })
    .join('');
}

function render() {
  $('in-z0').value = String(state.z0);
  $('in-freq').value = String(state.freqHz / 1e6);
  $('val-r').textContent = String(Math.round(state.load.re));
  $('val-x').textContent = String(Math.round(state.load.im));

  const traced = currentTrace();
  $('m-zin').textContent = formatOhm(traced.zin);
  $('m-vswr').textContent = traced.vswr.toFixed(3);
  $('m-vswr').className = traced.vswr < 1.2 ? 'ok' : 'bad';
  $('m-rl').textContent = Number.isFinite(traced.returnLossDb) ? `${traced.returnLossDb.toFixed(2)} dB` : '∞';
  $('m-ml').textContent = `${traced.mismatchLossDb.toFixed(3)} dB`;

  renderChain();
  renderSolutions();
  drawSmithChart($('smith'), traced.points);
  const f0 = Math.max(1e6, state.freqHz * 0.6);
  const f1 = state.freqHz * 1.4;
  drawSweepChart($('sweep'), sweepReturnLoss(state.load, state.elements, state.z0, f0, f1), state.freqHz);
}

function addDefault(type) {
  const f = state.freqHz;
  if (type === 'seriesL' || type === 'shuntL') {
    state.elements.push({ type, value: 20e-9, label: type === 'seriesL' ? '串联电感' : '并联电感' });
  } else if (type === 'seriesC' || type === 'shuntC') {
    state.elements.push({ type, value: 5e-12, label: type === 'seriesC' ? '串联电容' : '并联电容' });
  } else if (type === 'tline') {
    state.elements.push({ type, value: 45, label: '传输线' });
  }
  state.solutions = [];
  render();
}

$('preset-btns').addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-preset]');
  if (!btn) return;
  document.querySelectorAll('#preset-btns .chip').forEach((el) => el.classList.remove('active'));
  btn.classList.add('active');
  const preset = btn.dataset.preset;
  if (preset === 'matched') setLoad(50, 0);
  if (preset === 'high') setLoad(100, 0);
  if (preset === 'shortant') setLoad(15, -40);
  if (preset === 'inductive') setLoad(75, 30);
  state.elements = [];
  state.solutions = [];
  render();
});

$('sl-r').addEventListener('input', () => {
  state.load = c(Number($('sl-r').value), state.load.im);
  state.solutions = [];
  render();
});
$('sl-x').addEventListener('input', () => {
  state.load = c(state.load.re, Number($('sl-x').value));
  state.solutions = [];
  render();
});
$('in-z0').addEventListener('change', () => {
  state.z0 = Math.max(1, Number($('in-z0').value) || 50);
  state.solutions = [];
  render();
});
$('in-freq').addEventListener('change', () => {
  state.freqHz = Math.max(1, Number($('in-freq').value) || 433) * 1e6;
  state.solutions = [];
  render();
});

document.querySelector('.chip-row').addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-add]');
  if (btn) addDefault(btn.dataset.add);
});

$('chain').addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-del]');
  if (!btn) return;
  state.elements.splice(Number(btn.dataset.del), 1);
  render();
});

$('solutions').addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-sol]');
  if (!btn) return;
  const sol = state.solutions[Number(btn.dataset.sol)];
  if (!sol) return;
  state.elements = sol.elements.map((el) => ({ ...el }));
  render();
});

$('btn-match').addEventListener('click', () => {
  state.solutions = solveLMatch(state.load, state.z0, state.freqHz);
  if (state.solutions[0]) state.elements = state.solutions[0].elements.map((el) => ({ ...el }));
  render();
});

$('btn-clear').addEventListener('click', () => {
  state.elements = [];
  state.solutions = [];
  render();
});

mountSuiteSwitcher(document.querySelector('.top-actions'), 'ruochu-rf');

$('btn-to-em').addEventListener('click', () => {
  const freqMhz = Math.round(state.freqHz / 1e6);
  const url = buildLabUrl('ruochu-em', {
    from: 'rf',
    freqMhz,
    label: `${freqMhz} MHz 负载 ${formatOhm(state.load)}`,
  });
  window.location.href = url;
});

const inbound = parseHandoffParams();
if (inbound.from === 'em') {
  const freqMhz = Number(inbound.freqMhz);
  const r = Number(inbound.r);
  const x = Number(inbound.x);
  if (Number.isFinite(freqMhz) && freqMhz >= 1) {
    state.freqHz = freqMhz * 1e6;
  }
  if (Number.isFinite(r) && Number.isFinite(x)) {
    const cr = Math.max(1, Math.min(250, r));
    const cx = Math.max(-150, Math.min(150, x));
    setLoad(cr, cx);
    document.querySelectorAll('#preset-btns .chip').forEach((el) => el.classList.remove('active'));
    state.elements = [];
    state.solutions = solveLMatch(state.load, state.z0, state.freqHz);
  }
  const fText = `${Math.round(state.freqHz / 1e6)} MHz`;
  showHandoffBanner(
    `已从 电磁波与天线实验室 导入：${inbound.label || '天线场景'} · ${fText}，负载 ${formatOhm(state.load)}（已自动求解 L 型匹配方案）`,
  );
}

window.addEventListener('resize', render);
render();
