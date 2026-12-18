import { formatDate, formatMonthRange, nextPeriod, periodStart } from './dates.mjs';
import { analyticalTooltip, detailAttributes, previewCount, workoutDetail } from './tooltip-content.mjs';
import { formatVolume } from './volume-format.mjs';
import { kpiPeriod } from './kpi-info.mjs';

export const habitsMethods = new Map([
  ['Training calendar','Shows workout counts on each date under the current filters, three calendar months at a time. Gray means none, blue means one, teal means two or more, and blank dates fall outside the selected range. Colours encode activity counts. The latest months in the selected dates appear first. Previous and Next move three months through the selected dates and Latest returns to the most recent months. Navigation changes only this calendar: the selected dates, KPIs and other charts stay the same. Applying new dates returns the calendar to its latest months.'],
  ['Training frequency','Each point is workouts per week averaged over the 28 days ending on that week’s Sunday or the selected end date, whichever comes first. The window can extend before the selected start date. Weeks start on Monday. Points require sufficient imported history.'],
  ['Weekday training rate','For each weekday, divide dates with at least one matching workout by all occurrences of that weekday in the selected dates. Routine and other workout filters affect the numerator. Each date counts once.'],
  ['Routine frequency','Bar length is the number of workouts in the selected dates. Workouts are grouped by their recorded routine ID. Workouts without a routine ID are grouped as Unlinked workouts. Every routine stays visible: the Routine and Primary muscle filters highlight routines with at least one matching workout in the selected dates, and shares use all routines.'],
]);

export function trainingHabits(input, helpers) {
  const { focus, filtered, workouts, start, end, routineOptions } = input;
  const { dateKey, week, groups, escape, chart, routineKey, metrics, table, workoutTitle } = helpers;
  const decimal = new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
  const number = (n,unit='')=>n==null?'Unavailable':decimal.format(n)+unit;
  const labelFor = (key)=>routineOptions.get(key)??'Unlinked workouts';
  const explorer = (title,context,rows)=>workoutDetail(title,context,rows,{...helpers,formatDate,workoutHref:helpers.sessionHref});
  const routineCounts = (rows)=>[...groups(rows,routineKey)].map(([key,sessions])=>({key,label:labelFor(key),sessions,count:sessions.length}))
    .sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label));
  const breakdown = (rows)=>{
    const routines = routineCounts(rows);
    return routines.length?table(['Routine','Workouts'],routines.slice(0,4).map(({label,count})=>[escape(label),count]))+
      previewCount(4,routines.length,'most workouts first')+'<p>Select to view all contributing workouts.</p>':'';
  };
  const sources = [];
  const trigger = (compact,detail)=>{
    const id = 'habits-tooltip-'+sources.length;
    sources.push(`<div hidden id="${id}" data-analytical-tooltip>${detail}</div>`);
    return `data-chart-tooltip data-compact-tooltip="${escape(compact)}" aria-label="${escape(compact)}" aria-describedby="${id}"`;
  };
  const counts = groups(focus, ({day})=>day);
  const active = groups(focus, ({day})=>week(day));
  const weeks = Array.from({length:1+(week(end)-week(start))/7},(_,i)=>week(start)+7*i);
  let streak = 0;
  let longest = 0;
  let longestEnd = null;
  for (const day of weeks) {
    streak = active.has(day) ? streak + 1 : 0;
    if (streak>0 && streak>=longest) { longest=streak; longestEnd=day; }
  }
  const streakDetails = (length,lastWeek)=>{
    if (!length) return {start:null,end:null,workouts:0};
    const first = Math.max(start,lastWeek-(length-1)*7);
    const last = Math.min(end,lastWeek+6);
    return {start:first,end:last,workouts:focus.filter(({day})=>day>=first&&day<=last).length};
  };
  const trailing = (cutoff) => cutoff-27 >= workouts.at(-1)?.day
    ? filtered.filter(({day})=>day>=cutoff-27&&day<=cutoff) : null;
  const recent = trailing(end);
  const weekdays = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const monthPanel = (from) => {
    const last = nextPeriod(from,'month')-1;
    const title = formatDate(from,'long-month');
    const cells = Array.from({length:last-week(from)+1},(_,i)=>{
      const day = week(from)+i;
      if (day<from||day<start||day>end) return '<span class="habits-day habits-outside" aria-hidden="true"></span>';
      const rows = counts.get(day)??[];
      const count = rows.length;
      const summary = metrics(rows);
      const date = formatDate(day);
      const compact = date+' · '+(count===0?'No workouts':`${count} ${count===1?'workout':'workouts'}`);
      const details = count?analyticalTooltip(date,'Workout activity',[
        ['Workouts',count],['Total duration',number(summary.minutes==null?null:summary.minutes*count,' min')],
        ['Working sets',number(summary.sets)],['Eligible volume',formatVolume(summary.volume||null,' kg','Unavailable')],
      ],table(['Workout','Routine','Duration'],rows.slice(0,5).map((row)=>[
        helpers.sessionHref?`<a class="overview-workout-link" href="${helpers.sessionHref(row)}">${escape(workoutTitle(row))}</a>`:escape(workoutTitle(row)),escape(labelFor(routineKey(row))),number(metrics([row]).minutes,' min'),
      ]))+previewCount(5,count,'most recent sessions first')+'<p>Select this day to view all workouts.</p>',escape):escape(compact);
      return `<button type="button" class="habits-day" data-count="${Math.min(count,2)}" ${detailAttributes(explorer(date,'Training calendar',rows),escape)} ${trigger(compact,details)}>${day-from+1}</button>`;
    });
    return `<div class="habits-month"><h4>${title}</h4>
<div class="habits-days">${['Mo','Tu','We','Th','Fr','Sa','Su'].map((day)=>`<strong>${day}</strong>`).join('')}${cells.join('')}</div></div>`;
  };
  // Every month in the selected dates, grouped into three-month windows counted back from the end month.
  // The earliest window may hold fewer months. Window 0 (latest) is shown first; the browser pages through the rest.
  const months = [];
  for (let month=periodStart(start,'month'); month<=end; month=nextPeriod(month,'month')) months.push(month);
  const windows = [];
  for (let index=months.length; index>0; index-=3) windows.push(months.slice(Math.max(0,index-3),index));
  const windowLabel = (group)=>formatMonthRange(group[0],group.at(-1));
  const calendar = `<div class="habits-calendar">${windows.map((group,index)=>
    `<div class="habits-window" data-calendar-window="${index}" data-label="${escape(windowLabel(group))}"${index?' hidden':''}>${group.map(monthPanel).join('')}</div>`).join('')}</div>
<p class="habits-key">Gray = no workout · Blue = one · Teal = multiple · Blank = outside range</p>`;
  const calendarNav = windows.length ? `<div class="habits-nav" data-calendar-nav data-calendar-range="${start}-${end}" role="group" aria-label="Training calendar months">
<button type="button" class="habits-nav-step" data-calendar-step="1" aria-label="Show the previous three months"${windows.length>1?'':' disabled'}>‹ Previous</button>
<span class="habits-nav-label" data-calendar-label aria-live="polite">${escape(windowLabel(windows[0]))}</span>
<button type="button" class="habits-nav-step" data-calendar-step="-1" aria-label="Show the next three months" disabled>Next ›</button>
<button type="button" class="habits-nav-step" data-calendar-latest aria-label="Show the latest three months" disabled>Latest</button></div>` : '';
  const frequency = chart(weeks.map((day)=>{
    const cutoff = Math.min(end,day+6);
    const rows = trailing(cutoff);
    const focus = rows==null?null:rows.length/4;
    const stats = rows==null?null:metrics(rows);
    return {label:dateKey(day),focus,explorer:explorer('Training frequency',kpiPeriod(cutoff-27,cutoff),rows??[]),tooltip:analyticalTooltip('Training frequency',kpiPeriod(Math.max(start,day),cutoff),[
      ['28-day window',kpiPeriod(cutoff-27,cutoff)],['Average workouts per week',number(focus)],
      ['Workouts',number(stats?.workouts)],['Active days',number(stats?.days)],
      ['Total duration',number(stats?.minutes==null?null:stats.minutes*stats.workouts,' min')],
      ['Working sets',number(stats?.sets)],
    ],rows==null?'<p>Imported history does not cover the full trailing window.</p>':breakdown(rows),escape)};
  }), 'Training frequency','line',' workouts/wk','habits-weeks');
  const rate = chart(weekdays.map((label,index)=>{
    const available = weeks.filter((day)=>day+index>=start&&day+index<=end);
    const trained = available.filter((day)=>counts.has(day+index));
    const focus = available.length?100*trained.length/available.length:null;
    const sessions = trained.flatMap((day)=>counts.get(day+index));
    return {label:label.slice(0,3),focus,explorer:explorer(label,kpiPeriod(start,end)+' · '+trained.length+' active dates / '+available.length+' eligible dates',sessions),tooltip:analyticalTooltip(label,kpiPeriod(start,end),[
      ['Dates with a workout',trained.length],['Eligible dates',available.length],['Training rate',number(focus,'%')],
    ],breakdown(sessions),escape)};
  }), 'Weekday training rate','columns','%','habits-weekdays');
  // Routine frequency keeps all routines in the date scope. The Routine and Primary muscle filters highlight
  // routines with at least one matching workout instead of removing the others, so shares keep their context.
  const muscleScope = (row)=>!input.muscle||(row.exercises??[]).some((item)=>(item.primaryMuscle||'unclassified')===input.muscle);
  const scope = workouts.filter(({day})=>day>=start&&day<=end);
  const selectedRoutine = input.routine ? (input.routine==='__unlinked'?'':input.routine) : null;
  const filtering = selectedRoutine!=null || Boolean(input.muscle);
  const routines = routineCounts(scope);
  const peak = routines[0]?.count ?? 0;
  const tick = peak >= 12 ? 10 : peak >= 5 ? 2 : 1;
  const scale = Math.max(tick,Math.ceil(peak/tick)*tick);
  const routineChart = routines.length ? `<div class="habits-routines">
<div class="habits-routine-scroll">${routines.map(({key,label,count,sessions})=>{
  const stats = metrics(sessions);
  const compact = label+' · '+count+(count===1?' workout':' workouts');
  const details = analyticalTooltip(label,kpiPeriod(start,end),[
    ['Workouts',count],['Share of workouts',number(100*count/scope.length,'%')],['Average duration',number(stats.minutes,' min')],
    ['Average working sets',number(stats.sets==null?null:stats.sets/count)],['First date',formatDate(sessions.at(-1).day)],
    ['Latest date',formatDate(sessions[0].day)],
  ],'',escape);
  const selected = (selectedRoutine==null || key===selectedRoutine) && sessions.some(muscleScope);
  const emphasis = !filtering ? '' : selected ? ' data-context-selected aria-current="true"' : ' data-context-muted';
  return `<button type="button" class="habits-routine"${emphasis} ${detailAttributes(explorer(label,kpiPeriod(start,end),sessions),escape)} ${trigger(compact,details)}>
<span>${escape(label)}</span><span class="habits-routine-track" aria-hidden="true" style="--step:${100*tick/scale}%"><i style="width:${100*count/scale}%"></i></span></button>`;
}).join('')}</div>
<div class="habits-routine-axis">${Array.from({length:scale/tick+1},(_,i)=>`<span style="left:${100*i*tick/scale}%">${i*tick}</span>`).join('')}</div></div>` : '';
  const recentDays = recent==null?null:new Set(recent.map(({day})=>day)).size;
  return { activeRate:active.size/weeks.length, activeWeeks:active.size, totalWeeks:weeks.length, streak, longest,
    currentStreak:streakDetails(streak,week(end)),longestStreak:streakDetails(longest,longestEnd),
    currentRate:recentDays==null?null:recentDays/28, recentDays,
    calendar:calendar+sources.join(''), calendarNav, frequency, rate, routineChart };
}
