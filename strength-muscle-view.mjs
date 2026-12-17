import { formatDate, localDay } from './dates.mjs';
import { analyticsLink, detailAttributes, previewCount } from './tooltip-content.mjs';
import { majorMuscleGroup, majorMuscleGroups } from './muscle-view.mjs';

export const muscleProgressionTitle = 'Strength Progression by Muscle Group';
export const muscleProgressionMethod = 'Each exercise compares its first and latest qualifying loads at the same reps within the selected dates. The group value is the median of those percentage changes. It summarizes exercise performance and does not directly measure isolated muscle strength or muscle growth.';
const decimal = new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
const change = new Intl.NumberFormat('en-GB',{style:'percent',maximumFractionDigits:1,signDisplay:'exceptZero'});
const signed = new Intl.NumberFormat('en-GB',{maximumFractionDigits:2,signDisplay:'exceptZero'});
const median = (values) => {
  const sorted = [...values].sort((a,b)=>a-b);
  const middle = Math.floor(sorted.length/2);
  return sorted.length%2 ? sorted[middle] : (sorted[middle-1]+sorted[middle])/2;
};

export function muscleProgressionGroups(comparisons) {
  const buckets = new Map(majorMuscleGroups.map(([name])=>[name,[]]));
  const unmapped = [];
  for (const exercise of comparisons) {
    const name = majorMuscleGroup(exercise.latest.primaryMuscle);
    (buckets.get(name) ?? unmapped).push(exercise);
  }
  const groups = [...buckets].map(([name,exercises])=>{
    const ordered = [...exercises].sort((a,b)=>b.progression.ratio-a.progression.ratio || a.title.localeCompare(b.title));
    const improved = ordered.filter(({progression})=>progression.kg>0).length;
    const declined = ordered.filter(({progression})=>progression.kg<0).length;
    const count = ordered.length;
    return {name,ordered,count,improved,declined,stable:count-improved-declined,
      ratio:count?median(ordered.map(({progression})=>progression.ratio)):null,
      loadChange:count?median(ordered.map(({progression})=>progression.kg)):null};
  }).sort((a,b)=>(b.ratio??-Infinity)-(a.ratio??-Infinity) || a.name.localeCompare(b.name));
  return {groups,unmapped};
}

export function muscleProgressionView(comparisons,{start,end,muscle,escape,exerciseHref,sessionHref}) {
  const exerciseCell = (entry)=>exerciseHref&&entry.key?analyticsLink(exerciseHref(entry.key),entry.title,escape):escape(entry.title);
  const dateCell = (session)=>{
    const label = formatDate(localDay(session.startedAt));
    const href = sessionHref?.(session);
    return href?analyticsLink(href,label,escape):label;
  };
  const {groups,unmapped} = muscleProgressionGroups(comparisons);
  const selected = majorMuscleGroup(muscle);
  const period = start===end?formatDate(start):formatDate(start)+' – '+formatDate(end);
  const scale = Math.max(.01,...groups.map(({ratio})=>Math.abs(ratio??0)));
  const context = muscle
    ? selected ? `Primary muscle highlights ${selected}. Values include all six groups.` : 'The selected primary muscle has no major-group mapping.'
    : '';
  return `<div class="muscle-progression">${groups.map(({name,ordered,count,improved,stable,declined,ratio,loadChange})=>{
    const value = ratio==null?'Insufficient data':change.format(ratio);
    const direction = ratio==null?'missing':ratio<0?'negative':ratio>0?'positive':'neutral';
    const detail = {title:name+' · Exercise progression',
      context:`${period} · Median progression ${value} · ${improved} improved · ${stable} stable · ${declined} declined`,
      columns:['Exercise','First date','First load','Latest date','Latest load','Reps','Change'],
      rows:ordered.map((entry)=>[exerciseCell(entry),dateCell(entry.first),decimal.format(entry.first.load)+' kg',
        dateCell(entry.latest),decimal.format(entry.latest.load)+' kg',entry.reps,change.format(entry.progression.ratio)])};
    const table = (entries)=>`<table><thead><tr>${['Exercise','First load','Latest load','Reps','Change'].map((head)=>`<th scope="col">${head}</th>`).join('')}</tr></thead>
      <tbody>${entries.map((entry)=>`<tr><td>${escape(entry.title)}</td><td>${decimal.format(entry.first.load)} kg</td><td>${decimal.format(entry.latest.load)} kg</td>
      <td>${entry.reps}</td><td>${change.format(entry.progression.ratio)}</td></tr>`).join('')}</tbody></table>`;
    return `<div class="muscle-progression-item">
      <button type="button" class="muscle-progression-row ${direction}" ${selected===name?'data-highlight':''} ${detailAttributes(detail,escape)} data-chart-tooltip data-compact-tooltip="${escape(name+' · '+(ratio==null?value:value+' median progression')+' · '+count+' comparable '+(count===1?'exercise':'exercises'))}" aria-describedby="muscle-progression-${name}">
        <span>${name}</span><span class="muscle-progression-track" aria-hidden="true"><i style="--share:${50*Math.abs(ratio??0)/scale}%"></i></span><strong>${value}</strong>
      </button>
      <div hidden id="muscle-progression-${name}" class="muscle-progression-tooltip">
        <strong>${name}</strong><p>${period} · ${count} comparable ${count===1?'exercise':'exercises'}</p>
        ${count?`<dl><div><dt>Median progression</dt><dd>${value}</dd></div><div><dt>Improved</dt><dd>${improved} (${Math.round(100*improved/count)}%)</dd></div>
          <div><dt>Stable</dt><dd>${stable}</dd></div><div><dt>Declined</dt><dd>${declined}</dd></div>
          <div><dt>Median load change</dt><dd>${signed.format(loadChange)} kg</dd></div></dl>
          <p>Highest exercise changes</p>
          ${table(ordered.slice(0,3))}
          ${previewCount(3,count,'largest percentage changes first')}<p>Select this group to view all comparable exercises.</p>`:'<p>Insufficient data · no exercises with two qualifying sessions at the same reps.</p>'}
        <p>Median exercise change from first to latest comparable load at the same reps.</p>
        ${context?`<p>${context}</p>`:''}
      </div></div>`;
  }).join('')}
  ${unmapped.length?`<p class="muscle-progression-note">${unmapped.length} comparable ${unmapped.length===1?'exercise has':'exercises have'} no major-group mapping.</p>`:''}
  </div>`;
}
