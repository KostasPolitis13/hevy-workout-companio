export const TRAINING_TIME_ZONE = 'Europe/Athens';
export const DAY_MS = 86400000;
export const DATE_GRAINS = ['year','quarter','month','week','day'];

const localKey = new Intl.DateTimeFormat('sv-SE',{
  timeZone:TRAINING_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit',
});
const english = (options) => new Intl.DateTimeFormat('en-GB',{...options,timeZone:'UTC'});
const dayLabel = english({day:'2-digit',month:'short',year:'numeric'});
const monthLabel = english({month:'short',year:'numeric'});
const longMonthLabel = english({month:'long',year:'numeric'});
const monthName = english({month:'long'});
const abbreviateSeptember = (value) => value.replace(/\bSept\b/g,'Sep');

export const dateKey = (day) => new Date(day*DAY_MS).toISOString().slice(0,10);
export const localDay = (timestamp) => Number.isFinite(Date.parse(timestamp)) ? Date.parse(localKey.format(new Date(timestamp)))/DAY_MS : NaN;
export const weekStart = (day) => day-((day+3)%7+7)%7;
export const periodStart = (day,grain) => {
  if(grain==='day')return day;
  if(grain==='week')return weekStart(day);
  const date=new Date(day*DAY_MS);
  const month=date.getUTCMonth();
  return Date.UTC(date.getUTCFullYear(),grain==='year'?0:grain==='quarter'?month-month%3:month,1)/DAY_MS;
};
export const nextPeriod = (day,grain) => {
  if(grain==='day'||grain==='week')return day+(grain==='week'?7:1);
  const date=new Date(day*DAY_MS);
  return Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+(grain==='year'?12:grain==='quarter'?3:1),1)/DAY_MS;
};

// Date keys represent a calendar day. Full timestamps use the report's training zone.
export function formatDate(value, grain='day') {
  const day=typeof value==='number'?value:typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)
    ? Date.parse(value)/DAY_MS : localDay(value);
  if(!Number.isFinite(day))return '—';
  const date=new Date(day*DAY_MS);
  if(grain==='year')return String(date.getUTCFullYear());
  if(grain==='quarter')return `Q${Math.floor(date.getUTCMonth()/3)+1} ${date.getUTCFullYear()}`;
  if(grain==='month')return abbreviateSeptember(monthLabel.format(date));
  if(grain==='long-month')return longMonthLabel.format(date);
  return abbreviateSeptember(dayLabel.format(date));
}

// Names a span of whole calendar months, e.g. "October – December 2026" or "December 2025 – February 2026".
export function formatMonthRange(first,last) {
  const [from,to]=[first,last].map((day)=>new Date(day*DAY_MS));
  if(from.getUTCFullYear()===to.getUTCFullYear()&&from.getUTCMonth()===to.getUTCMonth())return longMonthLabel.format(from);
  return (from.getUTCFullYear()===to.getUTCFullYear()?monthName.format(from):longMonthLabel.format(from))+' – '+longMonthLabel.format(to);
}

export function chartDate(label,grain) {
  return typeof label==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(label) ? formatDate(label,grain) : label;
}
