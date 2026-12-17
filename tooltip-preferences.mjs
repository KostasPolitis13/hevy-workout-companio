export const detailedCharts = new Map([
  ['Training volume over time','overview-volume'],
  ['Workouts over time','overview-workouts'],
  ['Training distribution','overview-muscle-distribution'],
  ['Personal records over time','strength-records'],
  ['Strength Progression by Muscle Group','strength-muscle-progression'],
  ['Muscle workload comparison','volume-muscle-comparison'],
  ['Muscle workload profile','volume-muscle-profile'],
  ['Primary muscle map','volume-muscle-map'],
  ['Muscle training frequency','volume-muscle-frequency'],
  ['Exercise Performance Trend','exercise-trend'],
  ['Load × reps','exercise-load-reps'],
  ['Training calendar','habits-calendar'],
  ['Training frequency','habits-training-frequency'],
  ['Weekday training rate','habits-weekday-rate'],
  ['Routine frequency','habits-routine-frequency'],
  ['Routine Workload Evolution','routine-workload'],
  ['Exercise rotation','routine-rotation'],
  ['Activity summaries','activity-summaries'],
  ['Annual calendars','activity-annual'],
  ['Selected workout vs routine history','history-routine-comparison'],
  ['Session Comparison History','history-session-trend'],
]);

const storageKey = 'hevy.detailed-tooltips.v1';
export const chartHasDetail = (state,id) => state.overrides?.[id] ?? (state.defaultEnabled===true);

export const enabledDetailCount = (state) =>
  [...detailedCharts.values()].filter((id)=>chartHasDetail(state,id)).length;

export function detailState(state) {
  const enabled = enabledDetailCount(state);
  return enabled===0?'false':enabled===detailedCharts.size?'true':'mixed';
}

export function toggleDetail(state,id) {
  if (!id) return {defaultEnabled:detailState(state)!=='true',overrides:{}};
  const overrides = {...state.overrides};
  const enabled = !chartHasDetail(state,id);
  if (enabled===(state.defaultEnabled===true)) delete overrides[id];
  else overrides[id] = enabled;
  return {defaultEnabled:state.defaultEnabled,overrides};
}

export function readDetailPreferences() {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    if (stored) return {
      defaultEnabled:stored.defaultEnabled===true,
      overrides:Object.fromEntries([...detailedCharts.values()]
        .filter((id)=>typeof stored.overrides?.[id]==='boolean').map((id)=>[id,stored.overrides[id]])),
    };
  } catch { /* Browser storage is optional. */ }
  return {defaultEnabled:false,overrides:{}};
}

export function saveDetailPreferences(state) {
  try { localStorage.setItem(storageKey,JSON.stringify(state)); }
  catch { /* Keep the active in-memory preference. */ }
}
