import { formatDate } from './dates.mjs';
import { majorMuscleGroup } from './muscle-view.mjs';
import { formatSignedVolume, formatVolume } from './volume-format.mjs';

const number = new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
const value = (n,unit='') => Number.isFinite(n)?number.format(n)+unit:'Unavailable';
const volume = (n) => formatVolume(n,' kg','Unavailable');
const percent = (n,total) => total?value(100*n/total,'%'):'Unavailable';
const median = (values) => {
  const sorted = [...values].sort((a,b)=>a-b);
  const middle = Math.floor(sorted.length/2);
  return sorted.length ? (sorted[middle]+sorted[Math.floor((sorted.length-1)/2)])/2 : null;
};
export const kpiPeriod = (start,end) => start===end?formatDate(start):formatDate(start)+' – '+formatDate(end);
export const kpiDetails = (definition,rows,method) => ({definition,rows,method});
const info = kpiDetails;

export function kpiTitle(label,id,details,context,escape) {
  const {definition,rows,method,segments} = details;
  return `${escape(label)} <button type="button" class="kpi-info-button" data-chart-tooltip aria-label="${escape('About '+label)}" aria-describedby="${id}">ⓘ</button>
<span hidden id="${id}" data-kpi-content><strong>${escape(label)}</strong><span class="kpi-context">${escape(context)}</span>
<span class="kpi-definition">${escape(definition)}</span>
<span class="kpi-metrics">${rows.map(([name,metric])=>`<span><span>${escape(name)}</span><b>${escape(metric)}</b></span>`).join('')}</span>
${segments?.some(Boolean)?`<span class="kpi-segments" aria-hidden="true">${segments.map((count,i)=>`<i style="flex-grow:${count}" data-segment="${i}"></i>`).join('')}</span>`:''}
<span class="kpi-method">${escape(method)}</span></span>`;
}

export function workoutKpis({rows,summary,eligible,metrics,days,week}) {
  const perWorkout = rows.map((row)=>metrics([row]));
  const durations = perWorkout.map(({minutes})=>minutes).filter(Number.isFinite);
  const setCounts = perWorkout.map(({sets})=>sets).filter(Number.isFinite);
  return {
    'Workouts':info('Number of logged workouts matching this selection.',[
      ['Workouts',summary.workouts],['Distinct training days',summary.days],
    ],'Each workout counts separately, including workouts logged on the same day.'),
    'Avg volume / workout':info('Average weighted volume across workouts with complete set data and positive eligible volume.',[
      ['Eligible volume',volume(eligible.length?eligible.reduce((total,n)=>total+n,0):null)],['Eligible workouts',eligible.length],
      ['Excluded workouts',rows.length-eligible.length],['Median eligible volume',volume(median(eligible))],
    ],'Sum eligible load × reps, then divide by eligible workouts. Unsupported set measurements do not contribute.'),
    'Working sets / workout':info('Average number of logged working sets per matching workout.',[
      ['Working sets',value(summary.sets)],['Workouts in scope',rows.length],['Workouts with complete sets',setCounts.length],
      ['Median sets',value(median(setCounts))],
    ],'Warm-ups are excluded. The average requires complete set data and at least one workout.'),
    'Avg workout duration':info('Average elapsed duration of the entire workout.',[
      ['Workouts with valid duration',durations.length],['Missing or invalid duration',rows.length-durations.length],
      ['Median',value(median(durations),' min')],['Shortest',value(Math.min(...durations),' min')],['Longest',value(Math.max(...durations),' min')],
    ],'Elapsed time is workout end minus start. The average requires a valid positive duration for every matching workout.'),
    'Workouts / week':info('Average workout frequency across the selected calendar period.',[
      ['Workouts',summary.workouts],['Calendar days',days],['Equivalent weeks',value(days/7)],
      ['Weeks with a workout',week?new Set(rows.map(({day})=>week(day))).size:'Unavailable'],
    ],'Divide workouts by selected calendar days and multiply by seven. Active weeks start on Monday.'),
  };
}

export function exerciseKpis({metric,latest,best,sessions,sets,measured,exercise}) {
  return {
    'Latest result':info('Best eligible result in the latest session with a recorded value.',[
      ['Exercise',exercise],['Metric',metric],['Latest session',latest==null?'Unavailable':formatDate(latest)],
      ['Sessions with a result',measured],
    ],'Uses the latest qualifying session inside the selected dates and current exercise and routine filters.'),
    'Historical best through range end':info('Highest eligible result in available history through the selected end date.',[
      ['Exercise',exercise],['Metric',metric],['Best session',best==null?'Unavailable':formatDate(best)],
    ],'The start date limits the analysis period. The historical best can come from an earlier matching session.'),
    'Working sessions':info('Logged sessions for the selected exercise.',[['Exercise',exercise],['Sessions',sessions]],
      'Counts distinct workouts containing at least one non-warm-up set for the exercise.'),
    'Working sets':info('Logged working sets for the selected exercise.',[['Exercise',exercise],['Working sets',sets],['Sessions',sessions]],
      'Counts all non-warm-up sets in the selected dates, including sets without a valid result for the chosen metric.'),
  };
}

export function volumeKpis({current,prior,delta,change,days,start,end,currentWorkouts,priorWorkouts,referenceCovered}) {
  const currentPeriod = kpiPeriod(start,end);
  const referencePeriod = kpiPeriod(start-days,start-1);
  const method = 'Sum eligible load × reps across weighted working sets. Warm-ups and unsupported measurements are excluded. Incomplete set data makes volume unavailable.';
  return {
    'Current Period volume':info('Total eligible volume in the Current Period.',[['Current Period',currentPeriod],['Workouts',currentWorkouts],['Volume',volume(current)]],method),
    'Reference Period volume':info('Total eligible volume in the immediately preceding period of equal length.',[
      ['Reference Period',referencePeriod],['Workouts',referenceCovered?priorWorkouts:'Unavailable'],['Volume',volume(prior)],
    ],method+' The full reference period must fall within imported history.'),
    'Volume change':info('Percentage difference between Current Period and Reference Period volume.',[
      ['Current Period',currentPeriod],['Reference Period',referencePeriod],['Current Period volume',volume(current)],
      ['Reference Period volume',volume(prior)],['Absolute change',formatSignedVolume(delta,' kg','Unavailable')],['Relative change',value(change,'%')],
    ],'Subtract Reference Period volume from Current Period volume and divide by Reference Period volume. A positive reference volume is required.'),
  };
}

export function activityKpis({stats,hours,days,rate},coverage,specificRoutine) {
  return {
    'Workouts':info('Matching workouts in the three-year window.',[['Workouts',days?stats.workouts:'Unavailable'],['Active days',days?stats.days:'Unavailable'],['Days in observed span',days]],
      'Each workout counts separately. '+coverage),
    'Active days':info('Distinct calendar days with at least one matching workout.',[['Active days',days?stats.days:'Unavailable'],['Workouts',days?stats.workouts:'Unavailable'],['Days in observed span',days]],
      'Multiple workouts on the same day contribute one active day. '+coverage),
    'Training Day Rate':info('Share of observed calendar days with at least one matching workout.',[
      ['Days in observed span',days],['Active days',days?stats.days:'Unavailable'],['Rate',value(rate==null?null:rate*100,'%')],
    ],coverage+(specificRoutine?' A day without this routine may contain other workouts.':'')),
    'Training hours':info('Total elapsed workout duration, in hours.',[['Workouts',days?stats.workouts:'Unavailable'],['Total duration',value(hours,' h')],['Days in observed span',days]],
      'Sum full workout durations and divide minutes by 60. Every matching workout requires a valid positive duration.'),
  };
}

export function strengthKpis(data) {
  const declined = data.comparisons.filter(({progression})=>progression.kg<0).length;
  const stable = data.comparable-data.improved-declined;
  const records = new Map();
  for (const record of data.records) {
    const group = majorMuscleGroup(record.primaryMuscle) ?? 'Unmapped';
    records.set(group,(records.get(group)??0)+1);
  }
  return {
    'Exercises benchmarked':info('Exercises with at least one eligible weighted working set in the selection.',[
      ['Benchmarked',data.benchmarked],['Comparable',data.comparable],['Without comparable sessions',data.benchmarked-data.comparable],
      ['Comparable share',percent(data.comparable,data.benchmarked)],
    ],'Requires a stable exercise ID, positive load and whole reps on a normal, drop, or failure set. Timed and distance sets are excluded.'),
    'Comparable exercises':{...info('Exercises with at least two workouts containing eligible sets at a shared rep count.',[
      ['Comparable',data.comparable],['Improved',data.improved],['Unchanged',stable],['Declined',declined],
      ['Improved share',percent(data.improved,data.comparable)],
    ],'Use the rep count shared by the most workouts. Ties use the longest span, then lower reps. Compare the heaviest set at those reps in the first and latest qualifying workouts.'),
      segments:[data.improved,stable,declined]},
    'New lifetime records':info('New estimated one-rep-max records set during the selected period.',[
      ['Records',data.records.length],['Distinct exercises',new Set(data.records.map(({key})=>key)).size],
      ...[...records].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])),
    ],'Eligible sets use 1–10 reps. Earlier imported history establishes the lifetime benchmark. The first benchmark is excluded. Select a bar in Personal records over time for session details.'),
  };
}
