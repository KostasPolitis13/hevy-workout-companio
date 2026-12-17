// Translate the app's workout representation into the strength engine's contract.
export function strengthSet(set, trackingType) {
  return {
    loadKg:set.weight_kg, repetitions:set.reps, kind:set.type,
    durationSeconds:set.duration_seconds, distanceMeters:set.distance_meters, trackingType,
  };
}

export function strengthWorkouts(workouts, exerciseKey, exerciseTitle) {
  return workouts.map((workout) => ({
    id:workout.id,
    startedAt:workout.start_time,
    exercises:(workout.exercises ?? []).map((exercise) => ({
      id:exerciseKey(exercise),
      title:exerciseTitle(exercise),
      primaryMuscle:exercise.primaryMuscle || 'unclassified',
      identified:Boolean(exercise.exercise_template_id),
      sets:(exercise.sets ?? []).map((set) => strengthSet(set, exercise.trackingType)),
    })),
  }));
}
