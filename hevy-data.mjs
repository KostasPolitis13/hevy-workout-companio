// Largest page size the Hevy API documents for each collection; fewer pages means fewer rate-limited requests.
const pageSizes = { workouts: 10, exercise_templates: 100 };

export async function fetchHevyCollection(resource, key, getToken, { optional = false, request = fetch } = {}) {
  const entries = new Map();
  let pageCount = 1;
  for (let page = 1; page <= pageCount; page++) {
    const url = new URL(resource, 'https://api.hevyapp.com/v1/');
    url.search = new URLSearchParams({ page, pageSize: pageSizes[resource] ?? 10 });
    const response = await request(url, {
      headers: { Authorization: `Bearer ${await getToken()}` },
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    if (optional && response.status === 403) return [];
    if (response.status === 429) throw Object.assign(new Error('Hevy rate limit'), { status: 429 });
    if (!response.ok) throw Object.assign(new Error('Hevy data request failed'),{
      status:response.status,authorizationLost:[401,403].includes(response.status),
    });
    const data = await response.json();
    if (!Array.isArray(data[key]) || !Number.isSafeInteger(data.page_count) || data.page_count < 0 ||
      data[key].some((item) => typeof item?.id !== 'string' || !item.id)) {
      throw new Error('Invalid Hevy collection response');
    }
    // Keep the first occurrence when a new record shifts a later page.
    for (const item of data[key]) if (!entries.has(item.id)) entries.set(item.id, item);
    pageCount = Math.max(page, data.page_count);
  }
  return [...entries.values()];
}

export function exerciseCatalog(templates) {
  return Object.fromEntries(templates.map(({ id, primary_muscle_group, type }) =>
    [id, { muscle: primary_muscle_group, type }]));
}

export function analyticsWorkouts(workouts) {
  const records = (items, project) => Array.isArray(items) && items.every((item)=>item && typeof item === 'object' && !Array.isArray(item))
    ? items.map(project) : undefined;
  return workouts.map(({id,title,routine_id,start_time,end_time,exercises})=>({
    id,title,routine_id,start_time,end_time,
    exercises:records(exercises,({exercise_template_id,title,primaryMuscle,trackingType,sets})=>({
      exercise_template_id,title,primaryMuscle,trackingType,
      sets:records(sets,({type,weight_kg,reps,duration_seconds,distance_meters})=>({
        type,weight_kg,reps,duration_seconds,distance_meters,
      })),
    })),
  }));
}
