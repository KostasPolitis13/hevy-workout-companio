import bodyTemplate from './muscle-map.mjs';
import { formatDate } from './dates.mjs';
import { analyticalTooltip, analyticsLink, detailAttributes, previewCount } from './tooltip-content.mjs';
import { formatVolume } from './volume-format.mjs';

export const muscleMethods = new Map([
  ['Muscle workload comparison','Compares each primary muscle in the Current Period and the immediately preceding, equal-length Reference Period. Weekly metrics use calendar days. Share uses all routine-filtered working sets and changes are shown in percentage points. The Primary muscle filter highlights its muscle and keeps the others for comparison.'],
  ['Muscle workload profile','Each axis combines the primary muscles assigned to one major muscle group. Sessions are counted once per group. The Muscle metric selector controls the Current Period and Reference Period series and their scale.'],
  ['Primary muscle map','Colours show each primary muscle’s share of all routine-filtered working sets in the selected dates. The Primary muscle filter highlights its region and dims the others. Sets are attributed to the exercise’s recorded primary muscle. Colours describe logged workload. They cannot establish muscle activation, growth, recovery, or effectiveness.'],
  ['Muscle training frequency','Each cell counts distinct workouts with logged sets for that muscle in the selected part of a Monday-start week. Working-set totals exclude warm-ups. Up to eight weeks are shown.'],
  ['Muscle workload breakdown','Compares the Current Period with the preceding equal-length Reference Period. Working sets exclude warm-ups. Eligible load × reps gives volume. Weekly tonnes use seven calendar days. Relative volume change divides by Reference Period volume. Share change subtracts percentages and is reported in percentage points. Missing or unsupported values are shown as dashes.'],
]);

export const muscleMetrics = [['','All'],['sets','Working sets / week'],['volume','Volume / week (kg)'],
  ['sessions','Sessions / week'],['share','Working-set share (%)']];

export const majorMuscleGroups = [
  ['Shoulders','shoulders deltoids front_delts side_delts rear_delts'],
  ['Chest','chest upper_chest lower_chest pectorals'],
  ['Arms','biceps triceps forearms arms'],
  ['Core','abdominals abs obliques core serratus'],
  ['Legs','quadriceps hamstrings glutes calves adductors abductors legs hip_flexors'],
  ['Back','upper_back lower_back back lats trapezius traps rhomboids'],
];
const majorMuscleByPrimary = new Map(majorMuscleGroups.flatMap(([label,keys])=>keys.split(' ').map((key)=>[key,label])));
export const majorMuscleGroup = (primary) => majorMuscleByPrimary.get(primary);

export function muscleVisuals(input, h) {
  const { referenceCovered, routineWorkouts, start, end, days, params, muscle: selectedMuscle } = input;
  // Comparative visuals keep every primary muscle in the date and routine scope; the muscle filter highlights.
  const focus = routineWorkouts.filter(({day})=>day>=start && day<=end);
  const reference = routineWorkouts.filter(({day})=>day>=start-days && day<start);
  const emphasis = (selected) => !selectedMuscle ? '' : selected ? ' data-context-selected' : ' data-context-muted';
  const selectedGroup = selectedMuscle ? majorMuscleGroup(selectedMuscle) : null;
  const { dateKey, escape, table, working, liftVolume, muscleLabel, week } = h;
  const requested = params.get('muscleMetric');
  const metric = muscleMetrics.some(([key])=>key===requested) && requested ? requested : 'sets';
  const metricLabel = muscleMetrics.find(([key]) => key === metric)?.[1] ?? muscleMetrics[1][1];
  const decimal = (n) => n == null ? '—' : n.toFixed(1);
  const signed = (n, suffix) => n == null ? '—' : `${n > 0 ? '+' : ''}${decimal(n)}${suffix}`;
  const valid = (value) => value != null && Number.isFinite(value);
  const stats = (rows, include) => {
    let sets = 0;
    let volume = 0;
    const sessions = new Map();
    const workedDays = new Set();
    const exercises = new Map();
    for (const row of rows) for (const exercise of row.exercises ?? []) {
      if (!include.has(exercise.primaryMuscle || 'unclassified')) continue;
      const count = working(exercise).length;
      sets += count;
      const blockVolume = liftVolume(exercise);
      volume += blockVolume;
      if (exercise.sets?.length) {
        const session = sessions.get(row.id) ?? {row,sets:0};
        session.sets += count;
        sessions.set(row.id,session);
      }
      if (count) {
        const key = h.exerciseKey(exercise);
        const entry = exercises.get(key) ?? {key,item:exercise,title:h.exerciseTitle(exercise),sets:0,volume:0,sessions:new Set()};
        entry.sets += count;
        entry.volume += blockVolume;
        entry.sessions.add(row.id);
        exercises.set(key,entry);
      }
      if (count) workedDays.add(row.day);
    }
    return { sets, volume, sessions, exercises, days:workedDays.size };
  };
  const keysIn = (rows) => new Set(rows.flatMap((row) => (row.exercises ?? [])
    .map((exercise) => exercise.primaryMuscle || 'unclassified')));
  const currentTotal = stats(routineWorkouts.filter(({day})=>day>=start && day<=end), keysIn(routineWorkouts)).sets;
  const priorTotal = stats(routineWorkouts.filter(({day})=>day>=start-days && day<start), keysIn(routineWorkouts)).sets;
  const measure = (data,total) => {
    if (metric === 'volume') return data.sets && !data.volume ? null : data.volume * 7 / days;
    if (metric === 'sessions') return data.sessions.size * 7 / days;
    if (metric === 'share') return total ? data.sets * 100 / total : null;
    return data.sets * 7 / days;
  };
  const compare = (items) => {
    const include = new Set(items);
    const current = stats(focus,include);
    const previous = stats(reference,include);
    return {current,previous,a:measure(current,currentTotal),b:referenceCovered ? measure(previous,priorTotal) : null};
  };
  const values = [...new Set([...keysIn(focus), ...(referenceCovered ? keysIn(reference) : [])])]
    .map((key)=>({key,label:muscleLabel(key),...compare([key])}));
  const range = (a,b) => a===b?formatDate(a):formatDate(a)+' – '+formatDate(b);
  const context = 'Current Period '+range(start,end)+' · Reference Period '+range(start-days,start-1)+(referenceCovered?'':' (unavailable)');
  const units = {sets:' sets/wk',volume:' kg/wk',sessions:' sessions/wk',share:'%'};
  const display = (n,unit='')=>valid(n)?decimal(n)+unit:'—';
  // Volume rates use whole kilograms; set, session and share rates keep one decimal.
  const metricValue = (n,unit='')=>metric==='volume'?formatVolume(valid(n)?n:null,unit):display(n,unit);
  const exerciseLink = (entry)=>h.exerciseHref?analyticsLink(h.exerciseHref(entry.key,entry.item),entry.title,escape):escape(entry.title);
  const relative = (a,b)=>valid(a)&&valid(b)&&b!==0 ? 100*(a/b-1) : null;
  const templates = [];
  const trigger = (short,title,period,rows,detail='',note='')=>{
    const id = 'volume-tooltip-'+templates.length;
    const body = (detail.preview??detail)+note;
    templates.push(`<div hidden id="${id}" data-volume-tooltip>${analyticalTooltip(title,period,rows,body,escape)}</div>`);
    return `data-chart-tooltip data-compact-tooltip="${escape(short)}" aria-describedby="${id}" ${detailAttributes({title,context:short+' · '+period,columns:detail.columns,rows:detail.rows??[]},escape)}`;
  };
  const preview = (columns,rows,limit=4,explorerRows=rows,explorerColumns=columns)=>({
    columns:explorerColumns,rows:explorerRows,preview:rows.length ? table(columns,rows.slice(0,limit))+
      previewCount(limit,rows.length,'largest contributions first')+'<p>Select to view all contributions.</p>':'',
  });
  const metricMethod = {
    sets:'Non-warm-up sets per seven calendar days.',
    volume:'Eligible load × reps in kilograms per seven calendar days.',
    sessions:'Distinct workouts with logged sets per seven calendar days.',
    share:'Percent of all working sets for the selected routine and dates.',
  }[metric];
  const compareRows = (a,b)=>[
    ['Metric',metricLabel],['Current Period',metricValue(a,units[metric])],['Reference Period',metricValue(b,units[metric])],
    ['Absolute change',metric==='volume'?(valid(a)&&valid(b)?(a>b?'+':'')+formatVolume(a-b,units.volume):'—')
      :signed(valid(a)&&valid(b)?a-b:null,metric==='share'?' pp':units[metric])],
    ['Relative change',signed(relative(a,b),'%')],
  ];
  const exerciseRows = (current,previous)=>[...new Set([...current.exercises.keys(),...(referenceCovered?previous.exercises.keys():[])])]
    .map((key)=>({title:(current.exercises.get(key)??previous.exercises.get(key)).title,
      a:current.exercises.get(key)?.sets??0,b:referenceCovered?(previous.exercises.get(key)?.sets??0):null}))
    .sort((a,b)=>Math.max(b.a,b.b??0)-Math.max(a.a,a.b??0)||a.title.localeCompare(b.title));
  const contributionColumns = ['Exercise','Current Period sets','Reference Period sets','Current Period volume (kg)',
    'Reference Period volume (kg)','Current Period workouts','Reference Period workouts'];
  const contributionRows = (current,previous)=>[...new Set([...current.exercises.keys(),...(referenceCovered?previous.exercises.keys():[])])]
    .map((key)=>{
      const a = current.exercises.get(key), b = previous.exercises.get(key);
      return [exerciseLink(a??b),a?.sets??0,referenceCovered?(b?.sets??0):'—',
        a?.volume?formatVolume(a.volume,''):'—',referenceCovered&&b?.volume?formatVolume(b.volume,''):'—',
        a?.sessions.size??0,referenceCovered?(b?.sessions.size??0):'—'];
    }).sort((a,b)=>Math.max(+b[1],+b[2]||0)-Math.max(+a[1],+a[2]||0)||a[0].replace(/<[^>]+>/g,'').localeCompare(b[0].replace(/<[^>]+>/g,'')));
  const maximum = Math.max(.01,...values.flatMap(({a,b})=>[a??0,b??0]));
  const location = n => 3 + 102 * n / maximum;
  const comparison = `<div class="muscle-compare"><p><span class="period-reference">Reference Period</span> → <span class="period-current">Current Period</span> · Δ</p>
<div class="muscle-comparison-scroll"><table><tbody>${values.slice().sort((a,b)=>(b.a??-1)-(a.a??-1)||a.label.localeCompare(b.label))
    .map(({key,label,a,b,current,previous}) => {
      const delta = valid(a) && valid(b) ? metric === 'share' ? a-b : b ? 100*(a/b-1) : null : null;
      const attrs = trigger(`${label} · Reference Period ${metricValue(b,units[metric])} → Current Period ${metricValue(a,units[metric])}`,label,context,[
        ...compareRows(a,b),['Working sets · current / reference',`${current.sets} / ${referenceCovered?previous.sets:'—'}`],
        ['Sessions · current / reference',`${current.sessions.size} / ${referenceCovered?previous.sessions.size:'—'}`],
        ['Sets per session · current / reference',`${display(current.sessions.size?current.sets/current.sessions.size:null)} / ${display(referenceCovered&&previous.sessions.size?previous.sets/previous.sessions.size:null)}`],
      ],preview(['Exercise','Current Period','Reference Period','Δ sets'],exerciseRows(current,previous).map((row)=>
        [escape(row.title),row.a,row.b??'—',row.b==null?'—':row.a-row.b]),4,contributionRows(current,previous),contributionColumns),`<p class="kpi-method">${metricMethod} Exercise sets are period totals.</p>`);
      return `<tr tabindex="0"${emphasis(key===selectedMuscle)} ${attrs}><td>${escape(label)}</td><td><svg viewBox="0 0 112 15" width="112" height="15" aria-hidden="true">
<path d="M3 7H105" stroke="#30455e"/>${valid(a) && valid(b) ? `<path d="M${location(a)} 7H${location(b)}" stroke="#8395ac" stroke-width="2"/>` : ''}
${valid(b) ? `<circle cy="7" r="4" fill="#659bff" cx="${location(b)}"/>` : ''}
${valid(a) ? `<circle cy="7" r="3" fill="#4bd2c5" cx="${location(a)}"/>` : ''}</svg></td>
<td>${metricValue(b)} → ${metricValue(a)}</td><td>${signed(delta,metric === 'share' ? ' pp' : '%')}</td></tr>`;
    }).join('')}</tbody></table></div></div>`;
  const spokes = majorMuscleGroups.map(([label,keys],index)=>({label,index,keys:keys.split(' '),...compare(keys.split(' '))}));
  const scale = Math.max(.01,...spokes.flatMap(({a,b})=>[a??0,b??0]));
  const coordinate = (index, radius, vertical = radius) => [
    195 + Math.sin(index*Math.PI/3)*radius, 107 - Math.cos(index*Math.PI/3)*vertical,
  ];
  const polygon = (key, color, dash = '') => spokes.every((axis)=>valid(axis[key])) ?
    `<polygon points="${spokes.map((axis)=>coordinate(axis.index,70*axis[key]/scale).join(',')).join(' ')}"
 fill="${color}" fill-opacity=".12" stroke="${color}" stroke-width="1.8" ${dash}/>` : '';
  const radar = `<svg class="muscle-radar" viewBox="0 0 390 223" role="group" aria-label="Muscle workload radar in ${escape(metricLabel)}">
<g font-family="Segoe UI,sans-serif" font-size="10.5" fill="#e1eaf7">
${[23,46,70].map((r)=>`<circle cx="195" cy="107" r="${r}" fill="none" stroke="#354860"/>`).join('')}
${spokes.map(({label,index,a,b}) => {
    const [x,y] = coordinate(index,101,81);
    const [edgeX,edgeY] = coordinate(index,70);
    return `<path d="M195 107L${edgeX} ${edgeY}" stroke="#354860"/><text text-anchor="middle" x="${x}" y="${y}">${label}</text>
<text text-anchor="middle" x="${x}" y="${y+12}" fill="#aabad1">${metricValue(a)} / ${metricValue(b)}</text>`;
  }).join('')}${polygon('b','#659bff','stroke-dasharray="3 3"')}${polygon('a','#4bd2c5')}
${spokes.map(({label,index,a,b,keys,current,previous})=>{
    const [x,y] = coordinate(index,101,81);
    const [edgeX,edgeY] = coordinate(index,70);
    const contributions = values.filter(({key})=>keys.includes(key)).sort((a,b)=>(b.a??0)-(a.a??0));
    const attrs = trigger(`${label} · Current Period ${metricValue(a,units[metric])} · Reference Period ${metricValue(b,units[metric])}`,
      label,context,compareRows(a,b),preview(['Primary muscle','Current Period','Reference Period'],contributions.map((row)=>
        [escape(row.label),metricValue(row.a,units[metric]),metricValue(row.b,units[metric])]),5,
        contributionRows(current,previous),contributionColumns),
        `<p class="kpi-method">${metricMethod}${metric==='sessions'?' A workout can contribute to several primary muscles within one group.':''}</p>`);
    return `<g class="radar-target"${emphasis(label===selectedGroup)} role="button" tabindex="0" aria-label="${label}" ${attrs}>
      <path d="M${coordinate(index,14).join(' ')}L${edgeX} ${edgeY}" stroke="transparent" stroke-width="17"/>
      <rect x="${x-34}" y="${y-12}" width="68" height="29" rx="4" fill="transparent"/></g>`;
  }).join('')}
<text x="12" y="221" fill="#4bd2c5">Current Period</text><text x="100" y="221" fill="#659bff">Reference Period</text>
<text x="378" y="221" text-anchor="end" fill="#aabad1">Scale 0–${metric==='volume'?formatVolume(scale,''):scale.toFixed(2)}</text></g></svg>`;
  const body = bodyTemplate.replace(/fill="\{\{([a-z_]+)\}\}"/g, (_, key) => {
    const fill = (()=>{
    if (!currentTotal) return '#172238';
    const share = (values.find((row)=>row.key===key)?.current.sets ?? 0) / currentTotal;
    return share === 0 ? '#293850' : share < .05 ? '#355C85' : share < .1 ? '#3E79A9' : share < .15 ? '#419DB6' : '#55D4C1';
    })();
    const {current,previous} = values.find((row)=>row.key===key)??compare([key]);
    const label = muscleLabel(key);
    const share = currentTotal?100*current.sets/currentTotal:null;
    const attrs = trigger(`${label} · ${current.sets} working sets · ${display(share,'%')}`,label,context,[
      ['Working sets',current.sets],['Share of all working sets',display(share,'%')],
      ['Current Period sets / week',display(current.sets*7/days)],['Reference Period sets / week',display(referenceCovered?previous.sets*7/days:null)],
      ['Change in sets / week',signed(referenceCovered?(current.sets-previous.sets)*7/days:null,'')],
      ['Relative change',signed(referenceCovered?relative(current.sets,previous.sets):null,'%')],
      ['Sessions',current.sessions.size],['Exercises',current.exercises.size],
    ],(()=>{
      const ranked = [...current.exercises.values()].sort((a,b)=>b.sets-a.sets||a.title.localeCompare(b.title));
      return preview(['Exercise','Current Period sets'],ranked.map((row)=>[escape(row.title),row.sets]),3,
        ranked.map((row)=>[exerciseLink(row),row.sets,formatVolume(row.volume||null),row.sessions.size]),
        ['Exercise','Current Period sets','Current Period volume','Workouts']);
    })());
    return `fill="${fill}" class="muscle-region"${emphasis(key===selectedMuscle)} role="button" tabindex="0" aria-label="${escape(label)}" ${attrs}`;
  });
  const firstWeek = Math.max(week(start), week(end)-49);
  const weeks = Array.from({length:1+(week(end)-firstWeek)/7},(_,index)=>firstWeek+index*7);
  const frequency = `<div class="muscle-frequency">${table(['Muscle', ...weeks.map((day)=>formatDate(day))],
    values.filter(({current})=>current.sessions.size>0).sort((a,b)=>b.current.sessions.size-a.current.sessions.size||a.label.localeCompare(b.label))
      .map(({key,label,current})=>[`<span${emphasis(key===selectedMuscle)}>${escape(label)}</span>`,...weeks.map((day)=>{
        const sessions = [...current.sessions.values()].filter(({row})=>week(row.day)===day);
        const n = sessions.length;
        const sets = sessions.reduce((sum,row)=>sum+row.sets,0);
        const period = range(Math.max(day,start),Math.min(day+6,end));
        const summary = `${label} · ${period} · ${n} ${n===1?'session':'sessions'}`;
        const attrs = trigger(summary,label,period,n?[
          ['Sessions',n],['Working sets',sets],['Sets per session',display(sets/n)],
        ]:[['Sessions','No matching training']],preview(['Workout date','Routine','Sets'],sessions.map(({row,sets})=>
          [formatDate(row.day),escape(h.routineLabel(row)),sets]),6,sessions.map(({row,sets})=>[formatDate(row.day),
          h.workoutHref?analyticsLink(h.workoutHref(row),h.workoutTitle(row),escape):escape(h.workoutTitle(row)),escape(h.routineLabel(row)),sets]),
          ['Workout date','Workout','Routine','Working sets']));
        return `<button type="button"${emphasis(key===selectedMuscle)} data-level="${Math.min(n,3)}" aria-label="${escape(summary)}" ${attrs}>${n}</button>`;
      })]))}</div>`;
  const labels = [['Primary muscle','Primary muscle recorded for the exercise.'],['Working sets','Non-warm-up sets in the selected dates.'],
    ['Days trained','Distinct dates with working sets.'],['Volume','Weight × reps for eligible working sets.'],
    ['Current Period kg/wk','Current Period volume in kilograms divided by its calendar days and multiplied by seven.'],['Volume Δ','Current Period minus Reference Period volume, divided by Reference Period volume. Requires a nonzero reference.'],
    ['Share Δ pp','Change in share of all working sets, in percentage points.']];
  const breakdown = table(labels.map(([name,help])=>`${name} <span class="strength-info" tabindex="0" aria-label="${help}" title="${help}">ⓘ</span>`),
    values.filter(({key})=>!selectedMuscle||key===selectedMuscle).sort((a,b)=>b.current.sets-a.current.sets||a.label.localeCompare(b.label)).map(({label,current,previous})=>[
      escape(label),current.sets,current.days,current.volume ? formatVolume(current.volume) : '—',
      current.sets&&!current.volume?'—':formatVolume(current.volume*7/days),signed(referenceCovered&&(!current.sets||current.volume)?relative(current.volume,previous.volume):null,'%'),
      signed(referenceCovered && currentTotal && priorTotal ? 100*(current.sets/currentTotal-previous.sets/priorTotal) : null,' pp'),
    ]));
  return {comparison:values.length ? comparison : '',radar,body,frequency,breakdown,metricLabel,templates:templates.join('')};
}
