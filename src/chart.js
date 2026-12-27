const GRID = 'rgba(125, 165, 215, 0.18)';
const GRID_STRONG = 'rgba(148, 190, 240, 0.38)';
const AXIS = '#8ba4c4';
const CYAN = '#38bdf8';
const AMBER = '#fbbf24';
const ROSE = '#fb7185';
const EMERALD = '#34d399';

function prep(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(280, Math.round(rect.width || 420));
  const h = Math.max(280, Math.round(rect.height || 420));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#08111d';
  ctx.fillRect(0, 0, w, h);
  return { ctx, w, h };
}

function smithPoint(gamma, cx, cy, radius) {
  return {
    x: cx + gamma.re * radius,
    y: cy - gamma.im * radius,
  };
}

function drawArc(ctx, x, y, r, a0, a1) {
  ctx.beginPath();
  ctx.arc(x, y, r, a0, a1);
  ctx.stroke();
}

export function drawSmithChart(canvas, points) {
  const { ctx, w, h } = prep(canvas);
  const cx = w / 2;
  const cy = h / 2 + 4;
  const radius = Math.min(w, h) * 0.42;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  const rValues = [0.2, 0.5, 1, 2, 5];
  ctx.lineWidth = 1;
  for (const r of rValues) {
    const rc = radius / (r + 1);
    const rx = cx + radius * (r / (r + 1));
    ctx.strokeStyle = r === 1 ? GRID_STRONG : GRID;
    drawArc(ctx, rx, cy, rc, 0, Math.PI * 2);
  }

  const xValues = [0.2, 0.5, 1, 2, 5];
  for (const x of xValues) {
    const xr = radius / x;
    ctx.strokeStyle = GRID;
    drawArc(ctx, cx + radius, cy - xr, xr, 0, Math.PI * 2);
    drawArc(ctx, cx + radius, cy + xr, xr, 0, Math.PI * 2);
  }

  ctx.strokeStyle = GRID_STRONG;
  ctx.beginPath();
  ctx.moveTo(cx - radius, cy);
  ctx.lineTo(cx + radius, cy);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = AXIS;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = AXIS;
  ctx.font = '11px "Segoe UI", "PingFang SC", sans-serif';
  ctx.fillText('0', cx + radius + 6, cy + 4);
  ctx.fillText('∞', cx - radius - 16, cy + 4);
  ctx.fillText('+j', cx - 8, cy - radius - 8);
  ctx.fillText('−j', cx - 8, cy + radius + 16);

  if (!points.length) return;

  ctx.strokeStyle = CYAN;
  ctx.lineWidth = 2;
  ctx.beginPath();
  points.forEach((pt, i) => {
    const p = smithPoint(pt.gamma, cx, cy, radius);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();

  points.forEach((pt, i) => {
    const p = smithPoint(pt.gamma, cx, cy, radius);
    ctx.beginPath();
    ctx.fillStyle = i === 0 ? ROSE : i === points.length - 1 ? EMERALD : AMBER;
    ctx.arc(p.x, p.y, i === 0 || i === points.length - 1 ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  });
}

export function drawSweepChart(canvas, rows, markHz) {
  const { ctx, w, h } = prep(canvas);
  const pad = { l: 42, r: 14, t: 16, b: 28 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;
  const maxDb = 40;

  ctx.strokeStyle = GRID;
  ctx.lineWidth = 1;
  for (let db = 0; db <= maxDb; db += 10) {
    const y = pad.t + plotH - (db / maxDb) * plotH;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + plotW, y);
    ctx.stroke();
    ctx.fillStyle = AXIS;
    ctx.font = '11px "Segoe UI", sans-serif';
    ctx.fillText(String(db), 10, y + 4);
  }

  if (!rows.length) return;
  const f0 = rows[0].freqHz;
  const f1 = rows[rows.length - 1].freqHz;
  const xOf = (f) => pad.l + ((f - f0) / (f1 - f0)) * plotW;
  const yOf = (db) => {
    const clipped = Number.isFinite(db) ? Math.min(maxDb, Math.max(0, db)) : maxDb;
    return pad.t + plotH - (clipped / maxDb) * plotH;
  };

  ctx.strokeStyle = CYAN;
  ctx.lineWidth = 2;
  ctx.beginPath();
  rows.forEach((row, i) => {
    const x = xOf(row.freqHz);
    const y = yOf(row.returnLossDb);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  if (markHz >= f0 && markHz <= f1) {
    const x = xOf(markHz);
    ctx.strokeStyle = AMBER;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, pad.t + plotH);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.fillStyle = AXIS;
  ctx.fillText(`${(f0 / 1e6).toFixed(0)} MHz`, pad.l, h - 8);
  ctx.fillText(`${(f1 / 1e6).toFixed(0)} MHz`, pad.l + plotW - 58, h - 8);
  ctx.fillText('回波损耗 dB', pad.l, 12);
}
