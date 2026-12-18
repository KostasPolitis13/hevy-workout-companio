// Adaptive numeric axes shared by the server-rendered bar charts and the browser canvas charts.
// Ticks only change the scale and labels; plotted values, tooltips and explorers keep exact data.

const MULTIPLIERS = [1, 2, 5, 10];

// Smallest 1-2-5 step whose interval count does not exceed the target.
export function niceStep(span, target, integer = false) {
  const raw = Math.max(span, Number.EPSILON) / Math.max(1, target);
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = MULTIPLIERS.map((m) => m * magnitude).find((n) => n >= raw * (1 - 1e-9)) ?? magnitude * 10;
  return integer ? Math.max(1, Math.round(step)) : step;
}

// Rounded scale from min to max with about `target` intervals. Bar axes keep their zero baseline via min = 0.
export function axisTicks({ min = 0, max, target = 5, integer = false }) {
  const top = Number.isFinite(max) && max > min ? max : min + 1;
  const step = niceStep(top - min, target, integer);
  const low = Math.floor(min / step + 1e-9) * step;
  const high = Math.max(low + step, Math.ceil(top / step - 1e-9) * step);
  const count = Math.round((high - low) / step);
  const values = Array.from({ length: count + 1 }, (_, i) => +(low + i * step).toPrecision(12));
  return { low, high, step, values };
}

const plain = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const compactUnits = [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']];

// 500, 1K, 1.5K, 10K, 2.5M. Used only for axis labels of large counts and volumes.
export function compactNumber(value) {
  const size = Math.abs(value);
  for (const [unit, suffix] of compactUnits) {
    if (size >= unit) return plain.format(+(value / unit).toFixed(size / unit >= 100 ? 0 : 1)) + suffix;
  }
  return plain.format(value);
}

// Chooses the densest rounded scale whose labels keep a readable gap on the available axis length.
// `labelSize(value, ticks)` returns the label width (horizontal axis) or height (vertical axis) in pixels.
export function fitTicks({ min = 0, max, length, labelSize, gap = 12, maxTarget = 6, minTarget = 1, integer = false }) {
  let fallback;
  for (let target = maxTarget; target >= minTarget; target--) {
    const ticks = axisTicks({ min, max, target, integer });
    fallback = ticks;
    if (!Number.isFinite(length) || length <= 0) return ticks;
    const spacing = length * ticks.step / (ticks.high - ticks.low);
    const widest = Math.max(...ticks.values.map((value) => labelSize(value, ticks)));
    if (spacing >= widest + gap) return ticks;
  }
  return fallback;
}

// Label formatter for an axis: compact suffixes once the scale reaches `threshold`, plain grouping below.
export function axisFormatter(high, threshold = 1000) {
  return high >= threshold ? compactNumber : (value) => plain.format(value);
}

// Server-rendered horizontal bar chart scale. The browser refits the same scale to the axis width
// (charts.mjs); bars are sized from --value / --axis-high so both stay aligned.
export function barAxis(peak, { integer = true, target = 5 } = {}) {
  const ticks = axisTicks({ max: peak, target, integer });
  const label = axisFormatter(ticks.high);
  return {
    ...ticks,
    scope: `data-axis-scope style="--axis-high:${ticks.high};--step:${100 * ticks.step / ticks.high}%"`,
    bar: (value) => `style="--value:${value}"`,
    axis: (className) => `<div class="${className}" data-adaptive-axis data-axis-max="${peak}"${integer ? ' data-axis-integer' : ''}>${
      ticks.values.map((value) => `<span style="left:${100 * value / ticks.high}%">${label(value)}</span>`).join('')}</div>`,
  };
}
