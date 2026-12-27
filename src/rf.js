// 射频阻抗、反射系数与 L 型匹配的纯计算模块。浏览器和 Node 都能直接跑。

export function c(re, im = 0) {
  return { re, im };
}

export function cadd(a, b) {
  return { re: a.re + b.re, im: a.im + b.im };
}

export function csub(a, b) {
  return { re: a.re - b.re, im: a.im - b.im };
}

export function cmul(a, b) {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}

export function cdiv(a, b) {
  const d = b.re * b.re + b.im * b.im;
  if (d === 0) return { re: Infinity, im: Infinity };
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
}

export function cinv(a) {
  return cdiv(c(1), a);
}

export function cabs(a) {
  return Math.hypot(a.re, a.im);
}

export function carg(a) {
  return Math.atan2(a.im, a.re);
}

export function gammaFromZ(z, z0) {
  const zn = { re: z.re / z0, im: z.im / z0 };
  return cdiv(csub(zn, c(1)), cadd(zn, c(1)));
}

export function zFromGamma(g, z0) {
  const zn = cdiv(cadd(c(1), g), csub(c(1), g));
  return { re: zn.re * z0, im: zn.im * z0 };
}

export function vswrFromGamma(g) {
  const mag = Math.min(0.999999, cabs(g));
  return (1 + mag) / (1 - mag);
}

export function returnLossDb(g) {
  const mag = cabs(g);
  if (mag < 1e-15) return Infinity;
  return -20 * Math.log10(mag);
}

export function mismatchLossDb(g) {
  const mag = Math.min(0.999999, cabs(g));
  return -10 * Math.log10(1 - mag * mag);
}

function omega(freqHz) {
  return 2 * Math.PI * freqHz;
}

export function applyElement(z, element, freqHz, z0) {
  const w = omega(freqHz);
  if (element.type === 'seriesL') {
    return { re: z.re, im: z.im + w * element.value };
  }
  if (element.type === 'seriesC') {
    return { re: z.re, im: z.im - 1 / (w * element.value) };
  }
  if (element.type === 'shuntL') {
    const y = cinv(z);
    return cinv({ re: y.re, im: y.im - 1 / (w * element.value) });
  }
  if (element.type === 'shuntC') {
    const y = cinv(z);
    return cinv({ re: y.re, im: y.im + w * element.value });
  }
  if (element.type === 'tline') {
    const theta = (element.value * Math.PI) / 180;
    const g = gammaFromZ(z, z0);
    const rot = { re: Math.cos(-2 * theta), im: Math.sin(-2 * theta) };
    return zFromGamma(cmul(g, rot), z0);
  }
  throw new Error(`未知元件类型：${element.type}`);
}

export function traceNetwork(zLoad, elements, freqHz, z0) {
  const points = [{ z: { ...zLoad }, gamma: gammaFromZ(zLoad, z0), label: '负载' }];
  let z = { ...zLoad };
  for (const element of elements) {
    z = applyElement(z, element, freqHz, z0);
    points.push({ z, gamma: gammaFromZ(z, z0), label: element.label || element.type });
  }
  const gamma = gammaFromZ(z, z0);
  return {
    zin: z,
    gamma,
    vswr: vswrFromGamma(gamma),
    returnLossDb: returnLossDb(gamma),
    mismatchLossDb: mismatchLossDb(gamma),
    points,
  };
}

function seriesFromReactance(xOhm, freqHz) {
  if (Math.abs(xOhm) < 1e-12) return null;
  const w = omega(freqHz);
  if (xOhm > 0) return { type: 'seriesL', value: xOhm / w, label: '串联电感' };
  return { type: 'seriesC', value: -1 / (w * xOhm), label: '串联电容' };
}

function shuntFromSusceptance(bSiemens, freqHz) {
  if (Math.abs(bSiemens) < 1e-12) return null;
  const w = omega(freqHz);
  if (bSiemens > 0) return { type: 'shuntC', value: bSiemens / w, label: '并联电容' };
  return { type: 'shuntL', value: -1 / (w * bSiemens), label: '并联电感' };
}

function packSolution(elements, zLoad, freqHz, z0, topology) {
  const cleaned = elements.filter(Boolean);
  const traced = traceNetwork(zLoad, cleaned, freqHz, z0);
  return {
    topology,
    elements: cleaned,
    zin: traced.zin,
    gamma: traced.gamma,
    vswr: traced.vswr,
    returnLossDb: traced.returnLossDb,
  };
}

export function solveLMatch(zLoad, z0, freqHz) {
  const r = zLoad.re / z0;
  const x = zLoad.im / z0;
  const solutions = [];

  if (Math.abs(r - 1) < 1e-9 && Math.abs(x) < 1e-9) {
    return [packSolution([], zLoad, freqHz, z0, '已经匹配')];
  }

  if (r > 1e-9 && r <= 1 + 1e-10) {
    const disc = Math.max(0, r - r * r);
    const targets = disc < 1e-16 ? [0] : [Math.sqrt(disc), -Math.sqrt(disc)];
    for (const targetX of targets) {
      const xs = targetX - x;
      const z1 = { re: r * z0, im: targetX * z0 };
      const y1 = cinv(z1);
      const bp = -y1.im;
      solutions.push(
        packSolution(
          [seriesFromReactance(xs * z0, freqHz), shuntFromSusceptance(bp, freqHz)],
          zLoad,
          freqHz,
          z0,
          '先串联后并联',
        ),
      );
    }
  }

  const y = cinv(zLoad);
  const g = y.re * z0;
  const b = y.im * z0;
  if (g > 1e-9 && g <= 1 + 1e-10) {
    const disc = Math.max(0, g - g * g);
    const targets = disc < 1e-16 ? [0] : [Math.sqrt(disc), -Math.sqrt(disc)];
    for (const targetB of targets) {
      const bp = targetB / z0 - y.im;
      const y1 = { re: y.re, im: targetB / z0 };
      const z1 = cinv(y1);
      const xs = -z1.im;
      solutions.push(
        packSolution(
          [shuntFromSusceptance(bp, freqHz), seriesFromReactance(xs, freqHz)],
          zLoad,
          freqHz,
          z0,
          '先并联后串联',
        ),
      );
    }
  }

  const unique = [];
  for (const sol of solutions) {
    if (sol.vswr > 1.01) continue;
    const key = sol.elements.map((el) => `${el.type}:${el.value.toExponential(6)}`).join('|') || 'none';
    if (!unique.some((item) => item.key === key)) unique.push({ ...sol, key });
  }
  return unique.map(({ key, ...sol }) => sol);
}

export function sweepReturnLoss(zLoad, elements, z0, fStart, fStop, count = 161) {
  const rows = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1);
    const freqHz = fStart + (fStop - fStart) * t;
    const traced = traceNetwork(zLoad, elements, freqHz, z0);
    rows.push({
      freqHz,
      vswr: traced.vswr,
      returnLossDb: traced.returnLossDb,
      gammaMag: cabs(traced.gamma),
    });
  }
  return rows;
}

export function formatOhm(z) {
  const sign = z.im >= 0 ? '+' : '−';
  return `${z.re.toFixed(2)} ${sign} j${Math.abs(z.im).toFixed(2)} Ω`;
}

export function formatHenry(value) {
  if (value >= 1e-3) return `${(value * 1e3).toFixed(2)} mH`;
  if (value >= 1e-6) return `${(value * 1e6).toFixed(2)} µH`;
  return `${(value * 1e9).toFixed(2)} nH`;
}

export function formatFarad(value) {
  if (value >= 1e-6) return `${(value * 1e6).toFixed(2)} µF`;
  if (value >= 1e-9) return `${(value * 1e9).toFixed(2)} nF`;
  return `${(value * 1e12).toFixed(2)} pF`;
}

export function formatElement(element) {
  if (element.type === 'seriesL' || element.type === 'shuntL') return `${element.label} ${formatHenry(element.value)}`;
  if (element.type === 'seriesC' || element.type === 'shuntC') return `${element.label} ${formatFarad(element.value)}`;
  if (element.type === 'tline') return `传输线 ${element.value.toFixed(1)}°`;
  return element.label || element.type;
}
