import { formatDate } from './dates.mjs';
import { analyticalTooltip, detailAttributes, previewCount, sessionBlockColumns, sessionBlockRows } from './tooltip-content.mjs';
import { formatVolume } from './volume-format.mjs';

export const coreCoverage = .8;
const minimumSessions = 5;
export const routineMethods = new Map([
  ['Routine Workload Evolution','Each point is a workout, ordered oldest first and spaced by session number. Choose working sets or distinct exercises to see how routine structure changes. Select a point to open its detail explorer, then follow a workout or exercise link.'],
  ['Exercise rotation','Each column is a distinct workout, newest first. Colour intensity represents working sets. A dot means the exercise was absent. A dash means exercise or set data was unavailable.'],
  ['Exercise roles','Coverage divides distinct appearances by selected workouts with an exercise list. For a linked routine with at least five eligible sessions, roles are Core (80% or more), Regular (50–79%), Rotational (20–49%), or Occasional (below 20%). These labels describe frequency.'],
]);

export function routineEvolution(input,h) {
  const {focus,params,routine,routineOptions}=input;
  const {metrics,escape,table,groups,working,exerciseKey,exerciseTitle,workoutTitle,link,url,chart,liftVolume}=h;
  const fmt = new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
  const number = (n,unit='')=>n==null?'—':fmt.format(n)+unit;
  const routineLabel = (row)=>routineOptions.get(row.routine_id)||'Unlinked workouts';
  const workoutAction = (row)=>({label:'Open '+workoutTitle(row)+' in Workout History',href:h.workoutUrl(row)});
  const stats = focus.map((row)=>({
    row,sets:metrics([row]).sets,minutes:metrics([row]).minutes,
    exercises:Array.isArray(row.exercises)?new Set(row.exercises.map(exerciseKey)).size:null,
  }));
  const denominator = stats.filter(({exercises})=>exercises!=null).length;
  const canClassify = Boolean(routineOptions.has(routine)&&denominator>=minimumSessions);
  const byExercise=groups(focus.flatMap((row)=>(row.exercises??[]).map((item,index)=>({row,item,index}))),({item})=>exerciseKey(item));
  const roles=[...byExercise].map(([key,rows])=>{
    const sessions=groups(rows,({row})=>row.id);
    const coverage=sessions.size/denominator;
    const positions=[...sessions.values()].map((items)=>items[0].index+1).sort((a,b)=>a-b);
    const position=(positions[Math.floor(positions.length/2)]+positions[Math.floor((positions.length-1)/2)])/2;
    const complete=rows.every(({item})=>Array.isArray(item.sets));
    const per=complete?rows.reduce((total,{item})=>total+working(item).length,0)/sessions.size:null;
    const role=!canClassify?'—':coverage>=coreCoverage?'Core':coverage>=.5?'Regular':coverage>=.2?'Rotational':'Occasional';
    return {key,title:exerciseTitle(rows[0].item),rows,sessions,coverage,position,per,role};
  }).sort((a,b)=>b.coverage-a.coverage||a.position-b.position||a.title.localeCompare(b.title));
  const metric=params.get('routineMetric')==='exercises'?'exercises':'sets';
  const metricLabel=metric==='sets'?'Working sets':'Distinct exercises';
  const points=stats.slice().reverse().map(({row,sets,minutes,exercises},index)=>{
    const blocks=row.exercises??[];
    const volume=metrics([row]).volume;
    return {label:formatDate(row.day)+' · '+routineLabel(row),focus:metric==='sets'?sets:exercises,
      explorer:{title:workoutTitle(row),context:formatDate(row.day)+' · '+routineLabel(row)+' · Session '+(index+1)+' of '+stats.length,
        summary:[['Plotted metric',metricLabel],['Distinct exercises',number(exercises)],['Working sets',number(sets)],
          ['Workout duration',number(minutes,' min')],['Eligible volume',volume>0?formatVolume(volume):'—']],
        actions:[workoutAction(row)],columns:sessionBlockColumns,rows:sessionBlockRows(row,h.sessionHelpers)},
      tooltip:analyticalTooltip(workoutTitle(row),formatDate(row.day)+' · '+routineLabel(row),[
        ['Session',index+1],['Plotted metric',metricLabel],['Distinct exercises',number(exercises)],
        ['Working sets',number(sets)],['Workout duration',number(minutes,' min')],
      ],table(['Position','Exercise','Sets'],blocks.slice(0,6).map((item,i)=>[
        i+1,escape(exerciseTitle(item)),number(Array.isArray(item.sets)?working(item).length:null),
      ]))+previewCount(6,blocks.length,'workout order')+'<p>Select this point to view every exercise and open the workout.</p>',escape)};
  });
  const evolution=chart(points,'Routine Workload Evolution · '+metricLabel,'line',metric==='sets'?' sets':' exercises','routine-evolution');
  const templates=[];
  const labels=stats.map(({row})=>`<a class="analytics-link" href="${h.workoutHref(row)}">${formatDate(row.day)}</a>${routine?'':`<small>${escape(routineLabel(row))}</small>`}`);
  const rotation=`<div class="routine-rotation">${table(['Exercise',...labels],roles.map(({key,title,rows,sessions})=>[
    `<a class="analytics-link" href="${h.exerciseHref(key,rows[0].item)}">${escape(title)}</a>`,...stats.map(({row,exercises})=>{
      const blocks=sessions.get(row.id);
      if (!blocks) {
        const status=exercises==null?'Exercise data unavailable':'Exercise absent';
        const label=escape(title+' · '+formatDate(row.day)+' · '+status);
        return `<button type="button" data-sets="0" data-chart-tooltip data-compact-tooltip="${label}" aria-label="${label}">${exercises==null?'—':'·'}</button>`;
      }
      const sets=blocks.every(({item})=>Array.isArray(item.sets))?blocks.reduce((sum,{item})=>sum+working(item).length,0):null;
      const work=blocks.flatMap(({item,index})=>(item.sets??[]).flatMap((set,ordinal)=>
        set.type==='warmup'?[]:[{set,index,ordinal}]));
      const reps=work.length&&work.every(({set})=>Number.isFinite(set.reps))?work.reduce((sum,{set})=>sum+set.reps,0):null;
      const volume=blocks.reduce((sum,{item})=>sum+liftVolume(item),0);
      const fields=[['Load (kg)','weight_kg'],['Reps','reps'],['Duration (s)','duration_seconds'],['Distance (m)','distance_meters']]
        .filter(([,key])=>work.some(({set})=>Number.isFinite(set[key])));
      const columns=['Position','Set',...fields.map(([label])=>label)];
      const rows=work.map(({set,index,ordinal})=>[index+1,ordinal+1,...fields.map(([,key])=>number(set[key]))]);
      const details=table(columns,rows.slice(0,6));
      const id='rotation-tooltip-'+templates.length;
      const short=`${title} · ${formatDate(row.day)} · ${sets==null?'Set data unavailable':sets+(sets===1?' working set':' working sets')}`;
      templates.push(`<div hidden id="${id}" data-analytical-tooltip>${analyticalTooltip(title,formatDate(row.day)+' · '+routineLabel(row),[
        ['Position',blocks.map(({index})=>index+1).join(', ')],['Working sets',number(sets)],
        ['Total repetitions',number(sets==null?null:reps)],['Eligible volume',sets!=null&&volume?formatVolume(volume):'—'],
      ],details+previewCount(6,work.length,'recorded set order')+(work.length?'<p>Select this cell to view all working sets.</p>':''),escape)}</div>`);
      const actions=[workoutAction(row),{label:'Open '+title+' in Exercise Performance',href:h.exerciseUrl(key,blocks[0].item)}];
      return `<button type="button" ${detailAttributes({title,context:short+' · '+routineLabel(row),columns,rows,actions},escape)} data-sets="${Math.min(sets??0,4)}" data-chart-tooltip data-compact-tooltip="${escape(short)}" aria-label="${escape(short)}" aria-describedby="${id}">${number(sets)}</button>`;
    }),
  ]))}<p class="overview-caption">Brighter cells = more working sets. Dot = absent. Dash = unavailable.</p>${templates.join('')}</div>`;
  const sort=params.get('roleSort');
  const ranked=roles.slice();
  if (sort==='name') ranked.sort((a,b)=>a.title.localeCompare(b.title));
  if (sort==='position') ranked.sort((a,b)=>a.position-b.position||b.coverage-a.coverage);
  const headings=[
    ['Exercise','Open Exercise Performance for this exercise.'],['Sessions Logged','Distinct workouts that include the exercise, even if it appears in multiple blocks.'],
    ['Session Coverage','Sessions logged divided by all selected workouts with an exercise list.'],
    ['Role','Based on session coverage. Requires a single linked routine and at least five eligible sessions.'],
    ['First Seen','First appearance in the selected dates.'],['Last Seen','Latest appearance in the selected dates.'],
    ['Typical Position','Median position of the first matching block per workout, using recorded exercise order.'],
    ['Working Sets / Appearance','Average non-warm-up sets per workout containing the exercise, summed across repeated blocks. Missing block data makes the average unavailable.'],
  ].map(([label,help],i)=>`${label} <button type="button" class="strength-info muscle-progression-info" data-chart-tooltip aria-label="${escape('About '+label)}" aria-describedby="role-column-${i}">ⓘ</button><span hidden id="role-column-${i}">${escape(help)}</span>`);
  const roleTable=table(headings,ranked.map(({key,title,rows,sessions,coverage,position,per,role})=>[
    `<a class="analytics-link" href="${h.exerciseHref(key,rows[0].item)}">${escape(title)}</a>`,sessions.size,
    `<span class="role-coverage">${number(coverage*100,'%')}<i aria-hidden="true" style="--coverage:${coverage*100}%"></i></span>`,
    role,formatDate(rows.at(-1).row.day),formatDate(rows[0].row.day),number(position),number(per),
  ]));
  const counts=stats.filter(({sets})=>sets!=null);
  return {evolution,rotation,roleTable,metric,metricLabel,denominator,completed:stats.length,countWithSets:counts.length,
    avgExercises:denominator?stats.reduce((sum,{exercises})=>sum+(exercises??0),0)/denominator:null,
    avgSets:counts.length?counts.reduce((sum,{sets})=>sum+sets,0)/counts.length:null,
    core:canClassify?roles.filter(({role})=>role==='Core').length:null,
    roleNote:canClassify?'Roles use session coverage · select an exercise to view its performance':
      routineOptions.has(routine)?'Roles require at least five workouts with exercise data':'Select a single linked routine to see roles',
  };
}
