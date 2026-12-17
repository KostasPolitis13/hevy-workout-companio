import { dateKey, localDay } from './dates.mjs';

const training = [
  ['Upper Push', [['Bench Press','chest',65],['Shoulder Press','shoulders',25],['Cable Pushdown','triceps',20]]],
  ['Lower Body', [['Back Squat','quadriceps',80],['Romanian Deadlift','hamstrings',70],['Standing Calf Raise','calves',55],['Plank','abdominals',0,'duration']],[['Hip Thrust','glutes',75]]],
  ['Upper Pull', [['Lat Pulldown','lats',50],['Cable Row','upper_back',45],['Dumbbell Curl','biceps',12.5]],[['Dumbbell Shrug','traps',22.5]]],
];

export function demoWorkouts(today = localDay(new Date().toISOString())) {
  return Array.from({length:135}, (_, index) => {
    const week = Math.floor(index / 3);
    const routine = index % 3;
    const [title, base, optional = []] = training[routine];
    const day = today - week * 7 - routine * 2 - (week % 7 === 5 ? 1 : 0);
    const exercises = [...base, ...(week % 3 ? optional : [])].map(([name, primaryMuscle, load, trackingType = 'weight_reps'], position) => ({
      title:name, primaryMuscle, trackingType,
      exercise_template_id:'demo-'+name.toLowerCase().replaceAll(' ','-'),
      sets:Array.from({length:3}, (_, set) => ({
        type:'normal',
        ...(trackingType === 'duration' ? {duration_seconds:35+set*5+(44-week)} :
          {weight_kg:load + Math.floor((44-week)/5)*2.5 - (set===2 ? 2.5 : 0), reps:8+((week+position+set)%3)*2}),
      })),
    }));
    return {id:'demo-workout-'+index, title, routine_id:'demo-routine-'+routine, exercises,
      start_time:dateKey(day)+'T15:00:00Z', end_time:dateKey(day)+'T15:'+(43+index%16)+':00Z'};
  });
}
