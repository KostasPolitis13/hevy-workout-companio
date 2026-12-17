import { DAY_MS as dayMs, formatDate, localDay } from './dates.mjs';
import { kpiTitle, kpiDetails, kpiPeriod } from './kpi-info.mjs';
import { analyticalTooltip, detailAttributes, previewCount, workoutDetail } from './tooltip-content.mjs';
import { formatVolume } from './volume-format.mjs';

const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const weekdays = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const date = (year,month=0) => Date.UTC(year,month,1)/dayMs;
const colors = ['#29354c','#374670','#595da0','#7e72ca','#ad8cf2'];
const decimal = new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
const number = (n,unit='')=>n==null?'Unavailable':decimal.format(n)+unit;
export const activityCoverageNote = 'The denominator uses dates between the earliest and latest imported workouts, clipped to the selected years. Future dates count only when a workout is already recorded. A routine starts no earlier than its first recorded match. Imports may have gaps, and the first match does not establish a creation date.';

export function activityView(input,h) {
  const {workouts,routineWorkouts,routine,routineOptions,params,end} = input;
  const {dateKey,week,groups,metrics,escape,table,link,workoutTitle} = h;
  const yearOf = (day)=>Number(dateKey(day).slice(0,4));
  const monthOf = (day)=>Number(dateKey(day).slice(5,7))-1;
  const latest = yearOf(workouts[0]?.day ?? end);
  const earliest = yearOf(workouts.at(-1)?.day ?? end);
  const choices = workouts.length?Array.from({length:latest-earliest+1},(_,i)=>latest-i):[];
  const choice = choices.includes(Number(params.get('year')))?params.get('year'):'';
  const year = choice?Number(choice):latest;
  const years = [year,year-1,year-2];
  const low = Math.max(date(year-2),workouts.at(-1)?.day??Infinity,routine?(routineWorkouts.at(-1)?.day??Infinity):-Infinity);
  const high = Math.min(date(year+1)-1,workouts[0]?.day??-Infinity);
  const today = localDay(new Date().toISOString());
  const rows = routineWorkouts.filter(({day})=>day>=low&&day<=high);
  const byYear = groups(rows,({day})=>yearOf(day));
  const recordedDays = new Set(rows.map(({day})=>day));
  const observedDays = Array.from({length:Math.max(0,high-low+1)},(_,i)=>low+i)
    .filter((day)=>day<=today||recordedDays.has(day));
  const days = observedDays.length;
  const observed = groups(observedDays,yearOf);
  const stats = metrics(rows);
  const rate = days?stats.days/days:null;
  const routineLabel = (row)=>routineOptions.get(row.routine_id)??'Unlinked workouts';
  const summarySources = [];
  const description = (compact,detail,sources)=>{
    if (!detail) return `data-chart-tooltip aria-label="${escape(compact)}" data-compact-tooltip="${escape(compact)}"`;
    const id = 'activity-tooltip-'+sources.prefix+'-'+sources.length;
    sources.push(`<div hidden id="${id}" data-analytical-tooltip>${detail}</div>`);
    return `data-chart-tooltip aria-label="${escape(compact)}" data-compact-tooltip="${escape(compact)}" aria-describedby="${id}"`;
  };
  summarySources.prefix = 'summary';
  const summarize = (title,labels,bucket)=>{
    const series = years.map((y)=>{
      const eligible = groups(observed.get(y)??[],bucket);
      const workouts = groups(byYear.get(y)??[],({day})=>bucket(day));
      return labels.map((_,i)=>({days:eligible.get(i)?.length??0,rows:workouts.get(i)??[]}));
    });
    const peak = Math.max(1,...series.flat().map(({rows})=>rows.length));
    const max = Math.max(0,...series.flat().map(({rows})=>rows.length));
    const info = 'Each cell counts workouts matching the Ending Year window and Routine filter, grouped by '+title.toLowerCase()+'. Its scale is shared across the three years in this panel. Gray means an observed bucket with no matching workouts. Hatched cells have no observed dates.';
    return `<div class="activity-summary-panel"><h4>${title} <button type="button" class="strength-info muscle-progression-info" data-chart-tooltip aria-label="About ${title.toLowerCase()} heatmap" aria-describedby="activity-method-${title}">ⓘ</button><span hidden id="activity-method-${title}">${escape(info)}</span></h4>
<div class="activity-buckets" style="--buckets:${labels.length}"><span></span>${labels.map((label)=>`<small>${label}</small>`).join('')}
${series.map((cells,index)=>`<span>${years[index]}</span>${cells.map(({rows,days},i)=>{
      const stats = metrics(rows);
      const count = stats.workouts;
      const compact = `${labels[i]} ${years[index]} · ${days?count+(count===1?' workout':' workouts'):'No observed dates'}`;
      const routines = [...groups(rows,routineLabel)].sort((a,b)=>b[1].length-a[1].length);
      const detail = days?analyticalTooltip(labels[i]+' '+years[index],title+' activity',[
        ['Workouts',count],['Active days',stats.days],['Eligible days',days],
        ['Training Day Rate',number(100*stats.days/days,'%')],['Average workout duration',number(stats.minutes,' min')],
      ],(routines.length>1?table(['Routine','Workouts'],routines.slice(0,4).map(([label,rows])=>[escape(label),rows.length]))+
        previewCount(4,routines.length,'most workouts first'):'')+(count?'<p>Select this cell to view all workouts.</p>':''),escape):'';
      const workoutHref = (row)=>link('history',{start:dateKey(row.day),end:dateKey(row.day),session:row.id,
        routine:row.routine_id||'__unlinked',muscle:'',activityReturn:new URLSearchParams({year:choice,routine}).toString()});
      const explorer = workoutDetail(labels[i]+' '+years[index],title+' activity · '+(routineOptions.get(routine)??'All routines'),
        rows,{...h,formatDate,workoutHref});
      const level = count===0?0:Math.min(4,Math.ceil(4*count/peak));
      return `<button type="button" ${detailAttributes(explorer,escape)} ${days?`style="--activity-color:${colors[level]}"`:'data-activity-state="unavailable"'} ${description(compact,detail,summarySources)}>${days?count:'–'}</button>`;
    }).join('')}`).join('')}</div>
<p class="activity-scale"><span>0</span><i style="--activity-color:${colors[0]}"></i><i style="--activity-color:${colors[1]}"></i><i style="--activity-color:${colors[2]}"></i><i style="--activity-color:${colors[3]}"></i><i style="--activity-color:${colors[4]}"></i><span>${max} workouts · – unavailable</span></p></div>`;
  };
  const summary = '<div class="activity-summary">'+summarize('Weekday',weekdays,(day)=>day-week(day))+
    summarize('Month',months,monthOf)+summarize('Quarter',['Q1','Q2','Q3','Q4'],(day)=>Math.floor(monthOf(day)/3))+'</div>'+summarySources.join('');
  const annual = years.map((y)=>{
    const start = date(y);
    const first = week(start);
    const last = date(y+1)-1;
    const source = [];
    source.prefix = y;
    const total = metrics(byYear.get(y)??[]);
    const available = observed.get(y)??[];
    const context = available.length?kpiPeriod(available[0],available.at(-1)):'No observed dates in '+y;
    const coverage = ['Days in observed span',available.length];
    const workoutsTitle = kpiTitle('Workouts',`kpi-year-${y}-workouts`,kpiDetails('Matching workouts in this calendar year.',[
      ['Workouts',available.length?total.workouts:'Unavailable'],['Active days',available.length?total.days:'Unavailable'],coverage,
    ],'Each workout counts separately. '+activityCoverageNote),context,escape);
    const daysTitle = kpiTitle('Active days',`kpi-year-${y}-days`,kpiDetails('Distinct days with a matching workout.',[
      ['Active days',available.length?total.days:'Unavailable'],coverage,
    ],'A calendar day contributes once regardless of how many workouts it contains. '+activityCoverageNote),context,escape);
    const counts = groups(byYear.get(y)??[],({day})=>day);
    const cols = 1+(week(last)-first)/7;
    const yearReturn = new URLSearchParams({year:choice,routine}).toString();
    const dayCells = Array.from({length:cols*7},(_,i)=>{
      const day=first+i;
      if(day<start||day>last)return '<i aria-hidden="true"></i>';
      const sessions = counts.get(day)??[];
      const n = sessions.length;
      const label = formatDate(day);
      if (!n) {
        const state = day>today?'future':day<low||day>high?'unavailable':'zero';
        const message = {future:'Future date',unavailable:'Outside observed workout history',zero:'No matching workouts'}[state];
        return `<button type="button" tabindex="-1" data-activity-state="${state}" ${description(label+' · '+message,'',source)}></button>`;
      }
      const total = metrics(sessions);
      const detail = analyticalTooltip(label,'Recorded activity',[
        ['Workouts',n],['Total duration',number(total.minutes==null?null:total.minutes*n,' min')],
        ['Working sets',number(total.sets)],['Eligible volume',formatVolume(total.volume||null,' kg','Unavailable')],
      ],table(['Workout','Routine','Duration','Sets','Volume'],sessions.slice(0,5).map((row)=>{
        const stats = metrics([row]);
        return [escape(workoutTitle(row)),escape(routineLabel(row)),number(stats.minutes,' min'),number(stats.sets),formatVolume(stats.volume||null,' kg','Unavailable')];
      }))+previewCount(5,n,'most recent sessions first')+'<p>Open Workout History for all workouts on this date.</p>',escape);
      const target = {start:dateKey(day),end:dateKey(day),routine,
        ...(n===1?{session:sessions[0].id,routine:sessions[0].routine_id||'__unlinked'}:{})};
      const attrs = description(label+' · '+n+(n===1?' workout':' workouts')+' · Open Workout History',detail,source);
      return `<a href="${link('history',{...target,muscle:'',activityReturn:yearReturn})}" data-activity-state="${n===1?'one':'multiple'}" ${attrs}></a>`;
    }).join('');
    return `<div class="activity-year"><div><h4>${y}</h4><small>${available.length?available.length+' days':'No data'}</small></div><div class="activity-year-plot">
<div class="activity-month-labels">${months.map((name,i)=>`<span style="left:${100*(week(date(y,i))-first)/7/cols}%">${name}</span>`).join('')}</div>
<div class="activity-week-labels" aria-hidden="true"><span>M</span><span>W</span><span>F</span><span>S</span></div>
<div class="activity-days" style="--weeks:${cols}">${dayCells}</div></div><div class="activity-year-stats"><span>${workoutsTitle}</span><strong>${available.length?total.workouts:'—'}</strong><span>${daysTitle}</span><strong>${available.length?total.days:'—'}</strong></div>${source.join('')}</div>`;
  });
  return {choices,choice,year,summary,annual,stats,low,high,days,rate,hours:stats.minutes==null?null:stats.minutes*stats.workouts/60};
}
