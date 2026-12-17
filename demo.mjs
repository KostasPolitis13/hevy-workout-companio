import { dateKey, localDay, periodStart, weekStart } from './dates.mjs';

// Synthetic 12-month history for one intermediate-to-advanced lifter. Every record is generated here from a
// fixed seed and a per-exercise strength model; all KPIs, charts and records are computed by the normal
// analytics. Only raw workouts, exercises and sets are produced. The calendar is anchored to `today`, so the
// latest week is always current, while the training story (blocks, breaks, substitutions) is identical.

// [title, primary muscle, tracking type, equipment, starting strength, yearly change, pattern]
// Strength is an estimated 1RM in kg (per dumbbell for dumbbells, added load for weighted bodyweight moves),
// best reps for bodyweight/reps-only moves, or seconds for timed holds.
const library = {
  bench:['Bench Press (Barbell)','chest','weight_reps','barbell',100,.12],
  inclineDb:['Incline Bench Press (Dumbbell)','chest','weight_reps','dumbbell',33,.09],
  inclineBb:['Incline Bench Press (Barbell)','chest','weight_reps','barbell',82,.07],
  cableFly:['Chest Fly (Cable)','chest','weight_reps','cable',28,.1],
  pecDeck:['Butterfly (Pec Deck)','chest','weight_reps','machine',72,.05],
  pushUp:['Push Up','chest','bodyweight_reps','bodyweight',32,.08],
  ohp:['Overhead Press (Barbell)','shoulders','weight_reps','barbell',63,.07,'decline'],
  dbPress:['Seated Shoulder Press (Dumbbell)','shoulders','weight_reps','dumbbell',30,.08],
  latRaise:['Lateral Raise (Dumbbell)','shoulders','weight_reps','dumbbell',16,.14],
  cableLat:['Lateral Raise (Cable)','shoulders','weight_reps','cable',12,.1],
  facePull:['Face Pull','shoulders','weight_reps','cable',42,.1],
  rearDelt:['Rear Delt Reverse Fly (Dumbbell)','shoulders','weight_reps','dumbbell',13,.04],
  pullUp:['Pull Up','lats','bodyweight_reps','bodyweight',11,.2],
  wPullUp:['Pull Up (Weighted)','lats','weight_reps','plate',24,.3],
  pulldown:['Lat Pulldown (Cable)','lats','weight_reps','cable',86,0,'stable'],
  dbRow:['Dumbbell Row','lats','weight_reps','dumbbell',46,.09],
  bbRow:['Bent Over Row (Barbell)','upper_back','weight_reps','barbell',96,.04],
  csRow:['Chest Supported Incline Row (Dumbbell)','upper_back','weight_reps','dumbbell',36,.1],
  cableRow:['Seated Cable Row - V Grip (Cable)','upper_back','weight_reps','cable',92,.08],
  shrug:['Shrug (Dumbbell)','traps','weight_reps','dumbbell',50,.08],
  backExt:['Back Extension (Weighted Hyperextension)','lower_back','weight_reps','plate',42,.14],
  deadlift:['Deadlift (Barbell)','lower_back','weight_reps','barbell',178,.11],
  squat:['Squat (Barbell)','quadriceps','weight_reps','barbell',142,.09,'stall'],
  frontSquat:['Front Squat','quadriceps','weight_reps','barbell',112,.06],
  legPress:['Leg Press (Machine)','quadriceps','weight_reps','machine',265,.12],
  split:['Bulgarian Split Squat','quadriceps','weight_reps','dumbbell',30,.12],
  legExt:['Leg Extension (Machine)','quadriceps','weight_reps','machine',86,.1],
  rdl:['Romanian Deadlift (Barbell)','hamstrings','weight_reps','barbell',142,.1],
  lyingCurl:['Lying Leg Curl (Machine)','hamstrings','weight_reps','machine',60,.08],
  seatedCurl:['Seated Leg Curl (Machine)','hamstrings','weight_reps','machine',70,.06],
  hipThrust:['Hip Thrust (Barbell)','glutes','weight_reps','barbell',172,.13],
  lunge:['Walking Lunge (Dumbbell)','glutes','weight_reps','dumbbell',30,.07],
  calf:['Standing Calf Raise (Machine)','calves','weight_reps','machine',122,.08],
  seatedCalf:['Seated Calf Raise','calves','weight_reps','machine',76,.06],
  abduction:['Hip Abduction (Machine)','abductors','weight_reps','machine',92,.06],
  curl:['Bicep Curl (Barbell)','biceps','weight_reps','barbell',52,.1],
  hammer:['Hammer Curl (Dumbbell)','biceps','weight_reps','dumbbell',22,.1],
  inclineCurl:['Incline Curl (Dumbbell)','biceps','weight_reps','dumbbell',16,.08],
  preacher:['Preacher Curl (Machine)','biceps','weight_reps','machine',46,.1],
  pushdown:['Triceps Pushdown','triceps','weight_reps','cable',46,.1],
  ohExt:['Overhead Triceps Extension (Cable)','triceps','weight_reps','cable',40,.1],
  skull:['Skullcrusher (Barbell)','triceps','weight_reps','barbell',46,.06],
  cgBench:['Bench Press - Close Grip (Barbell)','triceps','weight_reps','barbell',90,.08],
  wristCurl:['Seated Wrist Curl (Barbell)','forearms','weight_reps','barbell',36,.05],
  plank:['Plank','abdominals','duration','bodyweight',75,.3],
  sidePlank:['Side Plank','abdominals','duration','bodyweight',48,.25],
  legRaise:['Hanging Leg Raise','abdominals','reps_only','bodyweight',13,.3],
  cableCrunch:['Cable Crunch','abdominals','weight_reps','cable',66,.14],
  abWheel:['Ab Wheel','abdominals','reps_only','bodyweight',11,.4],
  rower:['Rowing Machine','cardio','distance_duration','cardio',2000,.06],
  treadmill:['Treadmill','cardio','distance_duration','cardio',3000,.08],
};
const increments = { barbell:2.5, machine:2.5, cable:2.5, plate:2.5, dumbbell:2 };
const compound = new Set(['bench','inclineBb','ohp','squat','frontSquat','deadlift','rdl','bbRow','hipThrust','wPullUp','cgBench','legPress']);

// [exercise, working sets, lowest reps, highest reps]
const blocks = {
  hypertrophy:{
    'Upper A':[['bench',4,8,10],['bbRow',4,8,10],['inclineDb',3,10,12],['latRaise',3,12,15],['pushdown',3,10,12],['curl',3,10,12]],
    'Upper B':[['ohp',4,8,10],['pullUp',4,6,10],['pulldown',3,10,12],['cableFly',3,12,15],['facePull',3,15,15],['hammer',3,10,12],['ohExt',3,12,12]],
    'Lower A':[['squat',4,8,10],['rdl',3,8,10],['legExt',3,12,15],['lyingCurl',3,10,12],['calf',4,10,12],['plank',3]],
    'Lower B':[['deadlift',3,6,8],['legPress',3,10,12],['split',3,10,10],['seatedCurl',3,12,12],['seatedCalf',3,15,15],['legRaise',3]],
  },
  strength:{
    'Upper A':[['bench',5,4,6],['bbRow',4,6,8],['inclineBb',3,6,8],['latRaise',3,10,12],['cgBench',3,6,8],['curl',3,8,10]],
    'Upper B':[['ohp',5,4,6],['wPullUp',4,5,7],['cableRow',3,8,10],['facePull',3,12,15],['skull',3,8,10],['hammer',3,8,10]],
    'Lower A':[['squat',5,4,6],['rdl',4,6,8],['legPress',3,8,10],['lyingCurl',3,8,10],['calf',4,8,10],['cableCrunch',3,10,12]],
    'Lower B':[['deadlift',4,3,5],['frontSquat',3,6,6],['hipThrust',3,8,8],['seatedCurl',3,10,12],['seatedCalf',3,12,12],['abWheel',3]],
  },
  travel:{
    'Upper A':[['bench',4,5,7],['csRow',3,8,10],['latRaise',3,12,15],['curl',3,10,10]],
    'Lower A':[['squat',4,5,7],['rdl',3,8,8],['calf',3,10,12],['plank',3]],
    'Hotel Gym Full Body':[['dbPress',3,10,12],['split',3,10,12],['dbRow',3,10,12],['lunge',3,12,12],['pushUp',3],['hammer',3,12,12],['plank',2]],
  },
  volume:{
    'Upper A':[['bench',4,6,8],['inclineDb',3,8,10],['csRow',4,8,10],['cableFly',3,12,15],['latRaise',4,12,15],['pushdown',3,10,12]],
    'Upper B':[['dbPress',4,8,10],['wPullUp',4,6,8],['cableRow',3,10,12],['cableLat',3,12,15],['facePull',3,15,15],['shrug',3,10,12]],
    'Lower A':[['squat',4,6,8],['rdl',3,8,10],['legExt',3,12,15],['lyingCurl',3,10,12],['calf',4,10,12],['abduction',3,12,15]],
    'Lower B':[['deadlift',3,5,5],['hipThrust',4,8,10],['split',3,8,10],['seatedCurl',3,10,12],['seatedCalf',3,12,15],['backExt',3,10,12]],
    'Arms & Core':[['curl',3,8,10],['inclineCurl',3,10,12],['skull',3,8,10],['ohExt',3,10,12],['wristCurl',2,12,15],['cableCrunch',3,10,12],['legRaise',3],['sidePlank',2]],
    'Conditioning':[['rower',1],['treadmill',1],['plank',2],['abWheel',2]],
  },
  peak:{
    'Upper A':[['bench',5,3,5],['inclineBb',3,6,8],['csRow',4,6,8],['latRaise',3,12,15],['cgBench',3,5,7],['curl',3,8,10]],
    'Upper B':[['ohp',4,4,6],['wPullUp',4,4,6],['pulldown',3,8,10],['facePull',3,15,15],['rearDelt',3,12,15],['hammer',3,8,10]],
    'Lower A':[['squat',5,3,5],['rdl',3,6,8],['legPress',3,8,10],['lyingCurl',3,8,10],['calf',4,8,10],['cableCrunch',3,10,12]],
    'Lower B':[['deadlift',4,2,4],['frontSquat',3,5,5],['hipThrust',3,6,8],['seatedCurl',3,8,10],['seatedCalf',3,10,12],['abWheel',3]],
  },
};
// Week plan, oldest (0) to newest (51): block, sessions as [routine, weekday 0=Mon], deload flag.
const fourDay = [['Upper A',0],['Lower A',1],['Upper B',3],['Lower B',5]];
const fiveDay = [['Upper A',0],['Lower A',1],['Arms & Core',2],['Upper B',4],['Lower B',5]];
const weekPlan = (week) => {
  if (week===12||week===30) return {block:null,sessions:[]};                                  // holiday and vacation
  if (week===13) return {block:'strength',sessions:[['Upper A',1],['Lower A',4]],returning:true};
  if (week<12) return {block:'hypertrophy',sessions:fourDay,deload:week===8};
  if (week<26) return {block:'strength',sessions:fourDay,deload:week===21};
  if (week<30) return {block:'travel',sessions:[['Upper A',0],['Hotel Gym Full Body',2],['Lower A',4]]};
  if (week<44) return {block:'volume',sessions:fiveDay,deload:week===37,returning:week===31};
  return {block:'peak',sessions:fourDay};
};
const doubleWeeks = new Set([32,34,35,39,41,43]);                                             // morning conditioning
const routineIds = {'Upper A':'upper-a','Upper B':'upper-b','Lower A':'lower-a','Lower B':'lower-b','Arms & Core':'arms-core','Conditioning':'conditioning'};

// Strength multiplier for an exercise in a week: steady progress with a travel dip, recovery after breaks,
// a squat plateau, a late overhead-press decline and a flat pulldown.
function strengthAt(key, week) {
  const [, , , , base, gain, pattern] = library[key];
  let progress = week/51;
  if (pattern==='stall') progress = week<18 ? week/51 : week<33 ? 18/51 : (18+(week-33)*1.4)/51;
  let factor = 1 + gain*Math.min(progress,1.25);
  if (week>=26 && week<30) factor *= .96;
  if (week===13 || week===31) factor *= .94;
  if (week===14 || week===32) factor *= .97;
  if (pattern==='decline' && week>=40) factor *= 1 - .012*(week-39);
  return base*factor;
}

function seeded(seed) {
  let state = seed>>>0;
  return () => {
    state = (state + 0x6D2B79F5)>>>0;
    let value = Math.imul(state ^ state>>>15, 1|state);
    value ^= value + Math.imul(value ^ value>>>7, 61|value);
    return ((value ^ value>>>14)>>>0)/4294967296;
  };
}

function exerciseSets(key, sets, low, high, {week, deload, random, block}) {
  const [, , trackingType, equipment] = library[key];
  const today = strengthAt(key, week) * (1 + (random()-.5)*.05);
  const lighter = deload ? .86 : 1;
  if (trackingType==='duration') return Array.from({length:sets},(_, set)=>({type:'normal',duration_seconds:Math.round((today*lighter-set*6)/5)*5}));
  if (trackingType==='distance_duration') {
    const meters = Math.round(today*(.9+random()*.2)/50)*50;
    return [{type:'normal',distance_meters:meters,duration_seconds:Math.round(meters/(key==='rower'?4.1:2.9))}];
  }
  if (trackingType!=='weight_reps') return Array.from({length:sets},(_, set)=>({type:'normal',reps:Math.max(5,Math.round(today*lighter)-set-(random()<.3?1:0))}));
  const step = increments[equipment];
  const round = (kg)=>Math.max(step,Math.floor(kg/step)*step);
  const target = deload ? low : high;
  const weight = round(today*lighter/(1+target/30));
  const output = [];
  if (compound.has(key) && equipment!=='plate') {
    for (const [share,reps] of [[.45,10],[.7,5]]) output.push({type:'warmup',weight_kg:round(weight*share),reps});
  }
  for (let set=0; set<sets; set++) {
    const capacity = Math.floor(30*(today/weight-1)) - Math.floor(set*.45+random()*1.2);
    const reps = Math.max(Math.max(1,low-2), Math.min(high+1, deload ? low : capacity));
    const last = set===sets-1;
    output.push({type:!compound.has(key)&&last&&block==='volume'&&random()<.25?'failure':'normal',weight_kg:weight,reps});
  }
  if (block==='volume' && ['latRaise','pushdown','cableLat'].includes(key) && !deload) {
    output.push({type:'dropset',weight_kg:round(weight*.7),reps:high+3});
  }
  return output;
}

function generate(today) {
  const random = seeded(20261217);
  // The history opens on the first day of the month a year ago, so every month but the current one is complete.
  const firstDay = periodStart(today - 365, 'month');
  const firstMonday = weekStart(firstDay);
  const lead = (weekStart(today) - firstMonday)/7 - 51;   // early weeks before the 52-week story, also base training
  const sessions = [];
  for (let index=0; index<52+lead; index++) {
    const week = index - lead;
    const plan = weekPlan(week);
    for (const [routine, weekday] of plan.sessions) {
      const skip = random();
      const shift = random();
      if (!plan.deload && !plan.returning && skip<.07) continue;                                 // missed session
      const taken = new Set(plan.sessions.map(([, other])=>other));
      const day = firstMonday + index*7 + weekday + (shift<.15 && !taken.has(weekday+1) && weekday<6 ? 1 : 0);
      const morning = routine==='Lower A' && plan.block==='volume' && doubleWeeks.has(week);
      if (morning) sessions.push({week,day,routine:'Conditioning',plan,minute:5*60+30});
      sessions.push({week,day,routine,plan,minute:weekday===5?8*60+30+Math.floor(random()*60):15*60+30+Math.floor(random()*120)});
    }
  }
  sessions.sort((a,b)=>a.day-b.day||a.minute-b.minute);
  const workouts = sessions.map(({week,day,routine,plan,minute},index)=>{
    const slots = blocks[plan.block][routine];
    const exercises = slots.map(([key,sets,low,high])=>{
      const [title,primaryMuscle,trackingType] = library[key];
      const count = plan.deload ? Math.max(1,sets-1) : sets;
      return {title,primaryMuscle,trackingType,exercise_template_id:'demo-'+key,
        sets:exerciseSets(key,count,low,high,{week,deload:plan.deload,random,block:plan.block})};
    });
    const minutes = Math.round(exercises.reduce((total,{sets})=>total+sets.reduce((sum,set)=>sum+(set.type==='warmup'?1.5:set.duration_seconds>200?set.duration_seconds/60+2:2.6),0),6) + random()*8);
    const start = new Date(day*86400000 + minute*60000);
    return {id:'demo-workout-'+String(index+1).padStart(3,'0'), title:routine,
      routine_id:routine==='Hotel Gym Full Body' ? null : 'demo-routine-'+routineIds[routine],
      start_time:start.toISOString(), end_time:new Date(start.getTime()+minutes*60000).toISOString(), exercises};
  }).filter(({start_time})=>localDay(start_time)>=firstDay && localDay(start_time)<=today);
  return workouts.reverse();
}

let cached;
// Newest first, like the provider feed. Records are reused for the same day and must be treated as read-only.
export function demoWorkouts(today = localDay(new Date().toISOString())) {
  if (cached?.today !== today) cached = {today, workouts:generate(today)};
  return cached.workouts;
}

// The demo opens on the whole synthetic year (Volume & Muscle: latest 84 days). Dates chosen by the visitor win.
export function demoParams(params, today = localDay(new Date().toISOString())) {
  if (params.has('start') || params.has('days')) return params.has('exercise') ? params : new URLSearchParams([...params, ['exercise','demo-bench']]);
  const first = localDay(demoWorkouts(today).at(-1).start_time);
  const result = new URLSearchParams(params);
  // Volume & Muscle compares equal-length periods, so its demo default is the 84-day preset with a full reference.
  if (params.get('view') === 'workload') result.set('days', '84');
  else result.set('start', dateKey(first));
  if (!params.has('exercise')) result.set('exercise', 'demo-bench');
  return result;
}
