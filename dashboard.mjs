import { reportView } from './report-view.mjs';
import { estimateOneRepMax } from './strength.mjs';
import { DAY_MS as dayMs, chartDate, dateKey, localDay as dayOf } from './dates.mjs';
import { formatVolume } from './volume-format.mjs';

const number = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const format = (value) => value == null ? '—' : number.format(value);
export const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const positive = (value) => Number.isFinite(value) && value > 0;
const observed = (items) => items.filter(positive);
const max = (items) => observed(items).reduce((best, value) => Math.max(best ?? 0, value), null);
const sum = (items) => items.reduce((total, value) => total + value, 0);
const working = (exercise) => (exercise.sets ?? []).filter((set) => set.type !== 'warmup');
const liftVolume = (exercise) => sum(working(exercise).map((set) =>
  (exercise.trackingType == null || exercise.trackingType === 'weight_reps')
    && positive(set.weight_kg) && positive(set.reps) && !positive(set.distance_meters) && !positive(set.duration_seconds)
    ? set.weight_kg * set.reps : 0));
const exerciseKey = (exercise) => exercise.exercise_template_id || exercise.title || '__untitled';
const exerciseTitle = (exercise) => exercise.title || 'Untitled exercise';
const routineKey = (workout) => workout.routine_id || '';
const workoutTitle = (workout) => workout.title || 'Untitled workout';

function metrics(workouts) {
  const exercises = workouts.flatMap((workout) => workout.exercises ?? []);
  const covered = workouts.every((workout) => Array.isArray(workout.exercises)
    && workout.exercises.every((exercise) => Array.isArray(exercise.sets)));
  const minutes = workouts.map((workout) => (Date.parse(workout.end_time) - Date.parse(workout.start_time)) / 60000);
  return {
    workouts: workouts.length,
    days: new Set(workouts.map((workout) => workout.day)).size,
    sets: covered ? sum(exercises.map((exercise) => working(exercise).length)) : null,
    volume: covered ? sum(exercises.map(liftVolume)) : null,
    minutes: minutes.length && minutes.every(positive) ? sum(minutes) / minutes.length : null,
  };
}

function table(headings, rows) {
  if (!rows.length) return '<p class="muted">No matching observations.</p>';
  return `<div class="table-wrap"><table><thead><tr>${headings.map((label) => `<th scope="col">${label}</th>`).join('')}</tr></thead>
<tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function chart(points, title, mode, unit = '', presentation = '', options = {}) {
  const config = escape(JSON.stringify({ points, mode, unit, presentation, ...options }));
  const value = (n) => options.volume ? formatVolume(n, '') : format(n);
  if (!points.some(({ focus, reference, tooltip }) => tooltip || Number.isFinite(focus) || Number.isFinite(reference))) {
    return '<p class="muted">No observations in this period.</p>';
  }
  const legend = mode === 'columns' && !presentation ? `<p class="chart-legend"><span>Focus</span>
${points.some(({ reference }) => Number.isFinite(reference)) ? '<span>Reference</span>' : ''}</p>` : '';
  if (presentation === 'records-columns') return `<figure class="chart overview-chart records-chart">
<canvas aria-hidden="true" data-chart="${config}"></canvas>
${points.map((point,index)=>point.focus?`<button hidden type="button" class="record-bar" data-record-index="${index}" aria-haspopup="dialog" aria-label="${escape(point.period)} · ${point.focus} new personal ${point.focus===1?'record':'records'}"></button>`:'').join('')}
</figure>`;
  return `<figure class="chart${presentation ? ' overview-chart' : ''}">${legend}
<canvas tabindex="0" aria-label="${escape(title)}. Use left and right arrows to inspect data.${points.some((point)=>(point.explorer?.rows.length||point.explorer?.actions?.length))?' Press Enter to explore contributing records.':''}" data-chart="${config}"></canvas>
<figcaption class="chart-status" aria-live="polite">${points.some((point)=>(point.explorer?.rows.length||point.explorer?.actions?.length))?'Select a point to explore contributing records.':'Hover, tap, or use the arrow keys to inspect values.'}</figcaption>
<details><summary>Chart data</summary>${table([presentation === 'exercise-sessions' ? 'Session' : 'Date', presentation === 'records-columns' ? 'Records' : 'Focus', ...(mode === 'columns' && !presentation ? ['Reference date', 'Reference'] : [])],
    points.map(({ label, grain, focus, referenceDate, reference }) => [escape(chartDate(label,grain)), value(focus),
      ...(mode === 'columns' && !presentation ? [escape(chartDate(referenceDate,grain) ?? '—'), value(reference)] : [])]))}</details></figure>`;
}

function bars(rows, unit = '') {
  const scale = max(rows.map((row) => row.value));
  if (!scale) return '<p class="muted">No positive observations in this period.</p>';
  return `<ul class="bars">${rows.map(({ label, value }) => `<li><span>${escape(label)}</span>
<meter min="0" max="${scale}" value="${value ?? 0}" aria-label="${escape(label)}"></meter><strong>${format(value)}${value == null ? '' : unit}</strong></li>`).join('')}</ul>`;
}

// Categorical slicers with many options get a search box that filters the list without changing the selection.
function select(name, label, options, selected) {
  const search = ['exercise','routine','muscle'].includes(name) && options.length > 6;
  const id = 'slicer-'+name;
  const choices = options.map(([value, text]) =>
    `<option value="${escape(value)}"${String(value) === String(selected) ? ' selected' : ''}>${escape(text)}</option>`).join('');
  if (!search) return `<label>${label}<select name="${name}">${choices}</select></label>`;
  return `<div class="slicer-field" data-slicer-field><span class="slicer-head"><label for="${id}">${label}</label>` +
    `<input type="search" class="slicer-search" data-slicer-search="${name}" placeholder="Find" autocomplete="off" aria-controls="${id}" aria-label="${escape('Search '+label.toLowerCase()+' options')}"></span>` +
    `<select id="${id}" name="${name}">${choices}</select><small class="slicer-no-results" role="status"></small></div>`;
}

function progression(workouts, selected) {
  const definitions = [
    ['Est. 1RM (kg)', (set,exercise) => estimateOneRepMax(set,exercise.trackingType)],
    ['Load (kg)', (set) => set.weight_kg],
    ['Reps', (set) => set.reps],
    ['Time (s)', (set) => set.duration_seconds],
    ['Distance (m)', (set) => set.distance_meters],
  ];
  return workouts.flatMap((workout) => {
    const sets = (workout.exercises ?? []).filter((exercise) => exerciseKey(exercise) === selected)
      .flatMap((exercise)=>working(exercise).map((set)=>({set,exercise})));
    if (!sets.length) return [];
    return [{ day: workout.day, title: workoutTitle(workout), values: definitions.map(([, get]) => max(sets.map(({set,exercise})=>get(set,exercise)))) }];
  });
}

export function dashboard(raw, params, username, catalog = {}) {
  const workouts = raw.map((workout) => ({ ...workout, day: dayOf(workout.start_time),
    exercises: workout.exercises?.map((item, index) => {
      const meta = Object.hasOwn(catalog, item.exercise_template_id) ? catalog[item.exercise_template_id] : null;
      return { ...item, primaryMuscle: item.primaryMuscle ?? meta?.muscle, trackingType: item.trackingType ?? meta?.type, block: index + 1 };
    }),
  }))
    .filter((workout) => Number.isFinite(workout.day)).sort((a, b) => Date.parse(b.start_time) - Date.parse(a.start_time));
  const requestedDays = [28, 56, 84].includes(Number(params.get('days'))) ? Number(params.get('days')) : 28;
  const today = dayOf(new Date().toISOString());
  const endInput = params.get('end') ?? '';
  const end = /^\d{4}-\d{2}-\d{2}$/.test(endInput) && Number.isFinite(Date.parse(endInput))
    && dateKey(Date.parse(endInput) / dayMs) === endInput ? Math.min(Date.parse(endInput) / dayMs, today) : today;
  const startInput = params.get('start') ?? '';
  const candidate = /^\d{4}-\d{2}-\d{2}$/.test(startInput) ? Date.parse(startInput) / dayMs : NaN;
  const defaultStart = end - requestedDays + 1;
  const start = Number.isFinite(candidate) && candidate <= end && end - candidate <= 3652
    && dateKey(candidate) === startInput ? candidate : defaultStart;
  const days = end - start + 1;
  const referenceStart = start - days;
  const routineOptions = new Map();
  for (const workout of workouts) {
    if (workout.routine_id && !routineOptions.has(workout.routine_id)) routineOptions.set(workout.routine_id, workoutTitle(workout));
  }
  const defaultRoutine = params.get('view')==='routines' && !params.has('routine')
    ? workouts.find(({day,routine_id})=>routine_id&&day>=start&&day<=end)?.routine_id : '';
  const requestedRoutine = params.get('routine') ?? defaultRoutine;
  const routine = routineOptions.has(requestedRoutine) || requestedRoutine === '__unlinked' ? requestedRoutine : '';
  const routineWorkouts = workouts.filter((workout) => !routine || routine === routineKey(workout)
    || (routine === '__unlinked' && !routineKey(workout)));
  const muscles = [...new Set(routineWorkouts.flatMap((row) => (row.exercises ?? []).map((item) => item.primaryMuscle || 'unclassified')))].sort();
  const muscle = muscles.includes(params.get('muscle')) ? params.get('muscle') : '';
  const filtered = muscle ? routineWorkouts.map((workout) => ({ ...workout,
    exercises: (workout.exercises ?? []).filter((item) => (item.primaryMuscle || 'unclassified') === muscle),
  })).filter((workout) => workout.exercises.length) : routineWorkouts;
  const focus = filtered.filter(({ day }) => day >= start && day <= end);
  const comparePeriods = params.get('view') !== 'strength';
  const reference = comparePeriods ? filtered.filter(({ day }) => day >= referenceStart && day < start) : [];
  const referenceCovered = comparePeriods && workouts.at(-1)?.day <= referenceStart;
  const exerciseOptions = new Map();
  for (const workout of filtered) for (const exercise of workout.exercises ?? []) {
    if (!exerciseOptions.has(exerciseKey(exercise))) exerciseOptions.set(exerciseKey(exercise), exerciseTitle(exercise));
  }
  const choices = [...exerciseOptions].sort((a, b) => a[1].localeCompare(b[1]));
  const exercise = exerciseOptions.has(params.get('exercise')) ? params.get('exercise') : choices[0]?.[0];
  return reportView({ params, workouts, filtered, focus, reference, referenceCovered, routineOptions,
    routine, choices, exercise, start, end, today, days, username, muscles, muscle, routineWorkouts }, {
    format, escape, dateKey, dayOf, metrics, working, exerciseKey, exerciseTitle, workoutTitle,
    routineKey, progression, chart, bars, table, select, max, sum, liftVolume,
  });
}
