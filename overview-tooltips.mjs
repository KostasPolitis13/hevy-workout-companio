import { kpiPeriod } from './kpi-info.mjs';
import { formatDate, nextPeriod } from './dates.mjs';
import { formatVolume } from './volume-format.mjs';
import { analyticalTooltip, workoutDetail } from './tooltip-content.mjs';

// Routine breakdowns use every workout in the hovered period (Analysis Period only) so shares keep their context;
// rows matching the Routine and Primary muscle filters are highlighted instead of being the only rows shown.
export function routineContext(rows,{matches,active,label,metrics,groups,routineKey,routineLabel,escape,format,number,volumeText},mode) {
  if (!rows.length) return '';
  const total = rows.length;
  const byWorkout = new Map(rows.map((row)=>[row,metrics([row])]));
  const entries = [...groups(rows,routineKey)].map(([key,items])=>{
    const totals = metrics(items);
    return {name:routineLabel(key),...totals,match:active&&items.some(matches),
      volume:items.some((item)=>byWorkout.get(item).volume>0)?totals.volume:null};
  }).sort(mode==='volume'
    ? (a,b)=>(b.volume??-1)-(a.volume??-1)||a.name.localeCompare(b.name)
    : (a,b)=>b.workouts-a.workouts||a.name.localeCompare(b.name));
  // The preview keeps the four largest routines and always adds every highlighted routine.
  const shown = entries.filter((entry,index)=>index<4||entry.match);
  // Long names may break after a slash instead of mid-word.
  const name = (row)=>escape(row.name).replaceAll('/','/<wbr>');
  const headings = mode==='volume' ? ['Routine','Volume'] : ['Routine','Workouts','Share','Avg duration'];
  const cells = mode==='volume' ? (row)=>[name(row),volumeText(row.volume)]
    : (row)=>[name(row),row.workouts,format(row.workouts/total*100)+'%',number(row.minutes,' min')];
  const matched = entries.filter(({match})=>match).length;
  const legend = !active ? '' : matched
    ? `<p class="routine-context-legend"><i aria-hidden="true"></i>Highlighted: ${matched===1?'routine':'routines'} with workouts matching ${escape(label)}.</p>`
    : `<p class="routine-context-legend">No routine in this period matches ${escape(label)}.</p>`;
  const table = `<div class="table-wrap"><table class="routine-context ${mode}"><thead><tr>${headings.map((head)=>`<th scope="col">${head}</th>`).join('')}</tr></thead>
<tbody>${shown.map((row)=>`<tr${row.match?' data-match="true"':''}>${cells(row).map((cell)=>`<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const note = shown.length<entries.length
    ? `<p>Showing ${shown.length} of ${entries.length} · ${mode==='volume'?'largest volume':'most workouts'} first${active&&matched?' · highlighted rows always shown':''}.</p>` : '';
  const basis = (mode==='volume' ? 'Volume of all exercises' : `Shares of all ${format(total)} workouts`)+(active?' · Routine and Primary muscle filters not applied':'');
  return `<p class="routine-context-title">Routine breakdown — all workouts in period</p><p class="kpi-method">${basis}.</p>${legend}${table}${note}`;
}

export function overviewIntervals({start,end,grain,workouts,observed,context},h) {
  const {periodStart,dateKey,metrics,escape,format,ratio} = h;
  const number = (n,unit='') => n==null?'Unavailable':format(n)+unit;
  const volumeText = (n) => formatVolume(n,' kg','Unavailable');
  const points = {volume:[],workouts:[]};
  for (let day=periodStart(start,grain);day<=end;day=nextPeriod(day,grain)) {
    const last = nextPeriod(day,grain)-1;
    const from = Math.max(start,day), through = Math.min(end,last);
    const firstCovered = Math.max(from,workouts.at(-1)?.day??Infinity);
    const lastCovered = Math.min(through,workouts[0]?.day??-Infinity);
    const covered = firstCovered<=lastCovered;
    const rows = observed.get(day)??[];
    const stats = metrics(rows);
    const byWorkout = new Map(rows.map((row)=>[row,metrics([row])]));
    const eligible = [...byWorkout.values()].filter(({volume})=>volume>0).length;
    const volume = !covered || (rows.length && !eligible) ? null : stats.volume;
    const partial = [
      from!==day||through!==last?'Partial period · clipped by Analysis Period':'',
      covered&&(firstCovered!==from||lastCovered!==through)?'Partial history · clipped to imported workout dates':'',
      !covered?'Outside imported workout history':'',
    ].filter(Boolean);
    const scope = kpiPeriod(from,through);
    const coverage = covered?`${kpiPeriod(firstCovered,lastCovered)} · ${lastCovered-firstCovered+1} calendar days`:'Unavailable';
    const notes = partial.map((note)=>`<p class="kpi-method">${escape(note)}</p>`).join('');
    const all = context.observed.get(day)??[];
    const select = rows.length ? `<p>Select this point to view ${context.active?'matching':'contributing'} workouts.</p>` : '';
    const breakdown = (mode)=>routineContext(all,{...h,...context,number,volumeText},mode)+select;
    const base = {label:dateKey(day),grain};
    const filters = context.active ? [['Filters applied',context.label]] : [];
    points.volume.push({...base,explorer:workoutDetail('Training volume',scope,rows,{...h,formatDate}),focus:volume,tooltip:analyticalTooltip('Training volume',scope,[
      ...filters,['Included dates',coverage],['Eligible volume',volumeText(volume)],['Workouts',covered?stats.workouts:'Unavailable'],
      ['Workouts with eligible volume',covered?eligible:'Unavailable'],['Average per eligible workout',volumeText(ratio(volume,eligible))],
      ['Working sets',number(covered?stats.sets:null)],['Total workout duration',number(stats.minutes==null?null:stats.minutes*stats.workouts,' min')],
    ],notes+breakdown('volume'),escape)});
    points.workouts.push({...base,explorer:workoutDetail('Workouts',scope,rows,{...h,formatDate}),focus:covered?stats.workouts:null,tooltip:analyticalTooltip('Workouts',scope,[
      ...filters,['Included dates',coverage],['Workouts',covered?stats.workouts:'Unavailable'],['Active days',covered?stats.days:'Unavailable'],
      ['Average workout duration',number(stats.minutes,' min')],['Average working sets',number(ratio(stats.sets,stats.workouts))],
    ],notes+breakdown('workouts'),escape)});
  }
  return points;
}
