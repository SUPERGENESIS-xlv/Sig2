import type rackJson from '@/lib/animalDemoRack.json';

export type Rack = typeof rackJson;
export const SCREEN_W = 1024;
export const SCREEN_H = 576;

const CURVES: { key: keyof Rack['curves']; color: string; label: string }[] = [
  { key: 'ma_cross', color: '#3b82f6', label: 'MA gap' },
  { key: 'rsi_side', color: '#34d399', label: 'RSI-like' },
  { key: 'roc_side', color: '#f97316', label: 'momentum' },
  { key: 'mfi_side', color: '#c084fc', label: 'money flow' },
];
const W = SCREEN_W;
const H = SCREEN_H;

/** Draws the measurement screen for one bar. Pure canvas 2D, so it can be checked outside the 3D scene. */
export function drawScreen(ctx: CanvasRenderingContext2D, bar: number, rack: Rack) {
  const [Y_MIN, Y_MAX] = rack.yAxis; // permanent Y axis: fixed, never rescaled
  const DEMO_BARS = rack.engine.length;
  const e0 = rack.engine[Math.max(0, Math.min(DEMO_BARS - 1, bar))];
  const reading = { vortexSpeed: e0.omega, acceleration: e0.acceleration, spring: e0.spring, energy: e0.energy };
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#050b18';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillText('MR MEASURE · DEMO', 28, 38);
  ctx.fillStyle = '#64748b';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('toy data, not market data', 300, 38);

  const x0 = 80;
  const x1 = W - 30;
  const yTop = 70;
  const yBottom = 360;
  const px = (i: number) => x0 + (i * (x1 - x0)) / (DEMO_BARS - 1);
  const py = (v: number) => yBottom - ((v - Y_MIN) / (Y_MAX - Y_MIN)) * (yBottom - yTop);
  ctx.font = '12px monospace';
  [-1, -0.5, 0, 0.5, 1].forEach((v) => {
    ctx.strokeStyle = v === 0 ? '#94a3b8' : '#1e293b';
    ctx.beginPath();
    ctx.moveTo(x0 - 6, py(v));
    ctx.lineTo(x1, py(v));
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`${v > 0 ? '+' : ''}${v.toFixed(1)}`, 28, py(v) + 4);
  });
  ctx.fillStyle = '#64748b';
  ctx.fillText('permanent Y (fixed)', x0, yTop - 10);
  rack.bars.slice(0, bar + 1).forEach((b, i) => {
    if (!b.kakuhen) return;
    ctx.fillStyle = 'rgba(251,146,60,0.12)';
    ctx.fillRect(px(i) - 4, yTop, 9, yBottom - yTop);
  });
  CURVES.forEach((c, k) => {
    const values = rack.curves[c.key];
    ctx.strokeStyle = c.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i <= bar; i += 1) {
      if (i === 0) ctx.moveTo(px(i), py(values[i]));
      else ctx.lineTo(px(i), py(values[i]));
    }
    ctx.stroke();
    ctx.fillStyle = c.color;
    ctx.fillRect(x0 + k * 220, yBottom + 22, 14, 6);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(c.label, x0 + k * 220 + 20, yBottom + 29);
  });

  // spring (orange) and engine (purple) readouts
  const baseY = 470;
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('spring', x0, baseY - 40);
  ctx.fillText('engine', 560, baseY - 40);
  const blockX = x0 + 170 + reading.spring * 60;
  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x0, baseY);
  for (let q = 1; q <= 12; q += 1) ctx.lineTo(x0 + ((blockX - 14 - x0) * (q - 0.5)) / 12, baseY + (q % 2 ? -14 : 14));
  ctx.lineTo(blockX - 14, baseY);
  ctx.stroke();
  ctx.fillStyle = '#f97316';
  ctx.fillRect(blockX - 14, baseY - 14, 28, 28);
  let angle = 0;
  for (let q = 0; q <= bar; q += 1) angle += rack.engine[q].omega * 0.5;
  ctx.strokeStyle = reading.acceleration ? '#fde047' : '#c084fc';
  ctx.lineWidth = reading.acceleration ? 5 : 2;
  ctx.beginPath();
  ctx.arc(640, baseY, 32, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#c084fc';
  ctx.lineWidth = 3;
  for (let s = 0; s < 6; s += 1) {
    const a = angle + (s * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(640, baseY);
    ctx.lineTo(640 + 28 * Math.cos(a), baseY + 28 * Math.sin(a));
    ctx.stroke();
  }
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '14px monospace';
  ctx.fillText(`omega ${reading.vortexSpeed.toFixed(2)}${reading.acceleration ? '  ACCEL' : ''}`, 690, baseY - 2);
  ctx.fillText(`energy ${reading.energy.toFixed(2)}`, 690, baseY + 20);
  ctx.fillStyle = '#64748b';
  ctx.fillText(`handles ${rack.handles.count}  mass ${rack.handles.mass}  density ${rack.handles.density.toFixed(3)}`, x0, H - 20);
  ctx.fillText(`bar ${bar}/${DEMO_BARS - 1}`, W - 130, H - 20);
}
