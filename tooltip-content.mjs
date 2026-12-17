import { formatVolume } from './volume-format.mjs';

export function analyticalTooltip(title,context,rows,detail,escape) {
  return `<strong>${escape(title)}</strong><span class="kpi-context">${escape(context)}</span>
<span class="kpi-metrics">${rows.map(([label,value])=>`<span><span>${escape(label)}</span><b>${escape(value)}</b></span>`).join('')}</span>${detail}`;
}

// Explorer payload: {title, context, columns, rows, summary?: [[label,value]], actions?: [{label,href,selection?}]}.
// Row cells are HTML produced on the server and must already be escaped.
export function detailAttributes(detail, escape) {
  return detail?.rows.length || detail?.actions?.length
    ? `data-detail-explorer="${escape(JSON.stringify(detail))}" aria-haspopup="dialog"` : '';
}

export function previewCount(shown, total, order = '') {
  return shown < total ? `<p>Showing ${shown} of ${total}${order ? ' · '+order : ''}.</p>` : '';
}

export const analyticsLink = (href, text, escape, selection = false) =>
  `<a class="analytics-link"${selection?' data-report-selection':''} href="${href}">${escape(text)}</a>`;

export function workoutDetail(title, context, sessions, h) {
  const { escape, metrics, workoutTitle, workoutHref, formatDate } = h;
  return { title, context, columns:['Workout date','Workout','Working sets','Volume'], rows:sessions.map((row)=>{
    const data = metrics([row]);
    const name = workoutTitle(row);
    return [formatDate(row.day),workoutHref?analyticsLink(workoutHref(row),name,escape):escape(name),
      data.sets??'—',data.volume>0?formatVolume(data.volume):'—'];
  }) };
}

// One explorer row per exercise block in a workout, with Exercise Performance drillthrough.
export function sessionBlockRows(row, h) {
  const { escape, exerciseKey, exerciseTitle, exerciseHref, working, liftVolume } = h;
  const number = new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
  return (row.exercises ?? []).map((item,index)=>{
    const sets = Array.isArray(item.sets) ? working(item) : null;
    const best = sets?.reduce((top,set)=>{
      const score = Number.isFinite(set.weight_kg)&&set.weight_kg>0 ? set.weight_kg*1e4+(set.reps??0)
        : Number.isFinite(set.reps) ? set.reps : Number.isFinite(set.duration_seconds) ? set.duration_seconds : set.distance_meters ?? -1;
      return !top||score>top.score?{set,score}:top;
    },null)?.set;
    const describe = (set)=>!set?'—':[
      Number.isFinite(set.weight_kg)&&set.weight_kg>0?number.format(set.weight_kg)+' kg':null,
      Number.isFinite(set.reps)?number.format(set.reps)+' reps':null,
      Number.isFinite(set.duration_seconds)?number.format(set.duration_seconds)+' s':null,
      Number.isFinite(set.distance_meters)?number.format(set.distance_meters)+' m':null,
    ].filter(Boolean).join(' × ')||'—';
    const title = exerciseTitle(item);
    const volume = sets ? liftVolume(item) : null;
    return [index+1,exerciseHref?analyticsLink(exerciseHref(exerciseKey(item),item),title,escape):escape(title),
      sets?sets.length:'—',describe(best),volume>0?formatVolume(volume):'—'];
  });
}
export const sessionBlockColumns = ['Position','Exercise','Working sets','Top set','Volume'];
