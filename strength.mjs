import { strengthSet, strengthWorkouts } from './workout-model.mjs';

const working = new Set(['normal','dropset','failure']);
const order = (a,b) => a.time-b.time || String(a.id).localeCompare(String(b.id));

function eligible({loadKg,repetitions,kind,durationSeconds,distanceMeters,trackingType}) {
  return trackingType==='weight_reps' && working.has(kind) && Number.isFinite(loadKg) && loadKg>0
    && Number.isInteger(repetitions) && repetitions>0 && !(durationSeconds>0) && !(distanceMeters>0);
}

function estimate(set) {
  if (!eligible(set) || set.repetitions>10) return null;
  const {loadKg,repetitions}=set;
  return loadKg*(repetitions===1?1:1+repetitions/30);
}

export const estimateOneRepMax = (set,trackingType) => estimate(strengthSet(set,trackingType));

function collect(workouts) {
  const exercises=new Map();
  for (const {id,startedAt,exercises:items} of workouts) {
    const time=Date.parse(startedAt);
    if (!id || !Number.isFinite(time)) continue;
    for (const {id:key,title,primaryMuscle,identified,sets} of items) {
      if (!key) continue;
      const exercise=exercises.get(key)??{key,title,records:new Map(),byReps:new Map(),eligibleIds:new Set(),workoutIds:new Set()};
      exercises.set(key,exercise);
      exercise.workoutIds.add(id);
      if (!identified) continue;
      for (const set of sets) {
        if (!eligible(set)) continue;
        const session={id,time,startedAt,load:set.loadKg,reps:set.repetitions,primaryMuscle};
        const matches=exercise.byReps.get(set.repetitions)??new Map();
        exercise.byReps.set(set.repetitions,matches);
        exercise.eligibleIds.add(id);
        if (set.loadKg>(matches.get(id)?.load??0)) matches.set(id,session);
        const score=estimate(set);
        if (score==null) continue;
        const best=exercise.records.get(id);
        if (!best || score>best.score || (score===best.score&&set.repetitions<best.reps)) {
          exercise.records.set(id,{...session,score});
        }
      }
    }
  }
  return exercises;
}

export function analyzeStrength(history, focus) {
  const lifetime=collect(history);
  const selected=collect(focus);
  const records=[];
  const ranking=[...selected.values()].map(({key,title,byReps,eligibleIds,workoutIds,records:inRangeRecords})=>{
    let baseline=null;
    for (const session of [...(lifetime.get(key)?.records.values()??[])].sort(order)) {
      if (baseline && session.score<=baseline.score+1e-8) continue;
      if (baseline && inRangeRecords.has(session.id)) {
        records.push({key,title,...session,previousScore:baseline.score});
      }
      baseline=session;
    }
    const candidates=[...byReps].map(([reps,matches])=>{
      const sessions=[...matches.values()].sort(order);
      return {reps,sessions,span:sessions.at(-1).time-sessions[0].time};
    }).sort((a,b)=>b.sessions.length-a.sessions.length||b.span-a.span||a.reps-b.reps);
    const comparison=candidates[0];
    const sessions=comparison?.sessions??[];
    const first=sessions[0]??null;
    const latest=sessions.length>=2?sessions.at(-1):null;
    const periodBest=sessions.reduce((best,session)=>!best||session.load>best.load?session:best,null);
    const progression=latest?{kg:latest.load-first.load,ratio:(latest.load-first.load)/first.load}:null;
    return {key,title,sessions,totalSessions:workoutIds.size,eligibleSessions:eligibleIds.size,reps:comparison?.reps??null,first,latest,periodBest,
      progression};
  });
  ranking.sort((a,b)=>(b.progression?.ratio??-Infinity)-(a.progression?.ratio??-Infinity)||a.title.localeCompare(b.title));
  const comparisons=ranking.filter(({progression})=>progression!==null);
  return {ranking,comparisons,records,benchmarked:ranking.filter(({eligibleSessions})=>eligibleSessions>0).length,
    comparable:comparisons.length,improved:comparisons.filter(({progression})=>progression.kg>0).length};
}

export function strengthAnalysis(workouts,focus,exerciseKey,exerciseTitle) {
  return analyzeStrength(strengthWorkouts(workouts,exerciseKey,exerciseTitle),strengthWorkouts(focus,exerciseKey,exerciseTitle));
}
