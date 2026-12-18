import layout from './report-layout.json' with { type: 'json' };
import { estimateOneRepMax, strengthAnalysis } from './strength.mjs';
import { overviewIntervals } from './overview-tooltips.mjs';
import { analyticalTooltip, analyticsLink, detailAttributes, previewCount } from './tooltip-content.mjs';
import { formatSignedVolume, formatVolume } from './volume-format.mjs';
import { exerciseMethods, exercisePerformance } from './exercise-performance.mjs';
import { detailedCharts } from './tooltip-preferences.mjs';
import { kpiTitle, kpiDetails, kpiPeriod, workoutKpis, strengthKpis, exerciseKpis, volumeKpis, activityKpis } from './kpi-info.mjs';
import { muscleProgressionTitle, muscleProgressionMethod, muscleProgressionView } from './strength-muscle-view.mjs';
import { muscleMethods, muscleMetrics, muscleVisuals } from './muscle-view.mjs';
import { habitsMethods, trainingHabits } from './habits-view.mjs';
import { activityCoverageNote, activityView } from './activity-view.mjs';
import { historyMethods, sessionHistory } from './sessions-view.mjs';
import { routineEvolution, routineMethods } from './routine-evolution.mjs';
import { DATE_GRAINS, formatDate, nextPeriod, periodStart, weekStart } from './dates.mjs';

export function reportView(input, h) {
  const { params, workouts, filtered, focus, reference, referenceCovered, routineOptions, routine,
    choices, exercise, start, end, today, days, username, muscles, muscle, routineWorkouts } = input;
  const { format, escape, dateKey, dayOf, metrics, working, exerciseKey, exerciseTitle, workoutTitle,
    routineKey, progression, chart, bars, table, select, max, sum, liftVolume } = h;
  const demo = params.get('demo') === '1';
  const demoQuery = demo ? {demo:'1'} : {};
  const requested = params.get('view');
  const page = layout.pages.find(({ key }) => key === requested) ?? layout.pages[0];
  const url = (view, options = {}) => '/?' + new URLSearchParams({
    ...demoQuery, view, end: dateKey(end), days, start: dateKey(start), ...(view==='routines'&&!routine&&requested!=='routines'?{}:{routine}), muscle,
    ...(params.get('muscleMetric') ? { muscleMetric: params.get('muscleMetric') } : {}),
    ...(view==='history' && params.has('overviewReturn') ? {overviewReturn:params.get('overviewReturn')} : {}),
    ...(view==='history' && params.has('activityReturn') ? {activityReturn:params.get('activityReturn')} : {}),
    ...(view==='history' && requested==='history' ? Object.fromEntries(
      ['historySearch','historySort','sessionMetric'].filter((key)=>params.has(key)).map((key)=>[key,params.get(key)])) : {}),
    ...(exercise ? { exercise } : {}), ...options,
  });
  const link = (view, options) => escape(url(view, options));
  const outsidePeriod = (row) => row.day < start || row.day > end;
  // Workout drillthrough selects the exact session ID. A session outside the Analysis Period widens the dates explicitly.
  const workoutUrl = (row, options = {}) => {
    const from = Math.min(start,row.day), through = Math.max(end,row.day);
    const dates = !outsidePeriod(row) ? {} : through-from<=3652 ? {start:dateKey(from),end:dateKey(through)}
      : {start:dateKey(row.day),end:dateKey(row.day)};
    return url('history',{session:row.id,routine:routineKey(row)||'__unlinked',muscle:'',...dates,...options});
  };
  const workoutHref = (row, options) => escape(workoutUrl(row, options));
  const exerciseMuscles = new Map();
  const routineExercises = new Set();
  for (const row of workouts) for (const item of row.exercises ?? []) {
    const key = exerciseKey(item);
    if (!exerciseMuscles.has(key)) exerciseMuscles.set(key,item.primaryMuscle || 'unclassified');
  }
  for (const row of routineWorkouts) for (const item of row.exercises ?? []) routineExercises.add(exerciseKey(item));
  // Exercise drillthrough keeps the routine and muscle filters unless they would exclude the exercise.
  const exerciseUrl = (key, item) => {
    const primary = item?.primaryMuscle || exerciseMuscles.get(key) || 'unclassified';
    return url('progression',{exercise:key,...(routineExercises.has(key)?{}:{routine:''}),...(muscle&&primary!==muscle?{muscle:''}:{})});
  };
  const exerciseHref = (key, item) => escape(exerciseUrl(key, item));
  const sessionHelpers = { escape, exerciseKey, exerciseTitle, exerciseHref, working, liftVolume };
  const week = weekStart;
  const latest = metrics(focus);
  const prior = metrics(reference);
  const groups = (rows, getKey) => {
    const result = new Map();
    for (const row of rows) {
      const key = getKey(row);
      if (!result.has(key)) result.set(key, []);
      result.get(key).push(row);
    }
    return result;
  };
  const muscleLabel = (key) => key.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());
  const muscleStats = (rows) => {
    const result = new Map();
    for (const workout of rows) for (const item of workout.exercises ?? []) {
      const key = item.primaryMuscle || 'unclassified';
      const bucket = result.get(key) ?? { sets: 0, sessions: new Set(), exercises: new Map() };
      const count = working(item).length;
      bucket.sets += count;
      if (count) {
        bucket.sessions.add(workout.id);
        const exercise = bucket.exercises.get(exerciseKey(item)) ?? {key:exerciseKey(item),item,title:exerciseTitle(item),sets:0};
        exercise.sets += count;
        bucket.exercises.set(exerciseKey(item),exercise);
      }
      result.set(key, bucket);
    }
    return result;
  };
  const pickSets = (rows, key) => rows.flatMap((row) => (row.exercises ?? []).filter((item) => exerciseKey(item) === key)
    .flatMap((item) => (item.sets ?? []).map((set, index) => ({ row, item, set, index }))));
  const setTable = (sets) => table(['Date', 'Exercise', 'Set', 'Type', 'Load (kg)', 'Reps', 'Time (s)', 'Distance (m)'],
    sets.map(({ row, item, set, index }) => [formatDate(row.day), escape(exerciseTitle(item)), index + 1, escape(set.type),
      ...[set.weight_kg, set.reps, set.duration_seconds, set.distance_meters].map(format)]));
  const ratio = (value, total) => value == null || !total ? null : value / total;
  const percent = (value) => value == null ? '—' : `${format(value * 100)}%`;
  const values = new Map();
  const overview = page.key === 'overview';
  const strength = page.key === 'strength';
  const workload = page.key === 'workload';
  const exercisePage = page.key === 'progression';
  const habits = page.key === 'consistency';
  const routinesPage = page.key === 'routines';
  const heatmapsPage = page.key === 'heatmaps';
  const historyPage = page.key === 'history';
  const referenceStyle = page.key !== 'detail';
  const overviewCaptions = new Map([
    ['Avg volume / workout', 'Per workout with complete, positive logged volume'],
    ['Training volume over time', 'Monthly totals in the selected dates'],
    ['Workouts over time', 'Monthly totals in the selected dates'],
    ['Training distribution', 'Working sets by primary muscle group'],
    ['Recent workouts', 'Newest first · duration is for the full session'],
    ['Personal records over time', 'New lifetime estimated 1RM records · initial benchmarks excluded'],
    ['Training calendar','Three months at a time within the selected dates · weeks start Monday'],
    ['Training frequency','Workouts per week · trailing four weeks'],
    ['Weekday training rate','Share of occurrences with a workout'],
    ['Routine frequency','Workouts grouped by routine'],
    ['Exercise rotation','All selected sessions · scroll right for older dates'],
  ]);
  const reportNumber = (value, decimals = 0) => value == null ? '—' :
    new Intl.NumberFormat('en-GB', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
  const put = (title, body) => values.set(title, body);
  const hoverIcon = '<span class="hover-icon" aria-hidden="true"></span>';
  const detailControl = (id,name)=>`<button type="button" class="chart-detail-control" data-detail-toggle="${id}" aria-label="${escape('Detailed hover for '+name)}" aria-pressed="false">
    ${hoverIcon}<span>Detailed hover</span><span data-detail-state>Off</span></button>`;
  const globalHoverControl = `<div class="report-preferences">
    <button type="button" class="report-detail-control" role="checkbox" aria-checked="false" data-detail-toggle="" aria-labelledby="report-detail-label" aria-describedby="report-detail-help report-detail-status">
      ${hoverIcon}<span id="report-detail-label">Detailed tooltips</span><span class="detail-switch" aria-hidden="true"></span><span id="report-detail-status" data-detail-state>Off</span>
    </button><span id="report-detail-help" class="report-detail-help">Show extra chart insights on hover.</span>
  </div>`;
  let grainControl = '';
  let performanceControls = '';
  let routineControls = '';
  let roleControls = '';
  let historyControls = '';
  let sessionMetricControl = '';
  const performanceTitles = new Map();
  const routineContext = routineOptions.get(routine) ?? (routine==='__unlinked'?'Unlinked workouts':'All routines');
  let kpiContext = [kpiPeriod(start,end),routineContext,muscle?muscleLabel(muscle):''].filter(Boolean).join(' · ');
  let kpis = {};
  let calendarNav = '';
  const card = (title, value, suffix = '') => put(title, `<strong class="pbi-callout">${format(value)}${value == null ? '' : suffix}</strong>`);

  if (overview) {
    const overviewCard = (title, value, decimals = 0, unit = '', tone = '') =>
      put(title, `<strong class="pbi-callout ${tone}">${reportNumber(value, decimals)}${value == null ? '' : unit}</strong>`);
    const eligible = focus.map((row) => metrics([row]).volume).filter((value) => value > 0);
    kpis = workoutKpis({rows:focus,summary:latest,eligible,metrics,days,week});
    overviewCard('Workouts', latest.workouts, 0, '', 'overview-teal');
    put('Avg volume / workout', `<strong class="pbi-callout overview-blue">${formatVolume(ratio(sum(eligible), eligible.length))}</strong>`);
    overviewCard('Working sets / workout', ratio(latest.sets, latest.workouts), 1);
    overviewCard('Avg workout duration', latest.minutes, 1, ' min');
    overviewCard('Workouts / week', latest.workouts * 7 / days, 1);
    const grain = DATE_GRAINS.includes(params.get('grain')) ? params.get('grain') : 'month';
    const observed = groups(focus, ({day})=>periodStart(day,grain));
    const routineMatch = (row)=>!routine || (routine==='__unlinked' ? !routineKey(row) : routineKey(row)===routine);
    const muscleMatch = (row)=>!muscle || (row.exercises??[]).some((item)=>(item.primaryMuscle||'unclassified')===muscle);
    const context = {observed:groups(workouts.filter(({day})=>day>=start&&day<=end),({day})=>periodStart(day,grain)),
      active:Boolean(routine||muscle),matches:(row)=>routineMatch(row)&&muscleMatch(row),
      label:[routine?routineContext:'',muscle?muscleLabel(muscle):''].filter(Boolean).join(' · ')};
    const points = overviewIntervals({start,end,grain,workouts,observed,context},{periodStart,dateKey,metrics,groups,routineKey,
      routineLabel:(key)=>routineOptions.get(key)??'Unlinked workouts',escape,table,format,ratio,workoutTitle,
      workoutHref});
    grainControl = select('grain','Group charts by',DATE_GRAINS.map((key)=>[key,key[0].toUpperCase()+key.slice(1)]),grain)
      .replace('<select','<select data-date-grain');
    overviewCaptions.set('Training volume over time','Totals in the selected dates');
    overviewCaptions.set('Workouts over time','Totals in the selected dates');
    put('Training volume over time', chart(points.volume,
      'Training volume over time', 'line', ' kg', 'monthly-area', {volume:true}));
    put('Workouts over time', chart(points.workouts,
      'Workouts over time', 'columns', '', 'monthly-columns'));
    const distributionWorkouts = routineWorkouts.filter(({day})=>day>=start&&day<=end);
    const musclesBySets = [...muscleStats(distributionWorkouts)].filter(([, stats]) => stats.sets > 0).sort((a,b) => b[1].sets - a[1].sets);
    const distributionTotal = sum(musclesBySets.map(([,stats])=>stats.sets));
    const peak = musclesBySets[0]?.[1].sets ?? 0;
    const tick = peak > 180 ? 100 : peak > 45 ? 25 : peak > 15 ? 10 : 5;
    const axisMax = Math.ceil(peak / tick) * tick || tick;
    put('Training distribution', musclesBySets.length ? `<div class="overview-muscles"><div class="overview-muscle-rows">${musclesBySets.map(([key, stats],index) => {
      const share = 100*stats.sets/distributionTotal;
      const label = muscleLabel(key);
      const shareLabel = share < .1 ? '<0.1%' : format(share)+'%';
      const exercises = [...stats.exercises.values()].sort((a,b)=>b.sets-a.sets||a.title.localeCompare(b.title));
      const columns = ['Exercise','Working sets','Group share'];
      const cells = (entry,name)=>[name,format(entry.sets),format(100*entry.sets/stats.sets)+'%'];
      const rows = exercises.map((entry)=>cells(entry,analyticsLink(exerciseHref(entry.key,entry.item),entry.title,escape)));
      const context = kpiPeriod(start,end)+' · '+routineContext;
      const details = '<p>Exercise contributions</p>'+table(columns,exercises.slice(0,5).map((entry)=>cells(entry,escape(entry.title))))+
        previewCount(5,rows.length,'most working sets first')+'<p>Select this muscle to view all contributing exercises.</p>';
      const tooltip = analyticalTooltip(label,kpiPeriod(start,end)+' · '+routineContext,[
        ['Working sets',format(stats.sets)],['Share of total sets',shareLabel],['Sets per selected week',format(stats.sets*7/days)],
        ['Workouts',stats.sessions.size],['Exercises',exercises.length],
      ],details+'<p class="kpi-method">Share uses all primary muscles in the selected dates and routine.</p>',escape);
      const highlight = !muscle ? '' : key===muscle ? ' data-highlight="selected"' : ' data-highlight="muted"';
      return `<button type="button" class="overview-muscle-row"${highlight} ${detailAttributes({title:label,context,columns,rows},escape)} data-chart-tooltip data-compact-tooltip="${escape(label+' · '+format(stats.sets)+' working sets · '+shareLabel+' of total')}" aria-describedby="overview-muscle-${index}"><span>${escape(label)}</span><span class="overview-muscle-track" aria-hidden="true" style="--step:${100*tick/axisMax}%"><i style="width:${100*stats.sets/axisMax}%"></i></span></button>
      <div hidden id="overview-muscle-${index}">${tooltip}</div>`;
    }).join('')}</div>
<div class="overview-muscle-axis">${Array.from({ length: axisMax / tick + 1 }, (_, index) =>
    `<span style="left:${100*index*tick/axisMax}%">${reportNumber(index*tick)}</span>`).join('')}</div></div>` : '');
    put('Recent workouts', table(['Started', 'Workout', 'Duration', 'Working sets', 'Volume'], focus.map((row) => {
      const stats = metrics([row]);
      const overviewReturn = new URLSearchParams({start:dateKey(start),end:dateKey(end),routine,muscle,grain}).toString();
      return [formatDate(row.day), `<a class="overview-workout-link" href="${link('history',{session:row.id,routine:routineKey(row)||'__unlinked',muscle:'',overviewReturn})}">${escape(workoutTitle(row))}</a>`,
        stats.minutes == null ? '—' : `${reportNumber(stats.minutes)} min`, reportNumber(stats.sets),
        stats.volume > 0 ? formatVolume(stats.volume) : '—'];
    })));
  } else if (exercisePage) {
    const sets = pickSets(focus, exercise);
    const allSets = pickSets(filtered.filter(({day})=>day<=end), exercise);
    const chosen = filtered.flatMap(({exercises})=>exercises ?? []).find((item)=>exerciseKey(item)===exercise);
    const title = chosen ? exerciseTitle(chosen) : 'Exercise results';
    const result = exercisePerformance({sets,allSets,type:chosen?.trackingType,params,title},{
      groups,format,escape,table,liftVolume,routineLabel:(row)=>routineOptions.get(routineKey(row))??workoutTitle(row),
      sessionHref:workoutHref,
    });
    const {latest:performance,best,workingSessions,setsCount,points,label,unit}=result;
    kpis = exerciseKpis({metric:label,latest:performance?.session.row.day,best:best?.session.row.day,
      sessions:workingSessions,sets:setsCount,measured:points.length,exercise:title});
    performanceTitles.set('Latest result','Latest Performance');
    performanceTitles.set('Historical best through range end',result.key==='load'?'Historical Max Load':'Historical Best');
    const subtitle = (observation)=>observation
      ? [result.supportingMeasurement(observation)??label,formatDate(observation.session.row.day)].join(' · ')
      : label+' · Unavailable';
    overviewCaptions.set('Latest result',subtitle(performance));
    overviewCaptions.set('Historical best through range end',subtitle(best));
    overviewCaptions.set('Working sets',workingSessions?`${format(setsCount/workingSessions)} per working session`:'No working sessions in range');
    for (const key of ['Latest result','Historical best through range end']) {
      kpis[key].method += ' '+result.method;
      const observation = key==='Latest result'?performance:best;
      if (observation) {
        kpis[key].rows.push(['Recorded value',result.key==='volume'?formatVolume(observation.value):format(observation.value)+' '+unit]);
        const supporting = result.supportingMeasurement(observation);
        if (supporting) kpis[key].rows.push(['Recorded set context',supporting]);
      }
    }
    const exerciseCard = (label,value,suffix='',tone='') =>
      put(label,`<strong class="pbi-callout ${tone}">${format(value)}${value==null?'':suffix}</strong>`);
    const resultCard = (label,value,tone) => result.key==='volume'
      ? put(label,`<strong class="pbi-callout ${tone}">${formatVolume(value)}</strong>`) : exerciseCard(label,value,` ${unit}`,tone);
    resultCard('Latest result',performance?.value,'overview-teal');
    resultCard('Historical best through range end',best?.value,'overview-blue');
    exerciseCard('Working sessions',workingSessions);
    exerciseCard('Working sets',setsCount);
    performanceControls = select('performanceMetric','Metric',result.metrics.map(([key,label])=>[key,label]),result.key)+
      select('exerciseAxis','X-axis',[['session','Session Number'],['date','Workout Date']],result.dated?'date':'session');
    put('lineChart',chart(points,title+' · '+label,'line',` ${unit}`,'exercise-sessions',{volume:result.key==='volume'}));
    const lastLogged = allSets.reduce((latest,{row})=>Math.max(latest,row.day),-Infinity);
    overviewCaptions.set('lineChart',title+' · '+label+(!sets.length&&Number.isFinite(lastLogged)
      ?' · No sets in the selected dates · last logged '+formatDate(lastLogged):''));
    overviewCaptions.set('Load × reps','Working-set count by weight and repetitions');
    overviewCaptions.set('Set history','Newest session first · set numbers restart for each exercise block');
    put('Load × reps',result.heat);
    put('Set history',result.historyTable);
    input.exerciseChartTitle = 'Exercise Performance Trend';
  } else if (page.key === 'detail') {
    const inRange = progression(focus, exercise);
    const allTime = progression(filtered.filter(({ day }) => day <= end), exercise);
    const types = [[1, 'Load (kg)', ' kg'], [3, 'Time (s)', ' s'], [4, 'Distance (m)', ' m'], [2, 'Reps', ' reps'], [0, 'Estimated 1RM (kg)', ' kg']];
    const metric = types.find(([index]) => String(index) === params.get('metric'))
      ?? types.find(([index]) => allTime.some(({ values: row }) => row[index] != null)) ?? types[0];
    const [index, title, unit] = metric;
    const sets = pickSets(focus, exercise);
    const workSets = sets.filter(({ set }) => set.type !== 'warmup');
    const latestResult = inRange.find(({values})=>values[index]!=null);
    const historicalBest = max(allTime.map(({values})=>values[index]));
    kpis = exerciseKpis({metric:title,latest:latestResult?.day,
      best:historicalBest==null?null:allTime.find(({values})=>values[index]===historicalBest)?.day,
      sessions:inRange.length,sets:workSets.length,measured:inRange.filter(({values})=>values[index]!=null).length,
      exercise:choices.find(([key])=>key===exercise)?.[1]??'Unavailable'});
    card('Latest result', latestResult?.values[index], unit);
    card('Historical best through range end', historicalBest, unit);
    card('Working sessions', inRange.length);
    card('Working sets', workSets.length);
    put('lineChart', chart(inRange.slice().reverse().map(({ day, values: row }) => ({ label: dateKey(day), focus: row[index] })),
      title, 'line', unit));
    const pairs = groups(workSets.filter(({ set }) => set.weight_kg > 0 && set.reps > 0), ({ set }) => set.weight_kg);
    const loads = [...pairs.keys()].sort((a, b) => b - a);
    const reps = [...new Set([...pairs.values()].flatMap((rows) => rows.map(({ set }) => set.reps)))].sort((a, b) => a - b);
    put('Load × reps', table(['kg / reps', ...reps], loads.map((load) => [format(load), ...reps.map((rep) => {
      const count = pairs.get(load).filter(({ set }) => set.reps === rep).length;
      return `<span class="pbi-matrix" data-level="${Math.min(count, 3)}">${count || '·'}</span>`;
    })])));
    put('Set history', setTable(sets));
    input.metric = { types, index, title };
  } else if (workload) {
    const visual = muscleVisuals(input, { escape, table, working, liftVolume, muscleLabel, week, exerciseKey, exerciseTitle,
      exerciseHref, workoutHref, workoutTitle, routineLabel:(row)=>routineOptions.get(routineKey(row))??'Unlinked workouts' });
    const periodRow = (label,first,last,available=true) => `<div class="muscle-period-row"><strong>${label}</strong>
      <span>${kpiPeriod(first,last)}${available?'':'<small class="muscle-period-unavailable">Data unavailable</small>'}</span>
      <small>${days} ${days===1?'day':'days'}</small></div>`;
    const currentVolume = latest.volume;
    const priorVolume = referenceCovered ? prior.volume : null;
    const delta = currentVolume == null || priorVolume == null ? null : currentVolume-priorVolume;
    const change = priorVolume && delta != null ? delta / priorVolume * 100 : null;
    kpis = volumeKpis({current:currentVolume,prior:priorVolume,delta,change,days,start,end,
      currentWorkouts:latest.workouts,priorWorkouts:prior.workouts,referenceCovered});
    const cardValue = (n, tone='') => '<strong class="pbi-callout '+tone+'">'+formatVolume(n)+'</strong>';
    put('Current Period volume',cardValue(currentVolume,'overview-teal'));
    put('Reference Period volume',cardValue(priorVolume,'overview-blue'));
    put('Volume change','<strong class="pbi-callout">'+(change == null ? '—' : (change>0?'+':'')+change.toFixed(1)+'%')+'</strong>');
    overviewCaptions.set('Volume change',delta == null ? 'Reference comparison unavailable' : formatSignedVolume(delta));
    overviewCaptions.set('Muscle workload profile',visual.metricLabel);
    overviewCaptions.set('Muscle workload comparison',visual.metricLabel+' · by primary muscle');
    overviewCaptions.set('Primary muscle map','Working-set share · use the muscle, routine and date filters');
    overviewCaptions.set('Muscle training frequency','Distinct sessions · up to eight selected weeks');
    overviewCaptions.set('Muscle workload breakdown','Working sets and volume · Current Period vs Reference Period');
    put('image:0','<div class="muscle-period">'+periodRow('Current Period',start,end)+
      periodRow('Reference Period',start-days,start-1,referenceCovered)+'</div>');
    put('Muscle workload comparison',(visual.comparison||'<p class="pbi-empty">No matching observations.</p>')+visual.templates);
    put('Muscle workload profile',visual.radar);
    put('Primary muscle map','<div class="muscle-body">'+visual.body+'</div>');
    put('Muscle training frequency',visual.frequency);
    put('Muscle workload breakdown',visual.breakdown);
  } else if (strength) {
    const data = strengthAnalysis(workouts,focus,exerciseKey,exerciseTitle);
    const sessionsById = new Map(workouts.map((row)=>[row.id,row]));
    kpis = strengthKpis(data);
    const kg = (value) => format(value) + ' kg';
    const signed = (value) => value>0 ? '+' : '';
    const delta = ({ratio,kg:amount}) => signed(amount)+kg(amount)+' · '+signed(ratio)+(ratio*100).toFixed(1)+'%';
    const when = (session) => formatDate(session.startedAt);
    const describe = (session) => when(session)+' · '+kg(session.load)+' × '+session.reps+' reps';
    const cell = (session, measure = 'load') => session
      ? '<span title="'+escape(describe(session))+'">'+(measure==='reps'?format(session.reps):session.load.toFixed(1)+' kg')+
        '</span><small>'+escape(when(session))+'</small>'
      : '—';
    const grain = days<=31?'day':days<=112?'week':days<=730?'month':days<=1826?'quarter':'year';
    const recordsByPeriod = groups(data.records,({startedAt})=>periodStart(dayOf(startedAt),grain));
    const points = [];
    for(let day=periodStart(start,grain);day<=end;day=nextPeriod(day,grain)){
      const records = recordsByPeriod.get(day)??[];
      if (!records.length) {
        points.push({label:dateKey(day),grain,focus:0});
        continue;
      }
      const from = Math.max(start,day);
      const through = Math.min(end,nextPeriod(day,grain)-1);
      points.push({label:dateKey(day),grain,focus:records.length,
        period:from===through?formatDate(from):formatDate(from)+' – '+formatDate(through),
        routine:routineOptions.get(routine) ?? (routine==='__unlinked'?'Unlinked workouts':'All routines'),
        muscle:muscle?muscleLabel(muscle):'All primary muscles',
        records:records.sort((a,b)=>b.time-a.time || a.title.localeCompare(b.title)).map((record)=>({
          title:record.title, muscle:muscleLabel(record.primaryMuscle), date:when(record),
          day:dateKey(dayOf(record.startedAt)), load:record.load, reps:record.reps, previous:record.previousScore, best:record.score,
          exerciseUrl:exerciseUrl(record.key),
          workoutUrl:sessionsById.has(record.id)?workoutUrl(sessionsById.get(record.id)):url('history',{session:record.id,muscle:''}),
        }))});
    }
    overviewCaptions.set('Exercises benchmarked','At least one eligible working set');
    overviewCaptions.set('Comparable exercises',data.improved+' of '+data.comparable+' improved at the same reps');
    overviewCaptions.set('New lifetime records','In-range e1RM records against earlier imported history');
    overviewCaptions.set('Personal records over time','New lifetime estimated 1RM records · select a bar to explore');
    overviewCaptions.set(muscleProgressionTitle,'Median same-rep load change · select a group to view all exercises');
    overviewCaptions.set('Exercise progression ranking','First vs latest comparable load within selected dates');
    put('Exercises benchmarked','<strong class="pbi-callout overview-teal">'+data.benchmarked+'</strong>');
    put('Comparable exercises','<strong class="pbi-callout overview-blue">'+data.comparable+'</strong>');
    card('New lifetime records',data.records.length);
    put('Personal records over time',data.records.length?chart(points,'Personal records over time','columns','','records-columns'):
      '<p class="pbi-empty">No new lifetime e1RM records in these dates.</p>');
    const groupComparisons = muscle ? strengthAnalysis([],routineWorkouts.filter(({day})=>day>=start && day<=end),
      exerciseKey,exerciseTitle).comparisons : data.comparisons;
    put(muscleProgressionTitle,muscleProgressionView(groupComparisons,{start,end,muscle,escape,exerciseHref,
      sessionHref:(session)=>sessionsById.has(session.id)?workoutHref(sessionsById.get(session.id)):null}));
    const headings = [
      ['Exercise','Open Exercise Performance for this exercise.'],
      ['Latest reps','Reps in the latest comparable workout.'],
      ['First reps','Reps in the earliest comparable workout, at the same rep count.'],
      ['Latest load','Heaviest set at these reps in the latest qualifying workout.'],
      ['First load','Heaviest set at these reps in the earliest qualifying workout.'],
      ['Change %','Latest load minus first load, divided by first load. Hover for the change in kilograms.'],
      ['Total sessions','Distinct workouts in the selected dates and filters that logged this exercise, including sessions at other rep counts.'],
      ['Period best','Heaviest eligible load at the selected rep count within the selected dates.'],
    ].map(([label,help])=>label+' <span class="strength-info" tabindex="0" aria-label="'+escape(help)+'" title="'+escape(help)+'">ⓘ</span>');
    const rank = table(headings,data.ranking.map((row)=>[
      analyticsLink(exerciseHref(row.key),row.title,escape),
      cell(row.latest,'reps'),cell(row.first,'reps'),cell(row.latest),cell(row.first),
      row.progression?'<span data-change="'+row.progression.ratio+'" data-kilograms="'+row.progression.kg+'" title="'+escape(delta(row.progression))+'">'+signed(row.progression.ratio)+(100*row.progression.ratio).toFixed(1)+'%</span>':
        !row.eligibleSessions?'No eligible sets':row.eligibleSessions===1?'One eligible workout':'No shared rep count',
      '<span data-count="'+row.totalSessions+'">'+format(row.totalSessions)+'</span>',
      cell(row.periodBest),
    ]));
    put('Exercise progression ranking','<div class="strength-ranking"><div class="strength-ranking-header">'+
      '<div><h3>Exercise progression ranking</h3><p class="overview-caption">'+escape(overviewCaptions.get('Exercise progression ranking'))+'</p></div>'+
      '<div class="strength-controls">'+
      '<label>Find exercise <input type="search" data-strength-search></label>'+
      '<label>Sort <select data-strength-sort><option value="change">Change (%)</option><option value="kilograms">Change (kg)</option><option value="sessions">Most sessions</option><option value="name">Exercise name</option></select></label>'+
      '<details><summary>How comparisons work</summary><p>We use the rep count logged in the most distinct workouts. Ties use the longest span, then the lower rep count. Each workout contributes its heaviest eligible set at those reps. Lifetime records use estimated 1RM from qualifying sets of 1–10 reps and compare against earlier imported history, including workouts outside the selected dates.</p></details></div></div>'+
      rank+'<p class="pbi-empty" data-strength-empty hidden>No matching exercises.</p></div>');
  } else if (routinesPage) {
    const result = routineEvolution(input,{metrics,escape,table,groups,working,exerciseKey,exerciseTitle,workoutTitle,link,url,chart,liftVolume,
      exerciseHref,exerciseUrl,workoutHref,workoutUrl,sessionHelpers});
    const rules = 'Counts workouts by unique session. The selected dates and routine determine which sessions count.';
    kpis = {
      'Completed Sessions':kpiDetails('Logged workouts in the current selection.',[['Sessions',result.completed],['With exercise data',result.denominator]],rules),
      'Avg Exercises / Session':kpiDetails('Mean distinct exercises per session with an exercise list.',[['Eligible sessions',result.denominator],['Average',format(result.avgExercises)]],'Repeated exercise blocks count as one exercise per workout. Missing exercise lists are excluded.'),
      'Avg Working Sets / Session':kpiDetails('Mean non-warm-up sets per session with complete set data.',[['Eligible sessions',result.countWithSets],['Average',format(result.avgSets)]],'Includes sets across repeated blocks. Sessions with incomplete set lists are excluded.'),
      'Core Exercises':kpiDetails('Exercises appearing in at least 80% of eligible sessions for a linked routine.',[['Core exercises',format(result.core)],['Eligible sessions',result.denominator]],'Requires one linked routine and at least five sessions with an exercise list. Coverage measures consistency of appearance.'),
    };
    card('Completed Sessions',result.completed);
    card('Avg Exercises / Session',result.avgExercises);
    card('Avg Working Sets / Session',result.avgSets);
    card('Core Exercises',result.core);
    routineControls=select('routineMetric','Metric',[['sets','Working sets'],['exercises','Distinct exercises']],result.metric);
    roleControls=select('roleSort','Sort by',[['coverage','Session coverage'],['position','Typical position'],['name','Exercise name']],params.get('roleSort')||'coverage');
    overviewCaptions.set('Routine Workload Evolution',result.metricLabel+' · oldest session first');
    overviewCaptions.set('Exercise roles',result.roleNote);
    put('Routine Workload Evolution',result.evolution);
    put('Exercise rotation',result.rotation);
    put('Exercise roles',result.roleTable);
  } else if (historyPage) {
    const result = sessionHistory(input,{metrics,escape,table,workoutTitle,exerciseTitle,exerciseKey,routineKey,link,url,chart,dateKey,
      exerciseHref,exerciseUrl,workoutHref,workoutUrl,outsidePeriod,sessionHelpers});
    for (const {label,info,value,unit} of result.kpis) {
      kpis[label]=info;
      if (unit===' kg') put(label,`<strong class="pbi-callout">${formatVolume(value)}</strong>`);
      else card(label,value,unit);
    }
    historyControls=`<label class="history-search">Find workout <input type="search" name="historySearch" value="${escape(params.get('historySearch'))}"></label>
      <button type="submit" class="history-search-button">Search</button>`+
      select('historySort','Sort by',[['newest','Newest first'],['oldest','Oldest first'],['workout','Workout name'],['sets','Working sets'],['volume','Volume']],params.get('historySort')??'newest');
    sessionMetricControl=select('sessionMetric','Metric',result.metricOptions.map(([key,label])=>[key,label]),result.metric[0]);
    overviewCaptions.set('Workout history',result.selectionNote);
    overviewCaptions.set('Session Comparison History','Selected workout in teal · up to ten earlier workouts of the same routine');
    put('Workout history',result.list);
    put('Selected workout vs routine history',result.comparison);
    put('Selected session',result.details);
    put('Session Comparison History',result.trend);
  } else if (habits) {
    const result = trainingHabits(input,{dateKey,week,groups,escape,chart,routineKey,metrics,table,workoutTitle,
      sessionHref:workoutHref});
    const prep = (value) => value==null?'—':`${format(value*100)}%`;
    const current = result.currentStreak;
    const longest = result.longestStreak;
    kpis = {
      'Active weeks':kpiDetails('Share of weeks with at least one matching workout.',[
        ['Active weeks',result.activeWeeks],['Eligible weeks',result.totalWeeks],['Active week rate',prep(result.activeRate)],
      ],'Weeks start on Monday. Partial weeks at either end count toward the denominator.'),
      'Current Streak':kpiDetails('Consecutive active weeks ending in the week of the selected end date.',[
        ['Weeks in streak',result.streak],['Selected end date',formatDate(end)],['Workouts in streak',current.workouts],
      ],'Weeks start on Monday. A week is active if it contains at least one matching workout in the selected dates.'),
      'Longest streak · weeks':kpiDetails('Longest run of active weeks within the selection.',[
        ['Longest streak',result.longest],['Start',formatDate(longest.start)],['End',formatDate(longest.end)],
        ['Workouts',longest.workouts],['Workouts per week',result.longest?format(longest.workouts/result.longest):'—'],
      ],'Each consecutive Monday-start week requires a matching workout inside the selected dates. When streaks tie, the latest is shown.'),
      'Training Days · Last 28d':kpiDetails('Share of calendar days trained in the 28 days ending on the selected end date.',[
        ['Trailing period',kpiPeriod(end-27,end)],['Training days',result.recentDays??'Unavailable'],['Calendar days',28],
        ['Share trained',prep(result.currentRate)],
      ],'The window can extend before the selected start date. The result requires coverage from imported workout history.'),
    };
    overviewCaptions.set('Current Streak','Consecutive active weeks at range end');
    overviewCaptions.set('Training Days · Last 28d','Share of calendar days trained');
    put('Active weeks', `<strong class="pbi-callout overview-teal">${prep(result.activeRate)}</strong>`);
    put('Current Streak', `<strong class="pbi-callout overview-blue">${result.streak}</strong>`);
    card('Longest streak · weeks',result.longest);
    put('Training Days · Last 28d', `<strong class="pbi-callout">${prep(result.currentRate)}</strong>`);
    put('Training calendar',result.calendar);
    calendarNav = result.calendarNav;
    put('Training frequency',result.frequency);
    put('Weekday training rate',result.rate);
    put('Routine frequency',result.routineChart);
  } else if (heatmapsPage) {
    const result = activityView(input,{dateKey,week,groups,metrics,escape,table,link,workoutTitle});
    kpiContext = [result.low<=result.high?kpiPeriod(result.low,result.high):'No covered dates',routineContext].join(' · ');
    kpis = activityKpis(result,activityCoverageNote,Boolean(routine));
    input.year = result;
    put('Workouts','<strong class="pbi-callout overview-teal">'+format(result.days?result.stats.workouts:null)+'</strong>');
    put('Active days','<strong class="pbi-callout overview-blue">'+format(result.days?result.stats.days:null)+'</strong>');
    card('Training Day Rate',result.rate==null?null:result.rate*100,'%');
    card('Training hours',result.hours,' h');
    const controls = (title)=>detailControl(detailedCharts.get(title),title);
    put('image:0',`<div class="activity-toolbar"><span>Workout counts · scale shared across years within each panel</span>${controls('Activity summaries')}</div>`+result.summary);
    const legend = ['zero','one','multiple','unavailable','future'].map((state,index)=>
      `<span><i data-activity-state="${state}" aria-hidden="true"></i>${['No matching workouts','One workout','Multiple workouts','Outside observed history','Future date'][index]}</span>`).join('');
    result.annual.forEach((value,index)=>put('image:'+(index+1),(index===0?
      `<div class="activity-toolbar"><div class="activity-legend">${legend}</div>${controls('Annual calendars')}</div>`:'')+value));
  }

  const box = ([x,y,width,height]) => `left:${100*x/page.width}%;top:${y}px;width:${100*width/page.width}%;height:${height}px;--pbi-visual-height:${height}px`;
  let imageIndex = 0;
  const visuals = page.visuals.flatMap((visual) => {
    if (!exercisePage || visual.type !== 'slicer') return [visual];
    const [,y,,height] = visual.box;
    if (visual.field === 'Date.Date') return [{ ...visual, box:[582,y,263,height] }];
    if (visual.field !== 'Exercise.Primary Muscle') return [visual];
    return [
      { ...visual, field:'Exercise.Muscle Group', box:[862,y,225,height] },
      { ...visual, field:'Exercise.Exercise', box:[1106,y,308,height] },
    ];
  });
  const fields = visuals.map((visual,visualIndex) => {
    const { type, title, text, field } = visual;
    let content = '';
    let kind = 'visual';
    let hiddenSlot = false;
    let bounds = visual.box;
    let detailId = (!exercisePage && title==='Load × reps'?undefined:detailedCharts.get(title)) ??
      (exercisePage && type==='lineChart'?detailedCharts.get('Exercise Performance Trend'):undefined);
    if (type === 'actionButton') {
      if (visual.target) {
        const back = historyPage && visual.target==='overview' && params.get('overviewReturn');
        const activityBack = historyPage && visual.target==='heatmaps' && params.get('activityReturn');
        const href = activityBack ? escape('/?'+new URLSearchParams({...demoQuery,view:'heatmaps',...Object.fromEntries(
          [...new URLSearchParams(activityBack)].filter(([key])=>['year','routine'].includes(key)))})) : back ? escape('/?'+new URLSearchParams({...demoQuery,view:'overview',...Object.fromEntries(
          [...new URLSearchParams(back)].filter(([key])=>['start','end','routine','muscle','grain'].includes(key)))})) : link(visual.target);
        content = `<a class="pbi-nav" ${page.key === visual.target ? 'aria-current="page"' : ''} href="${href}">${escape(text)}</a>`;
      }
      else if (visual.clear) content = `<a class="pbi-nav" data-clear-slicers href="/?view=${page.key}${demo?"&amp;demo=1":""}${routinesPage?'&amp;routine=':''}${page.key === 'detail' && exercise ? '&amp;exercise=' + escape(encodeURIComponent(exercise)) : ''}">${escape(text)}</a>`;
      else return '';
      kind = 'action';
    } else if (type === 'textbox') {
      kind = 'text';
      if (visual.box[0] === 0) kind = 'rail';
      else if (text === 'H') { kind = 'brand'; content = 'H'; }
      else if (visual.box[0] > 180 && visual.box[1] < 60) {
        kind = 'title';
        content = `<h2>${escape(text)}</h2>${globalHoverControl}`;
      }
      else if (visual.box[0] > 180 && visual.box[1] === 82) {
        kind = 'text pbi-subtitle';
        bounds = [bounds[0],104,bounds[2],bounds[3]];
        content = escape(heatmapsPage?`${input.year.year-2}–${input.year.year} · independent of Analysis Period`:text);
      }
      else if (visual.box[1] > 700) content = referenceStyle ? 'Fitness data<br>Local data package' : `Fitness data<br>${escape(username)}`;
      else if (referenceStyle && text === 'Hevy Analytics') content = 'Hevy<br>Analytics';
      else content = escape(text);
    } else if (type === 'slicer') {
      kind = 'slicer';
      if (field === 'Date.Date') content = referenceStyle ? `<fieldset class="overview-date"><legend>${workload ? 'Current Period' : 'Analysis Period'}</legend>
<input aria-label="Start date" name="start" type="date" value="${dateKey(start)}" max="${dateKey(today)}" required>
<input aria-label="End date" name="end" type="date" value="${dateKey(end)}" min="${dateKey(start)}" max="${dateKey(today)}" required>
<button type="submit" class="overview-apply" aria-label="Apply date range">Apply</button></fieldset>` : `<label>Dates<input name="start" type="date" value="${dateKey(start)}" max="${dateKey(today)}" required></label>
<label>Through<input name="end" type="date" value="${dateKey(end)}" min="${dateKey(start)}" max="${dateKey(today)}" required></label><button type="submit" aria-label="Apply date range">Apply</button>`;
      if (field === 'Routine.Routine') content = select('routine', 'Routine', [['', referenceStyle ? 'All' : 'All workouts'], ['__unlinked', 'Unlinked workouts'], ...routineOptions], routine);
      if (field === 'Exercise.Muscle Group' || field === 'Exercise.Primary Muscle') {
        content = select('muscle',exercisePage ? 'Primary Muscle Group' : 'Primary muscle',
          [['',referenceStyle ? 'All' : 'All muscles'], ...muscles.map((key)=>[key,muscleLabel(key)])], muscle);
      }
      if (field === 'Exercise.Exercise') content = select('exercise','Exercise',
        choices.length ? choices : [['','No exercises']],exercise);
      if (field === 'Heatmap Year.Year') content = select('year','Ending Year',
        [['','Latest Available'],...input.year.choices.map((year)=>[year,year])],input.year.choice);
      if (field === 'Muscle Metric.Metric') content = select('muscleMetric','Muscle metric',
        muscleMetrics, params.get('muscleMetric') ?? '');
    } else {
      const key = title ?? (type === 'image' ? `image:${imageIndex++}` : type);
      if (workload && key === 'image:0') {
        kind = 'period';
        bounds = [bounds[0],96,315,62];
      }
      content = values.get(key) ?? '';
      hiddenSlot = !content && !title;
      const rankingHeader = strength && title === 'Exercise progression ranking';
      const heading = rankingHeader ? '' : performanceTitles.get(title) ?? title ?? (type === 'lineChart' ? input.exerciseChartTitle ?? (input.metric ? `${input.metric.title} by session` : '') : '');
      const caption = referenceStyle && !rankingHeader ? overviewCaptions.get(title ?? type) : '';
      const method = title===muscleProgressionTitle ? muscleProgressionMethod : workload?muscleMethods.get(title):exercisePage?exerciseMethods.get(title??type):habits?habitsMethods.get(title):routinesPage?routineMethods.get(title):historyPage?historyMethods.get(title):null;
      const methodId = 'chart-method-'+visualIndex;
      const info = method ? ` <button type="button" class="strength-info muscle-progression-info" data-chart-tooltip aria-label="${escape('About '+heading.toLowerCase())}" aria-describedby="${methodId}">ⓘ</button>
      <span hidden id="${methodId}">${escape(method)}</span>` : '';
      const headingContent = type==='cardVisual' && kpis[title] ? kpiTitle(heading,`kpi-${visualIndex}`,kpis[title],kpiContext,escape) : escape(heading);
      const headingMarkup = heading ? `<h3>${headingContent}${info}</h3>` : '';
      const chartHeader = detailId ? `<div class="chart-header">${headingMarkup}<div class="chart-header-controls">
        ${detailId==='overview-volume'?`<div class="date-grain">${grainControl}</div>`:''}
        ${detailId==='exercise-trend'?`<div class="exercise-chart-options">${performanceControls}</div>`:''}
        ${detailId==='routine-workload'?`<div class="date-grain report-visual-control">${routineControls}</div>`:''}
        ${detailId==='habits-calendar'?calendarNav:''}
        ${detailId==='history-session-trend'?`<div class="date-grain report-visual-control">${sessionMetricControl}</div>`:''}
        ${detailControl(detailId,heading)}</div></div>` : routinesPage&&title==='Exercise roles'?`<div class="chart-header">${headingMarkup}<div class="date-grain report-visual-control">${roleControls}</div></div>`:
        historyPage&&title==='Workout history'?`<div class="chart-header">${headingMarkup}<div class="chart-header-controls date-grain report-visual-control">${historyControls}</div></div>`:headingMarkup;
      const trendLegend = detailId==='exercise-trend'&&content.includes('data-chart') ? '<span class="exercise-trend-legend"><span>Latest</span><span>Period best</span></span>' : '';
      const captionMarkup = caption ? `<p class="overview-caption" title="${escape(caption)}">${escape(caption)}</p>` : '';
      content = `${chartHeader}${trendLegend?`<div class="exercise-trend-caption">${captionMarkup}${trendLegend}</div>`:captionMarkup}${content || '<p class="pbi-empty">No matching observations.</p>'}`;
      if (heatmapsPage && type==='image') {
        detailId = detailedCharts.get(key==='image:0'?'Activity summaries':'Annual calendars');
        if (key==='image:0') bounds=[bounds[0],bounds[1],bounds[2],bounds[3]+32];
        if (key==='image:1') bounds=[bounds[0],bounds[1]+32,bounds[2],bounds[3]+30];
        if (key==='image:2'||key==='image:3') bounds=[bounds[0],bounds[1]+62,bounds[2],bounds[3]];
      }
    }
    const result = kind === 'visual' || kind === 'period' || (heatmapsPage&&kind.includes('pbi-subtitle'));
    if (workload && kind==='visual' && bounds[1]>=135) bounds = [bounds[0],bounds[1]+36,bounds[2],bounds[3]];
    return `<section class="pbi-slot pbi-${kind} ${type === 'cardVisual' ? 'pbi-card' : ''}"${result ? ' data-report-result' : ''}${detailId ? ` data-detail-chart="${detailId}"` : ''}${hiddenSlot ? ' hidden' : ''} style="${box(bounds)}">${content}</section>`;
  }).join('');
  const hidden = [
    ...Object.entries(demoQuery), ['view',page.key], ['days',days],
    ...(page.visuals.some(({ field }) => field === 'Routine.Routine') ? [] : [['routine',routine]]),
    ...(!['overview','strength','workload','progression'].includes(page.key) ? [['muscle',muscle]] : []),
    ...(page.key === 'detail' ? [['exercise',exercise ?? ''],['metric',input.metric.index]] : []),
    ...(historyPage ? [['session',params.get('session') ?? '']] : []),
    ...(historyPage && params.has('overviewReturn') ? [['overviewReturn',params.get('overviewReturn')]] : []),
    ...(historyPage && params.has('activityReturn') ? [['activityReturn',params.get('activityReturn')]] : []),
  ].map(([name,value])=>`<input type="hidden" name="${name}" value="${escape(value)}">`).join('');
  return `<section class="pbi-shell" style="--pbi-page:${layout.theme.background};--pbi-panel:${layout.theme.panel};--pbi-border:${layout.theme.border};--pbi-text:${layout.theme.foreground};--pbi-accent:${layout.theme.accent}">
<form lang="en-GB" class="pbi-canvas${referenceStyle ? ' pbi-overview' : ''} pbi-view-${page.key}${strength ? ' pbi-strength' : ''}${workload ? ' pbi-workload' : ''}${exercisePage ? ' pbi-exercise' : ''}${habits ? ' pbi-habits' : ''}" method="get" action="/" aria-label="${escape(page.name)}" style="height:${page.height+(workload?36:heatmapsPage?62:0)}px;width:${page.width}px">${hidden}${fields}</form></section>
<div class="pbi-footer"><p class="report-filter-status" role="status" hidden></p>${demo ? '' : '<form id="pbi-sync" method="post" action="/refresh" data-busy="Syncing workouts…"><button>Sync workouts</button></form><form method="post" action="/disconnect" data-busy="Ending session…"><button>End local session</button></form>'}</div>`;
}
