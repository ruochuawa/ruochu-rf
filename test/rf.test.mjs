import test from 'node:test';
import assert from 'node:assert/strict';
import {
  c,
  cabs,
  gammaFromZ,
  vswrFromGamma,
  returnLossDb,
  applyElement,
  traceNetwork,
  solveLMatch,
  sweepReturnLoss,
} from '../src/rf.js';

test('50 欧匹配负载的反射系数为 0，驻波比为 1', () => {
  const g = gammaFromZ(c(50, 0), 50);
  assert.ok(cabs(g) < 1e-12);
  assert.equal(vswrFromGamma(g), 1);
  assert.equal(returnLossDb(g), Infinity);
});

test('短路反射系数为 -1，开路附近接近 +1', () => {
  const shortG = gammaFromZ(c(0, 0), 50);
  assert.ok(Math.abs(shortG.re + 1) < 1e-12);
  assert.ok(Math.abs(shortG.im) < 1e-12);
  const openG = gammaFromZ(c(1e9, 0), 50);
  assert.ok(openG.re > 0.999);
});

test('串联电感只增加电抗，并联电容改变导纳', () => {
  const z = c(50, 0);
  const afterL = applyElement(z, { type: 'seriesL', value: 20e-9 }, 433e6, 50);
  assert.equal(afterL.re, 50);
  assert.ok(afterL.im > 50);
  const afterC = applyElement(z, { type: 'shuntC', value: 5e-12 }, 433e6, 50);
  assert.ok(afterC.re < 50);
});

test('四分之一波长线把 100 欧电阻变成 25 欧', () => {
  const zin = applyElement(c(100, 0), { type: 'tline', value: 90 }, 433e6, 50);
  assert.ok(Math.abs(zin.re - 25) < 1e-9);
  assert.ok(Math.abs(zin.im) < 1e-9);
});

test('100 欧负载可被 L 型网络匹配到驻波比接近 1', () => {
  const solutions = solveLMatch(c(100, 0), 50, 433e6);
  assert.ok(solutions.length >= 1);
  for (const sol of solutions) {
    const traced = traceNetwork(c(100, 0), sol.elements, 433e6, 50);
    assert.ok(traced.vswr < 1.001, `VSWR ${traced.vswr}`);
    assert.ok(Math.abs(traced.zin.re - 50) < 0.05);
    assert.ok(Math.abs(traced.zin.im) < 0.05);
  }
});

test('复数负载 25-j40 也能求出可用匹配', () => {
  const load = c(25, -40);
  const solutions = solveLMatch(load, 50, 433e6);
  assert.ok(solutions.length >= 1);
  const best = solutions.reduce((a, b) => (a.vswr < b.vswr ? a : b));
  assert.ok(best.vswr < 1.01);
});

test('扫频点数正确，匹配点回波损耗高于两端', () => {
  const load = c(100, 0);
  const match = solveLMatch(load, 50, 433e6)[0];
  const rows = sweepReturnLoss(load, match.elements, 50, 300e6, 600e6, 31);
  assert.equal(rows.length, 31);
  const mid = rows[15];
  assert.ok(mid.returnLossDb > rows[0].returnLossDb);
  assert.ok(mid.returnLossDb > rows[30].returnLossDb);
});
