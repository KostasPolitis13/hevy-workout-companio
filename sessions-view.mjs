import { formatDate } from './dates.mjs';
import { workoutKpis } from './kpi-info.mjs';
import { analyticalTooltip, analyticsLink, detailAttributes, sessionBlockColumns, sessionBlockRows } from './tooltip-content.mjs';
import { formatSignedVolume, formatVolume } from './volume-format.mjs';

const fmt = new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
const signed = new Intl.NumberFormat('en-GB',{maximumFractionDigits:2,signDisplay:'exceptZero'});
const format = (n,unit='')=>Number.isFinite(n)?fmt.format(n)+unit:'—';
// Volume metrics display whole kilograms; other session metrics keep their recorded precision.
const metricText = (key,n,unit)=>key==='volume'?formatVolume(n):format(n,unit);
const avg = (values) => {
  const known=values.filter(Number.isFinite);
  return known.length?known.reduce((a,b)=>a+b,0)/known.length:null;
};
const types = {normal:'Working set',warmup:'Warm-up',dropset:'Drop set',failure:'Failure set'};
const recorded = (exercise) => (exercise.sets??[]).filter(({type})=>['normal','dropset','failure'].includes(type));
const metricOptions = [
  ['minutes','Duration',' min'],['sets','Working Sets',' sets'],
  ['exercises','Exercise Count',' exercises'],['volume','Eligible Volume',' kg'],
];
export const historyMethods = new Map([
  ['Workout history','All matching sessions are available in the table. Search and sort change the list. Selecting a row updates the session panels while the date and routine filters still define the KPI cards.'],
  ['Selected workout vs routine history','Previous is the closest strictly earlier workout with the same linked routine ID. Prior average includes the previous workout and up to four more. Each metric averages available values only. Earlier imported history can precede the Analysis Period.'],
  ['Session Comparison History','Shows the selected workout and up to ten strictly earlier workouts of the same linked routine, oldest first. Earlier workouts outside the Analysis Period remain visible for context. Select a point to explore that session and select it.'],
  ['Selected session','Exercise benchmarks may come from any routine, including before the Analysis Period. Matches use the same exercise, compatible measurements, and the same number of recorded working sets. Repeated blocks must match by occurrence within the workout. Sets align by working-set order. Averages summarize up to five earlier matches.'],
]);

function measurementFields(item) {
  const type=item.trackingType;
  if (type==='duration') return ['duration_seconds'];
  if (type==='distance_duration') return ['distance_meters','duration_seconds'];
  if (['reps_only','bodyweight_reps','bodyweight_assisted','weight_reps'].includes(type)) {
    return type==='reps_only'?['reps']:['weight_kg','reps'];
  }
  return ['weight_kg','reps','duration_seconds','distance_meters'].filter((key)=>(item.sets??[]).some((set)=>Number.isFinite(set[key])));
}
const units={weight_kg:' kg',reps:' reps',duration_seconds:' s',distance_meters:' m'};
const formatSet=(set,fields,assisted)=>set?fields.filter((key)=>Number.isFinite(set[key])).map((key)=>
  format(set[key],units[key])+(assisted&&key==='weight_kg'?' assistance':'')).join(' · ')||'—':'—';
const setChange=(current,previous,fields)=>{
  if (!previous) return '—';
  const measured=fields.filter((key)=>Number.isFinite(current[key])||Number.isFinite(previous[key]));
  if (!measured.length||measured.some((key)=>!Number.isFinite(current[key])||!Number.isFinite(previous[key]))) return '—';
  const changed=measured.filter((key)=>current[key]!==previous[key]);
  if (!changed.length) return 'Same result';
  if (changed.length!==1) return '—';
  const [key]=changed;
  if (key==='weight_kg'&&fields.includes('reps')&&!Number.isFinite(current.reps)) return '—';
  return signed.format(current[key]-previous[key])+units[key];
};

export function sessionHistory(input,h) {
  const {focus,workouts,params,start,end}=input;
  const {metrics,escape,table,workoutTitle,exerciseTitle,exerciseKey,routineKey,link,url,chart}=h;
  const summary=metrics(focus);
  const known=new Map();
  const stats=(row)=>{
    if (!known.has(row.id)) {
      const base=metrics([row]);
      known.set(row.id,{...base,volume:base.volume>0?base.volume:null,
        exercises:Array.isArray(row.exercises)?new Set(row.exercises.map(exerciseKey)).size:null});
    }
    return known.get(row.id);
  };
  const eligible=focus.map((row)=>stats(row).volume).filter(Number.isFinite);
  const shared=workoutKpis({rows:focus,summary,eligible,metrics,days:input.days});
  const kpis=[
    ['Completed Workouts','Workouts',summary.workouts,''],
    ['Average Workout Duration','Avg workout duration',summary.minutes,' min'],
    ['Working Sets per Workout','Working sets / workout',summary.workouts&&summary.sets!=null?summary.sets/summary.workouts:null,''],
    ['Average Training Volume per Eligible Workout','Avg volume / workout',avg(eligible),' kg'],
  ].map(([label,key,value,unit])=>({label,info:shared[key],value,unit}));
  const requested=focus.find(({id})=>id===params.get('session'));
  const selected=requested??focus[0];
  const query=(params.get('historySearch')??'').trim().toLowerCase();
  const sort=params.get('historySort');
  const listRows=focus.filter((row)=>[workoutTitle(row),formatDate(row.day),input.routineOptions.get(routineKey(row))]
    .some((value)=>value?.toLowerCase().includes(query)));
  if (sort==='oldest') listRows.reverse();
  if (sort==='workout') listRows.sort((a,b)=>workoutTitle(a).localeCompare(workoutTitle(b)));
  if (sort==='sets'||sort==='volume') listRows.sort((a,b)=>(stats(b)[sort]??-1)-(stats(a)[sort]??-1));
  const help=(prefix,headings)=>headings.map(([label,method],i)=>`${escape(label)} <button type="button" class="strength-info muscle-progression-info" data-chart-tooltip aria-label="${escape('About '+label)}" aria-describedby="${prefix}-${i}">ⓘ</button><span hidden id="${prefix}-${i}">${escape(method)}</span>`);
  const list=table(help('history-list',[
    ['Workout Date','Calendar date in the report time zone. Sessions on the same date remain separate.'],
    ['Workout','Select the recorded workout to update the session panels.'],['Duration','Full elapsed workout duration.'],
    ['Exercises','Distinct exercises recorded in the workout.'],['Sets','Non-warm-up sets. Missing set lists make the count unavailable.'],
    ['Volume','Eligible weighted load × reps. Requires recorded set data and positive eligible volume.'],
  ]),listRows.map((row)=>{
    const data=stats(row);
    return [formatDate(row.day),`<a data-report-selection ${selected?.id===row.id?'aria-current="true"':''}
href="${link('history',{session:row.id})}">${escape(workoutTitle(row))}</a>`,format(data.minutes,' min'),
      format(data.exercises),format(data.sets),formatVolume(data.volume)];
  }));
  const unavailable=params.get('session')&&!requested?workouts.find(({id})=>id===params.get('session')):null;
  const selectionNote=selected
    ? `${requested?'Selected workout':unavailable?'Requested workout is outside the current dates or routine · latest workout selected':'Latest workout selected automatically'} · ${workoutTitle(selected)} · ${formatDate(selected.day)}`
    : 'No workouts match the selected dates and routine';
  const metric=metricOptions.find(([key])=>key===params.get('sessionMetric'))??metricOptions[1];
  if (!selected) return {kpis,list,selectionNote,metric,metricOptions,comparison:'',details:'',trend:''};
  const description=(row)=>input.routineOptions.get(routineKey(row))??'Unlinked workout';
  const earlier=workouts.filter((row)=>Date.parse(row.start_time)<Date.parse(selected.start_time));
  const historical=routineKey(selected)?earlier.filter((row)=>routineKey(row)===routineKey(selected)).slice(0,10):[];
  const peers=historical.slice(0,5);
  const current=stats(selected);
  const prior=peers[0];
  const sources=[];
  const difference=(a,b,unit,key)=>!Number.isFinite(a)||!Number.isFinite(b)?'—':key==='volume'?formatSignedVolume(a-b):signed.format(a-b)+unit;
  const comparison=peers.length?`<p class="history-previous">${escape(description(selected))} · ${formatDate(selected.day)} · Previous ${formatDate(prior.day)} · ${peers.length} benchmark ${peers.length===1?'workout':'workouts'}</p>`+
    table(['Metric','Selected','Previous (Δ)','Prior avg (Δ)'],metricOptions.map(([key,label,unit],i)=>{
      const value=current[key], previous=stats(prior)[key];
      const available=peers.filter((row)=>Number.isFinite(stats(row)[key]));
      const mean=avg(available.map((row)=>stats(row)[key]));
      const id='history-comparison-'+i;
      const show=(n)=>metricText(key,n,unit);
      const compact=`${label} · ${show(value)} · Previous ${show(previous)} · Prior avg ${show(mean)}`;
      sources.push(`<div hidden id="${id}" data-analytical-tooltip>${analyticalTooltip(label,description(selected)+' · '+formatDate(selected.day),[
        ['Selected',show(value)],['Previous · '+formatDate(prior.day),show(previous)],
        ['Prior average',show(mean)],['Workouts contributing',available.length],
        ['Change vs previous',difference(value,previous,unit,key)],['Change vs prior average',difference(value,mean,unit,key)],
      ],table(['Workout Date','Value'],peers.map((row)=>[formatDate(row.day),show(stats(row)[key])]))+'<p>Select this metric to view and open every benchmark workout.</p>',escape)}</div>`);
      const explorer={title:label+' · Routine benchmarks',context:compact+' · '+description(selected)+' · '+formatDate(selected.day),
        columns:['Workout date','Workout','Value','Average eligibility'],rows:peers.map((row)=>[
          formatDate(row.day)+(h.outsidePeriod(row)?' · outside Analysis Period':''),analyticsLink(h.workoutHref(row),workoutTitle(row),escape,true),
          show(stats(row)[key]),available.includes(row)?'Included':'Unavailable',
        ])};
      return [`<button type="button" class="history-metric" ${detailAttributes(explorer,escape)} data-chart-tooltip data-compact-tooltip="${escape(compact)}" aria-describedby="${id}">${label}</button>`,
        show(value),`${show(previous)}<small>${difference(value,previous,unit,key)}</small>`,
        `${show(mean)}<small>${difference(value,mean,unit,key)}</small>`];
    }))+sources.join(''):`<p class="pbi-empty">${escape(description(selected))} · ${formatDate(selected.day)} · No earlier linked routine workout.</p>`;
  const eligibleIds=new Set(focus.map(({id})=>id));
  const [metricKey,metricLabel,metricUnit]=metric;
  const points=[...historical].reverse().concat(selected).map((row,index,all)=>{
    const data=stats(row);
    const inScope=eligibleIds.has(row.id);
    const isSelected=row.id===selected.id;
    // Only strictly earlier workouts appear, so each explorer compares a past session with the selected one.
    const explorer={title:workoutTitle(row)+' · '+formatDate(row.day),
      context:(isSelected?'Selected workout':'Same-routine workout '+(all.length-1-index)+(all.length-1-index===1?' session':' sessions')+' before the selected workout')+
        ' · '+description(row)+(h.outsidePeriod(row)?' · outside the current Analysis Period':''),
      summary:metricOptions.map(([key,label,unit])=>[label,metricText(key,data[key],unit)+
        (isSelected?'':' · selected vs this '+difference(current[key],data[key],unit,key))]),
      actions:isSelected?[]:[{label:'Select this workout',href:h.workoutUrl(row),selection:true,
        note:h.outsidePeriod(row)?'The Analysis Period expands to include '+formatDate(row.day)+'.':''}],
      columns:sessionBlockColumns,rows:sessionBlockRows(row,h.sessionHelpers)};
    return {label:formatDate(row.day)+' · '+workoutTitle(row),focus:data[metricKey],latest:isSelected,explorer,
      tooltip:analyticalTooltip(workoutTitle(row),formatDate(row.day)+' · '+description(row),[
        [metricLabel,metricText(metricKey,data[metricKey],metricUnit)],
        ...metricOptions.filter(([key])=>key!==metricKey).map(([key,label,unit])=>[label,metricText(key,data[key],unit)]),
      ],(isSelected?'<p>Selected session</p>':!inScope?'<p>Historical context outside the current workout filters.</p>':'')+
        '<p>Select this point to explore the session.</p>',escape)};
  });
  const trend=chart(points,'Session Comparison History · '+metricLabel,'line',metricUnit,'session-comparison',{volume:metricKey==='volume'});
  const blocks=(selected.exercises??[]).map((item,blockIndex)=>{
    const key=exerciseKey(item);
    const fields=measurementFields(item);
    const sets=recorded(item);
    const occurrences=selected.exercises.filter((candidate)=>exerciseKey(candidate)===key);
    const ordinal=occurrences.indexOf(item);
    const matches=sets.length && fields.length && (item.sets??[]).every(({type})=>Object.hasOwn(types,type))
      ? earlier.flatMap((row)=>{
        const items=row.exercises?.filter((candidate)=>exerciseKey(candidate)===key)??[];
        if(items.length!==occurrences.length) return [];
        const candidate=items[ordinal];
        if (!Array.isArray(candidate.sets)||candidate.trackingType!==item.trackingType||
          !candidate.sets.every(({type})=>Object.hasOwn(types,type))||measurementFields(candidate).join(',')!==fields.join(',')) return [];
        const work=recorded(candidate);
        return work.length===sets.length?[{row,sets:work}]:[];
      }).slice(0,5):[];
    let position=0;
    const matched=matches[0];
    const assisted=item.trackingType==='bodyweight_assisted';
    return `<div class="history-block"><h4>${analyticsLink(h.exerciseHref(key,item),exerciseTitle(item),escape)}</h4>
<p>Position ${blockIndex+1} · ${Array.isArray(item.sets)?sets.length:'—'} comparable working sets · ${matched?`Last match ${escape(description(matched.row))} · ${analyticsLink(h.workoutHref(matched.row),formatDate(matched.row.day),escape,true)} · ${matches.length} prior ${matches.length===1?'match':'matches'}`:'No comparable earlier exercise'}</p>
${table(['Set','This session','Last match','Prior avg','Δ vs last'],(item.sets??[]).map((set,index)=>{
      const eligible=['normal','dropset','failure'].includes(set.type);
      const ordinal=eligible?position++:null;
      const previous=ordinal==null?[]:matches.map((match)=>match.sets[ordinal]);
      const mean=previous.length?Object.fromEntries(fields.map((key)=>[key,avg(previous.map((s)=>s[key]))])):null;
      return [`Set ${index+1} · ${types[set.type]??'Unclassified'}`,formatSet(set,fields,assisted),
        formatSet(previous[0],fields,assisted),formatSet(mean,fields,assisted),setChange(set,previous[0],fields)];
    }))}</div>`;
  }).join('');
  const details=`<div class="history-detail"><h4>${escape(workoutTitle(selected))} · ${formatDate(selected.day)}</h4>
<p>${escape(description(selected))} · ${format(current.minutes,' min')} · ${format(current.exercises)} exercises · ${format(current.sets)} working sets · ${formatVolume(current.volume)} eligible volume</p>
${blocks||'<p class="pbi-empty">Exercise records are unavailable for this workout.</p>'}</div>`;
  return {kpis,list,selectionNote,comparison,details,trend,metric,metricOptions};
}
