import { kpiPeriod } from './kpi-info.mjs';
import { formatDate, nextPeriod } from './dates.mjs';
import { formatVolume } from './volume-format.mjs';
import { analyticalTooltip, previewCount, workoutDetail } from './tooltip-content.mjs';

export function overviewIntervals({start,end,grain,workouts,observed},h) {
  const {periodStart,dateKey,metrics,groups,routineKey,routineLabel,escape,table,format,ratio} = h;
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
    const routineRows = [...groups(rows,routineKey)].map(([key,items])=>{
      const totals = metrics(items);
      return {name:routineLabel(key),...totals,volume:items.some((item)=>byWorkout.get(item).volume>0)?totals.volume:null};
    });
    const breakdown = (ordered,headings,cells)=>ordered.length
      ? '<p>Routine breakdown</p>'+table(headings,ordered.slice(0,4).map(cells))+
        previewCount(4,ordered.length,'largest contributions first')+'<p>Select this point to view contributing workouts.</p>':'';
    const base = {label:dateKey(day),grain};
    points.volume.push({...base,explorer:workoutDetail('Training volume',scope,rows,{...h,formatDate}),focus:volume,tooltip:analyticalTooltip('Training volume',scope,[
      ['Included dates',coverage],['Eligible volume',volumeText(volume)],['Workouts',covered?stats.workouts:'Unavailable'],
      ['Workouts with eligible volume',covered?eligible:'Unavailable'],['Average per eligible workout',volumeText(ratio(volume,eligible))],
      ['Working sets',number(covered?stats.sets:null)],['Total workout duration',number(stats.minutes==null?null:stats.minutes*stats.workouts,' min')],
    ],notes+breakdown([...routineRows].sort((a,b)=>(b.volume??-1)-(a.volume??-1)||a.name.localeCompare(b.name)),
      ['Routine','Volume'],(row)=>[escape(row.name),volumeText(row.volume)]),escape)});
    points.workouts.push({...base,explorer:workoutDetail('Workouts',scope,rows,{...h,formatDate}),focus:covered?stats.workouts:null,tooltip:analyticalTooltip('Workouts',scope,[
      ['Included dates',coverage],['Workouts',covered?stats.workouts:'Unavailable'],['Active days',covered?stats.days:'Unavailable'],
      ['Average workout duration',number(stats.minutes,' min')],['Average working sets',number(ratio(stats.sets,stats.workouts))],
    ],notes+breakdown([...routineRows].sort((a,b)=>b.workouts-a.workouts||a.name.localeCompare(b.name)),
      ['Routine','Workouts','Share','Avg duration'],(row)=>[escape(row.name),row.workouts,format(row.workouts/stats.workouts*100)+'%',number(row.minutes,' min')]),escape)});
  }
  return points;
}
