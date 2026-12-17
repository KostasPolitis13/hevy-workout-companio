const number = new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
const previewLimit = 5;
const countLabel = (count) => `${count} new personal ${count===1?'record':'records'}`;
const kg = (value) => number.format(value)+' kg';
const increase = ({best,previous}) => best-previous;
const percent = (record) => 100*increase(record)/record.previous;
const signed = (value,suffix) => '+'+number.format(value)+suffix;

function node(tag,text,className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

const columns = [
  ['Exercise', 'title', (record) => record.title, 'exerciseUrl'],
  ['Primary muscle', 'muscle', (record) => record.muscle],
  ['Record date', 'day', (record) => record.date, 'workoutUrl'],
  ['Set load', 'load', (record) => kg(record.load)],
  ['Reps', 'reps', (record) => number.format(record.reps)],
  ['Previous e1RM', 'previous', (record) => kg(record.previous)],
  ['New e1RM', 'best', (record) => kg(record.best)],
  ['Gain (kg)', increase, (record) => signed(increase(record),' kg')],
  ['Gain (%)', percent, (record) => signed(percent(record),'%')],
];

function recordTable(records,preview) {
  const table = node('table');
  const headings = table.createTHead().insertRow();
  const visible = preview ? columns.filter((_,index)=>index!==1) : columns;
  for (const [label] of visible) {
    const heading = node('th',label);
    heading.scope = 'col';
    headings.append(heading);
  }
  const body = table.createTBody();
  for (const record of records) {
    const row = body.insertRow();
    for (const [,key,format,url] of visible) {
      const cell = row.insertCell();
      if (typeof key==='function') cell.className = 'record-gain';
      if (url && !preview) {
        const link = node('a',format(record));
        link.href = record[url];
        if (url==='workoutUrl') link.title = 'Open workout from '+record.date;
        cell.append(link);
      } else cell.textContent = format(record);
    }
  }
  return table;
}

function preview(point) {
  const content = document.createDocumentFragment();
  const shown = Math.min(previewLimit,point.focus);
  content.append(node('strong',point.period),node('p',countLabel(point.focus)+' · Estimated 1RM'),
    recordTable(point.records.slice(0,previewLimit),true),
    ...(shown<point.focus?[node('p',`Showing ${shown} of ${point.focus} · newest records first.`)]:[]),
    node('p','Select the bar to view every record and open its exercise or workout.'));
  return content;
}

function explore(button,point) {
  const dialog = node('dialog',null,'records-explorer');
  dialog.setAttribute('aria-labelledby','records-explorer-title');
  const title = node('h2','Personal Records Explorer');
  title.id = 'records-explorer-title';
  const close = node('button','Close');
  close.type = 'button';
  close.addEventListener('click',()=>dialog.close());
  const heading = node('header');
  heading.append(title,close);
  const gains = point.records.map(percent).sort((a,b)=>a-b);
  const middle = Math.floor(gains.length/2);
  const median = gains.length%2 ? gains[middle] : (gains[middle-1]+gains[middle])/2;
  const exerciseCount = new Set(point.records.map(({exerciseUrl})=>exerciseUrl)).size;
  const search = node('input');
  search.type = 'search';
  search.id = 'records-search';
  const sort = node('select');
  sort.id = 'records-sort';
  for (const [index,[label]] of columns.entries()) {
    const option = node('option',label);
    option.value = index;
    sort.append(option);
  }
  sort.value = '2';
  const direction = node('select');
  direction.id = 'records-direction';
  direction.append(new Option('Descending','desc'),new Option('Ascending','asc'));
  const controls = node('div',null,'records-controls');
  for (const [label,control] of [['Find exercise or muscle',search],['Sort by',sort],['Direction',direction]]) {
    const field = node('label',label);
    field.append(control);
    controls.append(field);
  }
  const status = node('p',null,'muted');
  status.setAttribute('role','status');
  const viewport = node('div',null,'records-table');
  viewport.tabIndex = 0;
  viewport.setAttribute('aria-label','Personal records table');
  const render = () => {
    const query = search.value.trim().toLowerCase();
    const key = columns[sort.value][1];
    const value = typeof key==='function' ? key : (record)=>record[key];
    const rows = point.records.filter(({title,muscle})=>title.toLowerCase().includes(query)||muscle.toLowerCase().includes(query));
    rows.sort((a,b)=>{
      const left = value(a), right = value(b);
      const diff = typeof left==='number' ? left-right : left.localeCompare(right);
      return direction.value==='asc'?diff:-diff;
    });
    status.textContent = `${rows.length} of ${point.focus} records`;
    viewport.replaceChildren(rows.length?recordTable(rows,false):node('p','No records match your search.'));
  };
  search.addEventListener('input',render);
  sort.addEventListener('change',render);
  direction.addEventListener('change',render);
  dialog.append(heading,node('p',`${point.period} · ${point.routine} · ${point.muscle}`),
    node('p',`${countLabel(point.focus)} · ${exerciseCount} distinct ${exerciseCount===1?'exercise':'exercises'} · Largest gain ${signed(gains.at(-1),'%')} · Median gain ${signed(median,'%')}`,'record-gain'),
    node('p','e1RM means estimated one-rep max. Select a record date to open its workout.','muted'),
    controls,status,viewport);
  dialog.addEventListener('close',()=>{
    dialog.remove();
    button.focus({preventScroll:true});
  });
  render();
  document.body.append(dialog);
  dialog.showModal();
}

export function bindRecordBars(canvas,points,{show,hide,dismiss}) {
  for (const button of canvas.parentElement.querySelectorAll('.record-bar')) {
    const point = points[Number(button.dataset.recordIndex)];
    const inspect = (delay)=>{
      if (!document.querySelector('.records-explorer[open]')) show(button,
        point.period+' · '+countLabel(point.focus),()=>preview(point),button.getBoundingClientRect(),'records-preview',delay);
    };
    button.addEventListener('pointerenter',(event)=>{
      if (event.pointerType==='mouse') inspect(true);
    });
    button.addEventListener('pointerleave',dismiss);
    button.addEventListener('focus',()=>{
      if (button.matches(':focus-visible')) inspect(false);
    });
    button.addEventListener('blur',hide);
    button.addEventListener('keydown',(event)=>{
      if (event.key==='Escape') hide();
    });
    button.addEventListener('click',()=>{ hide(); explore(button,point); });
  }
}
