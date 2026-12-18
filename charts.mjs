import { chartDate, formatDate } from './dates.mjs';
import { bindRecordBars } from './records-chart.mjs';
import { formatVolume } from './volume-format.mjs';
import { axisFormatter, fitTicks } from './axis-scale.mjs';
import { chartHasDetail, detailState, enabledDetailCount, readDetailPreferences, saveDetailPreferences, toggleDetail } from './tooltip-preferences.mjs';

const format = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
const instances = new WeakMap();
const palette = { focus: '#4dd8c7', reference: '#89aaff', grid: '#344764', text: '#c4d2e8' };

function exerciseAxis(min,max,discrete) {
  const padding = min===max ? (discrete?1:Math.max(max*.015,.01)) : (max-min)*.08;
  const floor = Math.max(0,min-padding);
  const ceiling = max+padding;
  const rawStep = (ceiling-floor)/4;
  const magnitude = 10**Math.floor(Math.log10(rawStep));
  const step = Math.max(discrete?1:0,[1,2,2.5,5,10].map((n)=>n*magnitude)
    .find((n)=>n>=rawStep&&(!discrete||Number.isInteger(n))) ?? magnitude*10);
  const low = Math.floor(floor/step)*step;
  const count = Math.max(1,Math.ceil(ceiling/step)-Math.round(low/step));
  return {low,high:low+count*step,values:Array.from({length:count+1},(_,i)=>low+i*step),
    format:new Intl.NumberFormat('en',{maximumFractionDigits:Math.max(0,Math.ceil(-Math.log10(step))+1)})};
}

function draw(canvas) {
  const { points, mode, unit, presentation, volume } = JSON.parse(canvas.dataset.chart);
  const records = presentation === 'records-columns';
  const compact = presentation === 'history-area';
  const area = presentation === 'monthly-area' || compact;
  const sessions = ['exercise-sessions','routine-evolution','session-comparison'].includes(presentation);
  const dateAxis = sessions && Number.isFinite(points[0]?.day);
  const habitsWeeks = presentation === 'habits-weeks';
  const habitsWeekdays = presentation === 'habits-weekdays';
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  ctx.font = presentation ? '12px "Segoe UI", sans-serif' : '12px system-ui';
  const values = points.flatMap(({ focus, reference }) => [focus, reference]).filter(Number.isFinite);
  if (!values.length && !points.some(({tooltip})=>tooltip)) return;
  if (!values.length) values.push(0);
  const maximum = Math.max(...values);
  const minimum = mode === 'line' ? Math.min(...values) : 0;
  const range = maximum - minimum || Math.max(maximum * .1, 1);
  const axis = sessions ? exerciseAxis(minimum,maximum,['reps','sets','exercises'].includes(unit.trim())) : null;
  const top = presentation ? 8 : 14;
  const bottom = height - (compact ? 5 : habitsWeeks ? 26 : sessions ? 42 : presentation ? 20 : 33);
  // Value axes use shared 1-2-5 steps fitted to the plot height (about 26 px per label); percentages keep 20-point steps.
  const floor = area ? Math.max(0, minimum - range * .06) : minimum;
  const integer = !volume && values.every(Number.isInteger);
  const fitted = fitTicks({min:floor,max:presentation?maximum*1.06:maximum,length:bottom-top,labelSize:()=>12,gap:14,
    maxTarget:6,integer});
  const tick = habitsWeekdays ? 20 : fitted.step;
  const low = axis?.low ?? (area ? floor : Math.floor(minimum / tick) * tick);
  const high = axis?.high ?? (
    presentation ? Math.max(maximum * 1.06, low + tick) : Math.max(Math.ceil(maximum / tick) * tick, low + tick));
  // Large counts and volumes use compact labels (1.5K, 15K); exact values stay in tooltips and explorers.
  const compactLabel = habitsWeekdays || axis ? null : axisFormatter(high, volume ? 10000 : 1000);
  const axisLabel = (value) => (axis ? axis.format.format(value) : habitsWeekdays ? format.format(value)
    : high >= (volume ? 10000 : 1000) ? compactLabel(value) : volume&&unit.trim()==='kg' ? formatVolume(value,'') : format.format(value))
    + (area ? unit : habitsWeekdays ? '%' : '');
  const firstTick = Math.ceil(low/tick)*tick;
  const ticks = axis?.values ?? Array.from({length:Math.max(0,1+Math.floor((high-firstTick)/tick+1e-8))},(_,i)=>+(firstTick+i*tick).toPrecision(12));
  const widestTick = Math.max(...ticks.map((value)=>ctx.measureText(axisLabel(value)).width));
  const left = presentation ? Math.max(area ? 36 : 24,widestTick+9) : Math.max(34, widestTick + 13);
  const right = width - (presentation ? 1 : 12);
  const y = (value) => bottom - ((value - low) / (high - low)) * (bottom - top);
  const cell = (right - left) / points.length;
  const daySpan = dateAxis ? points.at(-1).day-points[0].day : 0;
  const dateInset = dateAxis ? Math.max(...[points[0],points.at(-1)]
    .map(({day})=>ctx.measureText(formatDate(day)).width/2+4)) : 0;
  const x = (index) => dateAxis
    ? daySpan ? left+dateInset+(right-left-2*dateInset)*(points[index].day-points[0].day)/daySpan : (left+right)/2
    : left + cell * (index + .5);
  const hit = [];
  ctx.textAlign = 'right';
  for (const value of ticks) {
    const lineY = y(value);
    ctx.fillStyle = palette.text;
    ctx.fillText(axisLabel(value), left - 8, lineY + 4);
    ctx.fillStyle = presentation ? '#29384f' : palette.grid;
    ctx.fillRect(left, Math.round(lineY), right - left, 1);
  }
  ctx.textAlign = 'center';
  const acrossYears = habitsWeeks && points[0]?.label.slice(0,4)!==points.at(-1)?.label.slice(0,4);
  const labelStep = Math.max(1, Math.ceil((habitsWeeks ? (acrossYears?76:49) : habitsWeekdays ? 22 : sessions ? 24 : presentation ? 63 : 51) / cell));
  const grouped = points.some(({ reference }) => Number.isFinite(reference));
  const barWidth = Math.min(presentation === 'records-columns' ? 72 : presentation ? 46 : 20, cell * (grouped ? .3 : .48));
  if (area) {
    let segment = [];
    const fill = () => {
      if (!segment.length) return;
      ctx.beginPath();
      ctx.moveTo(segment[0][0], bottom);
      for (const point of segment) ctx.lineTo(...point);
      ctx.lineTo(segment.at(-1)[0], bottom);
      ctx.closePath();
      ctx.fillStyle = '#659bff18';
      ctx.fill();
      segment = [];
    };
    points.forEach(({ focus }, index) => {
      if (Number.isFinite(focus)) segment.push([x(index), y(focus)]);
      else fill();
    });
    fill();
  }
  let previous = null;
  let lastDateLabel = -Infinity;
  let lastWeekLabel = -Infinity;
  points.forEach((point, index) => {
    const center = x(index);
    if (!compact && (dateAxis ? center-lastDateLabel>=83 : index % labelStep === 0)) {
      ctx.fillStyle = palette.text;
      if (habitsWeeks) {
        ctx.save();
        ctx.font = '10px "Segoe UI", sans-serif';
        const label = formatDate(point.label).slice(0,acrossYears?11:6);
        const inset = ctx.measureText(label).width/2+2;
        const position = Math.max(left+inset,Math.min(center,right-inset));
        // Skip a label that would collide with the previous one after edge clamping.
        if (position-inset >= lastWeekLabel+6) {
          ctx.fillText(label,position,bottom+15);
          lastWeekLabel = position+inset;
        }
        ctx.restore();
      } else {
        const label = dateAxis ? formatDate(point.day) : sessions ? String(index + 1) : chartDate(point.label,point.grain);
        ctx.fillText(label,center,height-(sessions?20:5));
        lastDateLabel = center;
      }
    }
    if (mode === 'line') {
      if (!Number.isFinite(point.focus)) {
        previous = null;
        if (sessions && point.tooltip) hit.push({...point,x:center,y:bottom});
        return;
      }
      const current = [center, y(point.focus)];
      if (previous) {
        ctx.strokeStyle = area || sessions || habitsWeeks ? '#659bff' : palette.focus;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(...previous);
        ctx.lineTo(...current);
        ctx.stroke();
      }
      if ((!area && !habitsWeeks && (!sessions || points.length<=36)) || points.length === 1) {
        ctx.fillStyle = area || sessions || habitsWeeks ? '#659bff' : palette.focus;
        ctx.beginPath();
        ctx.arc(...current, area ? 2 : 4, 0, Math.PI * 2);
        ctx.fill();
      }
      previous = current;
    } else {
      const drawBar = (value, mid, color) => {
        if (!Number.isFinite(value)) return;
        ctx.fillStyle = color;
        ctx.fillRect(mid - barWidth / 2, y(value), barWidth, y(low) - y(value));
      };
      drawBar(point.focus, center - (grouped ? barWidth * .6 : 0), records ? '#659bff' : palette.focus);
      drawBar(point.reference, center + barWidth * .6, palette.reference);
    }
    hit.push({ ...point, x:center, y:y(point.focus??low) });
  });
  if (records) for (const button of canvas.parentElement.querySelectorAll('.record-bar')) {
    const index = Number(button.dataset.recordIndex);
    const height = Math.max(12,bottom-y(points[index].focus));
    const width = Math.min(cell,Math.max(barWidth,22));
    Object.assign(button.style,{left:(x(index)-width/2)+'px',top:(bottom-height)+'px',width:width+'px',height:height+'px'});
    button.hidden = false;
  }
  if (sessions) {
    for (const point of hit.filter(({latest,periodBest})=>latest||periodBest)) {
      ctx.beginPath();
      ctx.arc(point.x,point.y,4,0,Math.PI*2);
      ctx.fillStyle = point.latest ? palette.focus : '#659bff';
      ctx.fill();
      if (point.periodBest) {
        ctx.beginPath();
        ctx.arc(point.x,point.y,6,0,Math.PI*2);
        ctx.strokeStyle = '#e9bd73';
        ctx.stroke();
      }
    }
    ctx.fillStyle = palette.text;
    ctx.fillText(dateAxis?'Workout date':'Session number', (left + right) / 2, height - 6);
  }
  instances.set(canvas, { hit, unit });
}

// Server-rendered bar charts start from a desktop scale; refit it to the measured axis width so labels never overlap.
const measure = document.createElement('canvas').getContext('2d');
function fitBarAxis(axis) {
  const scope = axis.closest('[data-axis-scope]');
  const length = axis.clientWidth;
  if (!scope || !length) return;
  measure.font = getComputedStyle(axis).font;
  const label = (ticks) => axisFormatter(ticks.high);
  const ticks = fitTicks({max:Number(axis.dataset.axisMax),length,integer:axis.hasAttribute('data-axis-integer'),gap:10,
    labelSize:(value,scale)=>measure.measureText(label(scale)(value)).width});
  scope.style.setProperty('--axis-high',ticks.high);
  scope.style.setProperty('--step',100*ticks.step/ticks.high+'%');
  axis.replaceChildren(...ticks.values.map((value)=>{
    const span = document.createElement('span');
    span.style.left = 100*value/ticks.high+'%';
    span.textContent = label(ticks)(value);
    return span;
  }));
}

// Module scope keeps the observer alive for the page's lifetime.
const axisObserver = new ResizeObserver((entries) => {
  for (const { target } of entries) fitBarAxis(target);
});

function bindCharts(root) {
  syncDetailControls();
  bindChartTooltips(root);
  for (const axis of root.querySelectorAll('[data-adaptive-axis]')) axisObserver.observe(axis);
  const observer = new ResizeObserver((entries) => {
    for (const { target } of entries) draw(target);
  });
  for (const canvas of root.querySelectorAll('canvas[data-chart]')) {
    observer.observe(canvas);
    if (canvas.parentElement.classList.contains('records-chart')) {
      bindRecordBars(canvas,JSON.parse(canvas.dataset.chart).points,{show:showDataTooltip,hide:hideChartTooltip,dismiss:dismissChartTooltip});
      continue;
    }
    const config = JSON.parse(canvas.dataset.chart);
    const status = canvas.parentElement.querySelector('.chart-status');
    const explorable = config.points.some((point)=>(point.explorer?.rows.length||point.explorer?.actions?.length));
    canvas.classList.toggle('chart-explorable',explorable);
    // Hover shows the summary; selecting a point opens its complete detail explorer.
    const inspectDetails = (point)=>{
      if ((point?.explorer?.rows.length||point?.explorer?.actions?.length)) openDetailExplorer(point.explorer,canvas);
    };
    const idle = status.textContent;
    let selected = -1;
    let inspected;
    const show = (point, unit,delay=false) => {
      const value = (n) => Number.isFinite(n) ? config.volume&&unit.trim()==='kg' ? formatVolume(n) : `${format.format(n)}${unit}` : 'Unavailable';
      const reference = point.referenceDate ? ` · Reference ${chartDate(point.referenceDate,point.grain)}: ${value(point.reference)}` : '';
      const standard = `${chartDate(point.label,point.grain)}: ${value(point.focus)}${point.detail ? ' · '+point.detail : ''}${reference}`;
      status.textContent = standard;
      status.dataset.active = 'true';
      if (point.tooltip && (inspected!==point || !activeChartTooltip)) {
        inspected = point;
        const bounds = canvas.getBoundingClientRect();
        const left = bounds.left+point.x, top = bounds.top+point.y;
        showDataTooltip(canvas,standard,()=>{
          const template = document.createElement('template');
          template.innerHTML = point.tooltip;
          return template.content;
        },{left,right:left,top,bottom:top},'overview-tooltip',delay);
      }
    };
    const nearestPoint = (event) => {
      const { hit, unit } = instances.get(canvas) ?? { hit: [] };
      const bounds = canvas.getBoundingClientRect();
      const position = event.clientX-bounds.left;
      const metric = (point)=>Math.abs(point.x-position);
      const vertical = (point)=>Math.abs(point.y-(event.clientY-bounds.top));
      const nearest = hit.reduce((best, point) => !best || metric(point)<metric(best)
        || (point.x===best.x && vertical(point)<vertical(best)) ? point : best, null);
      return {nearest,unit};
    };
    const inspect = (event) => {
      const {nearest,unit}=nearestPoint(event);
      if (nearest) show(nearest, unit,event.type==='pointermove' && event.pointerType==='mouse');
    };
    canvas.addEventListener('pointermove', inspect);
    canvas.addEventListener('pointerdown', inspect);
    if (explorable) canvas.addEventListener('click',(event)=>inspectDetails(nearestPoint(event).nearest));
    const reset = (linger=false) => {
      status.textContent = idle;
      delete status.dataset.active;
      if (inspected) (linger?dismissChartTooltip:hideChartTooltip)();
      inspected = undefined;
    };
    canvas.addEventListener('pointerleave', (event)=>{ if (event.pointerType!=='touch') reset(true); });
    canvas.addEventListener('blur', ()=>reset());
    canvas.addEventListener('keydown', (event) => {
      if (event.key==='Escape') reset();
      if (event.key==='Enter' && (inspected?.explorer?.rows.length||inspected?.explorer?.actions?.length)) {
        event.preventDefault();
        inspectDetails(inspected);
      }
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      const { hit, unit } = instances.get(canvas) ?? { hit: [] };
      if (!hit.length) return;
      event.preventDefault();
      selected = Math.max(0, Math.min(hit.length - 1, selected + (event.key === 'ArrowRight' ? 1 : -1)));
      show(hit[selected], unit);
    });
  }
  return observer;
}

let activeChartTooltip;
let pinnedChartTooltip;
let activationTimer;
let dismissalTimer;
let detailPreferences = readDetailPreferences();

function syncDetailControls() {
  for (const control of document.querySelectorAll('[data-detail-toggle]')) {
    const id = control.dataset.detailToggle;
    const label = control.querySelector('[data-detail-state]');
    if (id) {
      const enabled = chartHasDetail(detailPreferences,id);
      control.setAttribute('aria-pressed',String(enabled));
      label.textContent = enabled?'On':'Off';
    } else {
      const state = detailState(detailPreferences);
      const count = enabledDetailCount(detailPreferences);
      control.setAttribute('aria-checked',state);
      label.textContent = {true:'On',false:'Off',mixed:`Custom · ${count} ${count===1?'chart':'charts'} enabled`}[state];
    }
  }
}

function hideChartTooltip() {
  clearTimeout(activationTimer);
  clearTimeout(dismissalTimer);
  activeChartTooltip?.remove();
  activeChartTooltip = undefined;
  pinnedChartTooltip = undefined;
}

function dismissChartTooltip() {
  clearTimeout(activationTimer);
  if (activeChartTooltip?.matches('.tooltip-scrollable,.tooltip-interactive')) {
    dismissalTimer = setTimeout(hideChartTooltip,260);
  } else hideChartTooltip();
}

function showDataTooltip(trigger,standard,details,anchor,style,delay) {
  const id = trigger.closest('[data-detail-chart]')?.dataset.detailChart;
  const enabled = id && chartHasDetail(detailPreferences,id);
  if (!enabled || delay) showChartTooltip(document.createTextNode(standard),anchor,'compact-chart-tooltip');
  if (!enabled) return;
  if (delay) activationTimer = setTimeout(()=>showChartTooltip(details(),anchor,style),380);
  else showChartTooltip(details(),anchor,style);
}

function showChartTooltip(source,anchor,style) {
  hideChartTooltip();
  const bubble = document.createElement('div');
  bubble.className = 'record-tooltip '+style;
  bubble.setAttribute('aria-hidden','true');
  if (source.nodeType===Node.TEXT_NODE) bubble.append(source);
  else bubble.append(...Array.from(source.childNodes,child=>child.cloneNode(true)));
  document.body.append(bubble);
  activeChartTooltip = bubble;
  const {width,height} = bubble.getBoundingClientRect();
  if (bubble.scrollHeight>bubble.clientHeight) bubble.classList.add('tooltip-scrollable');
  if (bubble.querySelector('a[href]')) {
    bubble.classList.add('tooltip-interactive');
    bubble.removeAttribute('aria-hidden');
    bubble.addEventListener('focusout',(event)=>{ if (!bubble.contains(event.relatedTarget)) hideChartTooltip(); });
  }
  if (bubble.matches('.tooltip-scrollable,.tooltip-interactive')) {
    bubble.addEventListener('pointerenter',()=>clearTimeout(dismissalTimer));
    bubble.addEventListener('pointerleave',dismissChartTooltip);
    bubble.addEventListener('keydown',({key})=>{ if (key==='Escape') hideChartTooltip(); });
  }
  const left = anchor.left>=width+16 ? anchor.left-width-8 : anchor.right+8;
  const top = left===anchor.right+8 && left+width>window.innerWidth-8
    ? (anchor.top>=height+8 ? anchor.top-height-8 : anchor.bottom+8) : anchor.top;
  bubble.style.left = Math.max(8,Math.min(left,window.innerWidth-width-8))+'px';
  bubble.style.top = Math.max(8,Math.min(top,window.innerHeight-height-8))+'px';
}

function openDetailExplorer({title,context,columns,rows,summary=[],actions=[]},returnFocus=document.activeElement) {
  hideChartTooltip();
  const dialog = document.createElement('dialog');
  dialog.className = 'records-explorer detail-explorer';
  dialog.setAttribute('aria-labelledby','detail-explorer-title');
  dialog.innerHTML = '<header><h2 id="detail-explorer-title"></h2><button type="button" autofocus>Close</button></header><p data-context></p><dl class="explorer-summary" hidden></dl><p class="explorer-actions" hidden></p><div class="table-wrap" tabindex="0"><table><thead></thead><tbody></tbody></table></div><div class="records-controls"><button type="button" data-prev>Previous</button><span aria-live="polite"></span><button type="button" data-next>Next</button></div>';
  dialog.querySelector('h2').textContent = title;
  dialog.querySelector('[data-context]').textContent = context;
  dialog.querySelector('header button').onclick = ()=>dialog.close();
  const list = dialog.querySelector('.explorer-summary');
  for (const [label,value] of summary) {
    const item = document.createElement('div');
    const term = document.createElement('dt');
    const detail = document.createElement('dd');
    term.textContent = label;
    detail.textContent = value;
    item.append(term,detail);
    list.append(item);
  }
  list.hidden = !summary.length;
  const links = dialog.querySelector('.explorer-actions');
  for (const {label,href,selection,note} of actions) {
    const link = document.createElement('a');
    link.className = 'analytics-link';
    link.href = href;
    link.textContent = label;
    if (selection) link.dataset.reportSelection = '';
    links.append(link);
    if (note) {
      const small = document.createElement('small');
      small.textContent = note;
      links.append(small);
    }
  }
  links.hidden = !actions.length;
  const header = dialog.querySelector('thead').insertRow();
  for (const column of columns) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = column;
    header.append(cell);
  }
  const body = dialog.querySelector('tbody');
  const prev = dialog.querySelector('[data-prev]');
  const next = dialog.querySelector('[data-next]');
  const pageSize = 30;
  let start = 0;
  const render = ()=>{
    body.replaceChildren();
    const end = Math.min(start+pageSize,rows.length);
    for (const row of rows.slice(start,end)) {
      const tr = body.insertRow();
      for (const value of row) tr.insertCell().innerHTML = value;
    }
    if (!rows.length) {
      const cell = body.insertRow().insertCell();
      cell.colSpan = columns.length || 1;
      cell.textContent = 'No detailed records are available.';
    }
    dialog.querySelector('[aria-live]').textContent = rows.length ? `Showing ${start+1}–${end} of ${rows.length} records` : '';
    prev.disabled = start===0;
    next.disabled = end===rows.length;
    dialog.querySelector('.records-controls').hidden = rows.length<=pageSize;
    dialog.querySelector('.table-wrap').scrollTop = 0;
  };
  prev.onclick = ()=>{start-=pageSize;render();};
  next.onclick = ()=>{start+=pageSize;render();};
  // Workout selections on Workout History update the report in place, like the workout table.
  dialog.addEventListener('click',(event)=>{
    const link = event.target.closest('a[data-report-selection]');
    if (!link || !shell || event.button!==0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    dialog.close();
    void updateReport(new URL(link.href),true);
  });
  dialog.addEventListener('close',()=>{
    dialog.remove();
    if (returnFocus?.isConnected) returnFocus.focus({preventScroll:true});
  },{once:true});
  render();
  document.body.append(dialog);
  dialog.showModal();
}

function bindChartTooltips(root) {
  for (const button of root.querySelectorAll('[data-chart-tooltip]')) {
    const show = (delay=false,openLinks=false) => {
      const source = document.getElementById(button.getAttribute('aria-describedby'));
      if (!source && button.dataset.compactTooltip) {
        showChartTooltip(document.createTextNode(button.dataset.compactTooltip),button.getBoundingClientRect(),'compact-chart-tooltip');
        return;
      }
      if (!source) return;
      const style = source.hasAttribute('data-kpi-content') ? 'kpi-tooltip'
        : source.hasAttribute('data-volume-tooltip') || source.hasAttribute('data-analytical-tooltip') || button.classList.contains('overview-muscle-row') ? 'overview-tooltip' : 'muscle-tooltip';
      const anchor = button.getBoundingClientRect();
      if (openLinks && source.querySelector('a[href]')) showChartTooltip(source,anchor,style);
      else if (button.dataset.compactTooltip) showDataTooltip(button,button.dataset.compactTooltip,()=>source,anchor,style,delay);
      else showChartTooltip(source,anchor,style);
    };
    button.addEventListener('pointerenter',({pointerType})=>{ if (pointerType==='mouse') show(true); });
    button.addEventListener('pointerleave',()=>{ if (pinnedChartTooltip!==button) dismissChartTooltip(); });
    button.addEventListener('focus',()=>{ if (button.matches(':focus-visible')) show(); });
    button.addEventListener('blur',(event)=>{ if (!activeChartTooltip?.contains(event.relatedTarget)) hideChartTooltip(); });
    const toggle = ()=>{
      if (button.dataset.detailExplorer) {
        openDetailExplorer(JSON.parse(button.dataset.detailExplorer),button);
        return;
      }
      if (pinnedChartTooltip===button) hideChartTooltip();
      else { show(false,true); pinnedChartTooltip = button; }
    };
    button.addEventListener('click',toggle);
    button.addEventListener('keydown',(event)=>{
      if (event.key==='Escape') hideChartTooltip();
      const link = event.key==='Tab' && !event.shiftKey && activeChartTooltip?.querySelector('a[href]');
      if (link) {
        event.preventDefault();
        clearTimeout(dismissalTimer);
        link.focus({preventScroll:true});
      }
      if (!button.matches('button,a[href]') && ['Enter',' '].includes(event.key)) {
        event.preventDefault();
        toggle();
      }
    });
  }
}

let observer = bindCharts(document);
window.addEventListener('scroll',(event)=>{ if (event.target!==activeChartTooltip) hideChartTooltip(); },true);
window.addEventListener('resize',hideChartTooltip);
document.addEventListener('pointerdown',(event)=>{
  if (!event.target.closest('canvas[data-chart],[data-chart-tooltip],.record-tooltip')) hideChartTooltip();
});
document.addEventListener('click',(event)=>{
  const control = event.target.closest('[data-detail-toggle]');
  if (!control) return;
  detailPreferences = toggleDetail(detailPreferences,control.dataset.detailToggle);
  saveDetailPreferences(detailPreferences);
  hideChartTooltip();
  syncDetailControls();
});
window.addEventListener('storage',()=>{
  detailPreferences = readDetailPreferences();
  hideChartTooltip();
  syncDetailControls();
});
let pending;
const form = document.querySelector('.pbi-canvas');
const shell = form?.closest('.pbi-shell');
const filterStatus = document.querySelector('.report-filter-status');
// Scroll highlighted categories into view inside their own visual, without moving the page.
function revealHighlightedMuscle() {
  for (const row of form?.querySelectorAll('.overview-muscle-row[data-highlight="selected"],.muscle-compare tr[data-context-selected],.muscle-frequency span[data-context-selected],.habits-routine[data-context-selected]') ?? []) {
    const list = row.closest('.overview-muscle-rows,.muscle-comparison-scroll,.table-wrap,.habits-routine-scroll');
    if (!list) continue;
    const viewport = list.getBoundingClientRect();
    const bounds = row.getBoundingClientRect();
    if (bounds.top < viewport.top) list.scrollTop += bounds.top-viewport.top;
    else if (bounds.bottom > viewport.bottom) list.scrollTop += bounds.bottom-viewport.bottom;
  }
}

revealHighlightedMuscle();
// Training calendar: page through the selected dates three months at a time. Only the visible window changes;
// filters and the URL stay as they are. The window survives other filter changes but resets when the dates change.
let calendarView = { range:'', offset:0 };
function showCalendarWindow(nav, offset) {
  const visual = nav.closest('[data-report-result]') ?? nav.parentElement;
  const windows = [...visual.querySelectorAll('[data-calendar-window]')];
  if (!windows.length) return;
  offset = Math.max(0, Math.min(windows.length-1, offset));
  calendarView = { range:nav.dataset.calendarRange, offset };
  windows.forEach((item, index) => { item.hidden = index !== offset; });
  nav.querySelector('[data-calendar-label]').textContent = windows[offset].dataset.label;
  nav.querySelector('[data-calendar-step="1"]').disabled = offset >= windows.length-1;
  nav.querySelector('[data-calendar-step="-1"]').disabled = offset === 0;
  nav.querySelector('[data-calendar-latest]').disabled = offset === 0;
}
function bindCalendar(root) {
  const nav = root?.querySelector('[data-calendar-nav]');
  if (nav) showCalendarWindow(nav, nav.dataset.calendarRange === calendarView.range ? calendarView.offset : 0);
}
document.addEventListener('click', (event) => {
  const control = event.target.closest('[data-calendar-step],[data-calendar-latest]');
  if (!control || control.disabled) return;
  const nav = control.closest('[data-calendar-nav]');
  hideChartTooltip();
  showCalendarWindow(nav, control.hasAttribute('data-calendar-latest') ? 0 : calendarView.offset + Number(control.dataset.calendarStep));
  if (control.disabled) nav.querySelector('[data-calendar-step]:not(:disabled)')?.focus();
});
bindCalendar(document);
let rankingQuery = '';
let rankingOrder = 'change';

function updateRanking() {
  const ranking = form?.querySelector('.strength-ranking');
  if (!ranking) return;
  ranking.querySelector('[data-strength-search]').value = rankingQuery;
  ranking.querySelector('[data-strength-sort]').value = rankingOrder;
  const body = ranking.querySelector('tbody');
  if (!body) return;
  const rows = [...body.rows];
  const name = (row) => row.cells[0].querySelector('a')?.textContent ?? row.cells[0].textContent;
  const value = (row,key) => Number(row.querySelector('[data-'+key+']')?.dataset[key] ?? -Infinity);
  const key = rankingOrder === 'sessions' ? 'count' : rankingOrder === 'kilograms' ? 'kilograms' : 'change';
  rows.sort((a,b)=>(rankingOrder === 'name' ? 0 : value(b,key)-value(a,key)) || name(a).localeCompare(name(b)));
  let matches = 0;
  for (const row of rows) {
    row.hidden = !name(row).toLocaleLowerCase().includes(rankingQuery.trim().toLocaleLowerCase());
    if (!row.hidden) matches++;
    body.append(row);
  }
  ranking.querySelector('[data-strength-empty]').hidden = matches>0;
}

async function updateReport(url, recordHistory) {
  hideChartTooltip();
  pending?.abort();
  const request = new AbortController();
  pending = request;
  shell.setAttribute('aria-busy','true');
  filterStatus.hidden = true;
  try {
    const response = await fetch(url, { signal:request.signal });
    if (!response.ok) throw new Error('Filter request failed');
    const html = await response.text();
    if (pending !== request) return;
    const next = new DOMParser().parseFromString(html, 'text/html').querySelector('.pbi-canvas');
    if (!next || next.elements.namedItem('view').value !== form.elements.namedItem('view').value) {
      location.assign(url);
      return;
    }
    const { scrollLeft, scrollTop } = shell;
    const viewport = [window.scrollX, window.scrollY];
    for (const updated of next.elements) {
      if (!updated.name) continue;
      const current = form.elements.namedItem(updated.name);
      if (!current) continue;
      const value = updated.value;
      if (current.tagName === 'SELECT') {
        const options = [...current.options].map((option) => option.value);
        const replacements = [...updated.options].map((option) => option.value);
        if (options.length !== replacements.length || options.some((value, index) => value !== replacements[index])) {
          current.replaceChildren(...Array.from(updated.options,(option)=>option.cloneNode(true)));
        }
      }
      if (current.type === 'date') current.max = updated.max;
      current.value = value;
      if (updated.name === 'exercise' && current.tagName === 'SELECT') url.searchParams.set('exercise', value);
    }
    updateEndDateMinimum();
    const updatedLinks = next.querySelectorAll('.pbi-action a');
    form.querySelectorAll('.pbi-action a').forEach((link,index) => {
      if (updatedLinks[index]) {
        link.setAttribute('href', updatedLinks[index].getAttribute('href'));
        if(updatedLinks[index].hasAttribute('aria-disabled'))link.setAttribute('aria-disabled','true');
        else link.removeAttribute('aria-disabled');
      }
    });
    observer.disconnect();
    const updatedVisuals = next.querySelectorAll('[data-report-result]');
    form.querySelectorAll('[data-report-result]').forEach((visual,index) => {
      if (!updatedVisuals[index]) return;
      const scrollers = '.table-wrap,.history-detail,.routine-rotation,.overview-muscle-rows,.habits-routine-scroll';
      const offsets = [...visual.querySelectorAll(scrollers)].map(({scrollLeft,scrollTop})=>[scrollLeft,scrollTop]);
      visual.hidden = updatedVisuals[index].hidden;
      visual.replaceChildren(...updatedVisuals[index].childNodes);
      visual.querySelectorAll(scrollers).forEach((item,position)=>{
        if (offsets[position]) [item.scrollLeft,item.scrollTop]=offsets[position];
      });
    });
    observer = bindCharts(form);
    bindCalendar(form);
    revealHighlightedMuscle();
    updateRanking();
    shell.scrollLeft = scrollLeft;
    shell.scrollTop = scrollTop;
    window.scrollTo(...viewport);
    if (recordHistory && url.href !== location.href) history.pushState(null, '', url);
  } catch (error) {
    if (pending === request && error.name !== 'AbortError') {
      filterStatus.textContent = 'The filters could not be updated. Try changing the selection again.';
      filterStatus.hidden = false;
    }
  } finally {
    if (pending === request) {
      pending = undefined;
      shell.removeAttribute('aria-busy');
    }
  }
}

// Searchable slicers: typing filters a popup list. The analytical filter changes only when an option is chosen.
function bindSlicerSearch(root) {
  for (const input of root.querySelectorAll('[data-slicer-search]')) {
    if (input.dataset.bound) continue;
    input.dataset.bound = 'true';
    const field = input.closest('[data-slicer-field]');
    const select = field.querySelector('select');
    const status = field.querySelector('.slicer-no-results');
    const popup = document.createElement('ul');
    popup.className = 'slicer-results';
    popup.id = select.id+'-results';
    popup.setAttribute('role','listbox');
    popup.setAttribute('aria-label',input.getAttribute('aria-label'));
    popup.hidden = true;
    document.body.append(popup);
    input.setAttribute('role','combobox');
    input.setAttribute('aria-autocomplete','list');
    input.setAttribute('aria-expanded','false');
    input.setAttribute('aria-controls',popup.id);
    let matches = [];
    let active = -1;
    const place = ()=>{
      const bounds = field.getBoundingClientRect();
      popup.style.left = Math.max(8,Math.min(bounds.left,window.innerWidth-Math.max(bounds.width,240)-8))+'px';
      popup.style.top = bounds.bottom+4+'px';
      popup.style.width = Math.max(bounds.width,240)+'px';
      popup.style.maxHeight = Math.max(120,Math.min(320,window.innerHeight-bounds.bottom-16))+'px';
    };
    const close = ()=>{
      popup.hidden = true;
      input.setAttribute('aria-expanded','false');
      input.removeAttribute('aria-activedescendant');
    };
    const highlight = (index)=>{
      active = index;
      popup.querySelectorAll('[role="option"]').forEach((item,position)=>item.classList.toggle('active',position===index));
      const item = popup.children[index];
      if (item) {
        input.setAttribute('aria-activedescendant',item.id);
        item.scrollIntoView({block:'nearest'});
      } else input.removeAttribute('aria-activedescendant');
    };
    const choose = (option)=>{
      close();
      input.value = '';
      status.textContent = '';
      if (!option || option.value===select.value) return;
      select.value = option.value;
      select.dispatchEvent(new Event('change',{bubbles:true}));
    };
    const render = ()=>{
      const query = input.value.trim().toLocaleLowerCase();
      if (!query) {
        close();
        status.textContent = '';
        return;
      }
      matches = [...select.options].filter((option)=>option.text.toLocaleLowerCase().includes(query));
      popup.replaceChildren(...matches.map((option,index)=>{
        const item = document.createElement('li');
        item.id = popup.id+'-'+index;
        item.setAttribute('role','option');
        item.setAttribute('aria-selected',String(option.selected));
        item.title = option.text;
        item.textContent = option.text;
        item.addEventListener('pointerdown',(event)=>event.preventDefault());
        item.addEventListener('click',()=>choose(option));
        return item;
      }));
      status.textContent = matches.length ? matches.length+(matches.length===1?' matching option':' matching options') : 'No matching options';
      if (!matches.length) {
        const empty = document.createElement('li');
        empty.className = 'slicer-empty';
        empty.textContent = 'No matching options';
        popup.replaceChildren(empty);
      }
      place();
      popup.hidden = false;
      input.setAttribute('aria-expanded','true');
      highlight(matches.length?0:-1);
    };
    input.addEventListener('input',render);
    input.addEventListener('focus',()=>{ if (input.value.trim()) render(); });
    input.addEventListener('blur',()=>setTimeout(close,120));
    input.addEventListener('keydown',(event)=>{
      if (event.key==='Enter') {
        event.preventDefault();
        if (!popup.hidden && matches[active]) choose(matches[active]);
      } else if (event.key==='Escape') {
        if (!popup.hidden) close();
        else { input.value=''; status.textContent=''; }
      } else if (['ArrowDown','ArrowUp'].includes(event.key)) {
        event.preventDefault();
        if (popup.hidden) render();
        if (matches.length) highlight((active+(event.key==='ArrowDown'?1:-1)+matches.length)%matches.length);
      } else if (event.key==='Home'||event.key==='End') {
        if (!popup.hidden && matches.length) { event.preventDefault(); highlight(event.key==='Home'?0:matches.length-1); }
      }
    });
    window.addEventListener('resize',()=>{ if (!popup.hidden) place(); });
    window.addEventListener('scroll',(event)=>{ if (!popup.hidden && event.target!==popup) place(); },true);
  }
}
bindSlicerSearch(document);

function updateEndDateMinimum(adjustEnd = false) {
  const start = form?.elements.namedItem('start');
  const end = form?.elements.namedItem('end');
  if (!start || !end) return;
  end.min = start.value;
  if (adjustEnd && start.value && end.validity.rangeUnderflow) end.value = start.value;
}

if (shell) {
  const startDate = form.elements.namedItem('start');
  startDate?.addEventListener('input',()=>updateEndDateMinimum());
  startDate?.addEventListener('change',()=>updateEndDateMinimum(true));
  form.addEventListener('input', (event) => {
    if (!event.target.matches('[data-strength-search]')) return;
    rankingQuery = event.target.value;
    updateRanking();
  });
  form.addEventListener('change', (event) => {
    if (event.target.matches('[data-strength-sort]')) {
      rankingOrder = event.target.value;
      updateRanking();
    } else if (event.target.matches('.pbi-slicer select,[data-date-grain],.exercise-chart-options select,.report-visual-control select')) form.requestSubmit();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const start = form.elements.namedItem('start');
    const end = form.elements.namedItem('end');
    if (start?.value && end?.value && start.value > end.value) {
      filterStatus.textContent = 'Start date must be on or before the end date.';
      filterStatus.hidden = false;
      return;
    }
    const url = new URL(form.action);
    url.search = new URLSearchParams(new FormData(form));
    void updateReport(url, true);
  });
  form.addEventListener('click', (event) => {
    if (event.target.closest('a[aria-disabled="true"]')) { event.preventDefault(); return; }
    const clear = event.target.closest('a[data-clear-slicers],a[data-report-selection]')
      ?? event.target.closest('tbody tr')?.querySelector('a[data-report-selection]');
    if (!clear || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void updateReport(new URL(clear.href), true);
  });
  window.addEventListener('popstate', () => void updateReport(new URL(location.href), false));
}
