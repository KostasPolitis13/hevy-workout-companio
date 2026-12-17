import { estimateOneRepMax } from './strength.mjs';
import { formatDate } from './dates.mjs';
import { analyticalTooltip, analyticsLink, detailAttributes, previewCount } from './tooltip-content.mjs';
import { formatVolume } from './volume-format.mjs';

const positive = (n)=>Number.isFinite(n)&&n>0;
const recordedNumber = new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
const e1rm = ({set,item})=>estimateOneRepMax(set,item.trackingType);
const eligibleLoad = ({item,set})=>(item.trackingType==null||item.trackingType==='weight_reps')
  && ['normal','dropset','failure'].includes(set.type) && positive(set.weight_kg) && positive(set.reps);
const estimateMethod = 'Estimated 1RM uses load × (1 + reps ÷ 30), or the actual load for one rep. Only weighted normal, drop, or failure sets with 1–10 whole reps qualify. Warm-ups, timed or distance sets, and higher rep counts show a dash.';
const setTypes = new Map([['normal','Working set'],['warmup','Warm-up'],['dropset','Drop set'],['failure','Failure set'],['unknown','Unclassified']]);
export const exerciseMethods = new Map([
  ['lineChart','Each point represents one matching workout with a recorded value for the selected metric. Session number spaces those workouts equally. Workout date uses elapsed calendar days. Same-day sessions remain separate. Teal marks the latest result. A gold ring marks the best result within the selected dates, regardless of earlier lifetime results.'],
  ['Load × reps','Each cell counts weighted normal, drop, or failure sets with the exact recorded load and repetition count. Brighter cells represent more sets. Scroll to see all observed combinations.'],
  ['Set history','Sessions are newest first. Sets follow their original exercise and set order. A dash indicates missing or ineligible data. '+estimateMethod],
]);
const maximum = (entries,get)=>{
  let best = null;
  for (const entry of entries) {
    const value = get(entry);
    if (positive(value) && (!best||value>best.value)) best = {value,entry};
  }
  return best;
};

export function exercisePerformance({sets,allSets,type,params,title},h) {
  const {groups,format,escape,table,liftVolume}=h;
  const working = (entries)=>entries.filter(({set})=>set.type!=='warmup');
  const summarize = (entries)=>{
    const work = working(entries);
    const byBlock = groups(entries,({item})=>item);
    const volume = [...byBlock.keys()].reduce((sum,item)=>sum+liftVolume(item),0);
    return {row:entries[0].row,entries,work,volume:positive(volume)?volume:null,
      load:maximum(work,(entry)=>eligibleLoad(entry)?entry.set.weight_kg:null),
      estimate:maximum(work,e1rm),reps:maximum(work,({set})=>set.reps),
      duration:maximum(work,({set})=>set.duration_seconds),distance:maximum(work,({set})=>set.distance_meters)};
  };
  const summarizeSessions = (entries)=>[...groups(entries,({row})=>row.id).values()].map(summarize);
  const history = summarizeSessions(allSets);
  const sessions = summarizeSessions(sets);
  const weighted = type==='weight_reps'||type==null;
  const assisted = type==='bodyweight_assisted';
  const timed = type==='duration'||type==='distance_duration';
  const distance = type==='distance_duration';
  const metrics = [
    ...(weighted?[
      ['load','Maximum Load','kg',(s)=>s.load,'Heaviest eligible recorded set. Reps are from that same set.'],
      ['estimate','Estimated 1RM','kg',(s)=>s.estimate,estimateMethod],
      ['volume','Training Volume','kg',(s)=>({value:s.volume}),'Sum of eligible recorded load × reps for the exercise in one workout.'],
    ]:[]),
    ...(timed?[]:[['reps','Maximum Repetitions','reps',(s)=>s.reps,'Highest recorded repetitions in a non-warm-up set.']]),
    ...(distance?[['distance','Maximum Distance','m',(s)=>s.distance,'Longest distance recorded in a non-warm-up set.']]:[]),
    ...(timed?[['duration','Maximum Duration','s',(s)=>s.duration,'Longest duration recorded in a non-warm-up set.']]:[]),
    ['sets','Working Sets','sets',(s)=>({value:s.work.length}),'Count of non-warm-up sets logged for the exercise in each workout.'],
  ].filter(([key,,,read])=>key==='sets'||history.some((s)=>positive(read(s)?.value)));
  const metric = metrics.find(([key])=>key===params.get('performanceMetric'))??metrics[0];
  const [key,label,unit,read,method]=metric;
  const dated = params.get('exerciseAxis')==='date';
  const observations = (rows)=>rows.flatMap((session)=>{
    const value = read(session);
    return positive(value?.value)?[{session,...value}]:[];
  });
  const observed = observations(sessions);
  const latest = observed[0];
  const best = observations(history).reduce((a,b)=>!a||b.value>a.value?b:a,null);
  const periodBest = observed.reduce((a,b)=>!a||b.value>a.value?b:a,null);
  const workingSessions = sessions.filter(({work})=>work.length).length;
  const setsCount = working(sets).length;
  const number = (n,suffix='')=>n==null?'—':format(n)+suffix;
  const metricText = (n)=>key==='volume'?formatVolume(n):number(n,' '+unit);
  const workoutName = (row)=>row.title||'Untitled workout';
  const workoutCell = (row,text=workoutName(row))=>h.sessionHref?analyticsLink(h.sessionHref(row),text,escape):escape(text);
  const column = (label,read,method)=>({label,read,method});
  const columns = [
    column('Set',({index})=>index+1,'Set numbers restart for each exercise block. Rows follow recorded order.'),
    column('Set type',({set})=>setTypes.get(set.type)??'Unclassified','Logged set type. Warm-ups appear in history and do not count as working sets.'),
    ...(weighted||assisted||allSets.some(({set})=>positive(set.weight_kg)) ? [
      column(assisted?'Assistance (kg)':weighted?'Load (kg)':'Additional load (kg)',({set})=>number(set.weight_kg),'Recorded weight for this set. For assisted exercises it represents assistance.'),
    ]:[]),
    ...(!timed?[column('Reps',({set})=>number(set.reps),'Repetitions recorded in this set.')]:[]),
    ...(distance?[column('Distance (m)',({set})=>number(set.distance_meters),'Distance recorded in metres.')]:[]),
    ...(timed?[column('Duration (s)',({set})=>number(set.duration_seconds),'Duration recorded in seconds.')]:[]),
    ...(weighted?[
      column('Volume (kg)',(entry)=>formatVolume(liftVolume({...entry.item,sets:[entry.set]})||null,''),'Eligible set load multiplied by repetitions.'),
      column('Est. 1RM (kg)',(entry)=>number(e1rm(entry)),estimateMethod),
    ]:[]),
  ];
  const cells = (entry)=>columns.map(({read})=>escape(read(entry)));
  const sessionContext = (row)=>formatDate(row.day)+' · '+h.routineLabel(row);
  const sessionsOnDay = groups(sessions,({row})=>row.day);
  const points = observed.slice().reverse().map((observation,index)=>{
    const {session,value} = observation;
    // Every session logged on the plotted date is listed, so same-day sessions stay reachable.
    const sameDay = sessionsOnDay.get(session.row.day)??[session];
    const explorer = {title:title+' · '+formatDate(session.row.day),
      context:label+' · '+sessionContext(session.row)+(sameDay.length>1?' · '+sameDay.length+' sessions on this date':''),
      summary:[[label,metricText(value)],['Working sets',String(session.work.length)],
        ...(session.load&&key!=='load'?[['Maximum Load',number(session.load.value,' kg')]]:[]),
        ...(session.estimate&&key!=='estimate'?[['Estimated 1RM',number(session.estimate.value,' kg')]]:[]),
        ...(session.volume!=null&&key!=='volume'?[['Training Volume',formatVolume(session.volume)]]:[]),
        ...(observation===latest||observation===periodBest?[['Within selected dates',
          [observation===latest?'Latest':null,observation===periodBest?'Period best':null].filter(Boolean).join(' · ')]]:[])],
      columns:['Workout',...columns.map(({label})=>label)],
      rows:sameDay.slice().reverse().flatMap((entry)=>entry.entries.map((set,position)=>[
        position===0?workoutCell(entry.row,[workoutName(entry.row),h.routineLabel(entry.row)].filter((v,i,a)=>a.indexOf(v)===i).join(' · ')):'',...cells(set)]))};
    const isLatest = observation===latest;
    const isBest = observation===periodBest;
    const preview = session.entries.slice(0,6);
    return {label:sessionContext(session.row),day:dated?session.row.day:undefined,focus:value,latest:isLatest,periodBest:isBest,
      tooltip:analyticalTooltip(title,sessionContext(session.row),[
        ['Session',index+1],[label,metricText(value)],['Working sets',session.work.length],
        ...(isLatest||isBest?[['Within selected dates',[isLatest?'Latest':null,isBest?'Period best':null].filter(Boolean).join(' · ')]]:[]),
        ...(session.load&&key!=='load'?[['Maximum Load',number(session.load.value,' kg')]]:[]),
        ...(session.estimate&&key!=='estimate'?[['Estimated 1RM',number(session.estimate.value,' kg')]]:[]),
        ...(session.volume!=null&&key!=='volume'?[['Training Volume',formatVolume(session.volume)]]:[]),
      ],table(columns.map(({label})=>label),preview.map(cells))+
        previewCount(preview.length,session.entries.length,'recorded set order')+'<p>Select this point to view every set and workout on this date.</p>',escape),explorer};
  });
  const combinations = groups(sets.filter(eligibleLoad),({set})=>set.weight_kg);
  const weights = [...combinations.keys()].sort((a,b)=>b-a);
  const reps = [...new Set([...combinations.values()].flatMap((entries)=>entries.map(({set})=>set.reps)))].sort((a,b)=>a-b);
  const byWeight = weights.map((weight)=>groups(combinations.get(weight),({set})=>set.reps));
  const peak = Math.max(1,...byWeight.flatMap((groups)=>[...groups.values()].map(({length})=>length)));
  const eligibleCount = [...combinations.values()].reduce((sum,entries)=>sum+entries.length,0);
  const sources = [];
  const heat = weights.length?`<div class="exercise-heat">${table(['kg / reps',...reps],weights.map((weight,index)=>[
    `<strong>${format(weight)}</strong>`,...reps.map((rep)=>{
      const entries = byWeight[index].get(rep);
      if (!entries) return '<span>–</span>';
      const count = entries.length;
      const id = 'exercise-heat-'+sources.length;
      const workouts = [...groups(entries,({row})=>row.id).values()];
      const summary = `${format(weight)} kg × ${rep} reps · ${count} ${count===1?'set':'sets'}`;
      sources.push(`<div hidden id="${id}" data-volume-tooltip>${analyticalTooltip(summary,title,[
        ['Share of eligible sets',format(100*count/eligibleCount)+'%'],['Total repetitions',count*rep],
        ['Training volume',formatVolume(weight*rep*count)],['First logged',formatDate(entries.at(-1).row.day)],
        ['Most recently logged',formatDate(entries[0].row.day)],
      ],table(['Workout date','Routine','Matching sets'],workouts.slice(0,5).map((rows)=>
        [formatDate(rows[0].row.day),escape(h.routineLabel(rows[0].row)),rows.length]))+
        previewCount(5,workouts.length,'newest workouts first')+'<p>Select this cell to view all matching sets.</p>',escape)}</div>`);
      const detail = {title:summary,context:title+' · newest first',columns:['Workout date','Workout','Routine','Set type'],rows:entries.map(({row,set})=>[
        formatDate(row.day),workoutCell(row),escape(h.routineLabel(row)),setTypes.get(set.type)??'Unclassified',
      ])};
      return `<button type="button" ${detailAttributes(detail,escape)} data-level="${Math.ceil(count/peak*4)}" data-chart-tooltip data-compact-tooltip="${escape(summary)}" aria-label="${escape(summary)}" aria-describedby="${id}">${count}</button>`;
    }),
  ]))}<p>All ${eligibleCount} eligible sets · scroll for more combinations</p>${sources.join('')}</div>`:
    '<p class="pbi-empty">No eligible working sets with recorded weight and repetitions in this selection.</p>';
  const help = (column,index)=>`${column.label} <button type="button" class="strength-info muscle-progression-info" data-chart-tooltip aria-label="${escape('About '+column.label)}" aria-describedby="exercise-column-${index}">ⓘ</button><span hidden id="exercise-column-${index}">${escape(column.method)}</span>`;
  const sessionsByDay = groups(sessions,({row})=>row.day);
  const historyTable = table(['Session',...columns.map(help)],sessions.flatMap((session)=>session.entries.map((entry,index)=>{
    const sameDay = sessionsByDay.get(session.row.day);
    const context = sessionContext(session.row)+(sameDay.length>1?` · Session ${sameDay.length-sameDay.indexOf(session)}`:'');
    return [
    index===0?`<strong class="exercise-session-heading">${h.sessionHref?`<a class="overview-workout-link" href="${h.sessionHref(session.row)}">${escape(context)}</a>`:escape(context)}</strong>`:'',...cells(entry),
  ];})));
  const supportingMeasurement = (observation)=>{
    const set = observation.entry?.set;
    if (!set) return null;
    const load = positive(set.weight_kg)?recordedNumber.format(set.weight_kg)+' kg':null;
    const reps = positive(set.reps)?number(set.reps,' reps'):null;
    if (key==='load') return reps;
    if (key==='reps') return load && (assisted?load+' assistance':load);
    if (key==='estimate') return load&&reps?load+' × '+reps:null;
    if (key==='duration' && positive(set.distance_meters)) return number(set.distance_meters,' m');
    if (key==='distance' && positive(set.duration_seconds)) return number(set.duration_seconds,' s');
    return null;
  };
  return {key,label,unit,method,metrics,dated,points,latest,best,workingSessions,setsCount,heat,historyTable,supportingMeasurement};
}
