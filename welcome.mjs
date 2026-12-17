import { demoWorkouts } from './demo.mjs';

export const productName = 'Hevy Workout Companion';
const brand = '<a class="product-brand" href="/?welcome=1"><span aria-hidden="true">H</span>'+productName+'</a>';
export const connectForm = '<form method="post" action="/connect" data-busy="Opening Hevy…"><button class="welcome-primary" type="submit">Connect with Hevy</button></form>';
export function reportNavigation({demo = false, connected = false, available = false} = {}) {
  const action = demo
    ? connected ? '<a href="/">Return to my dashboard</a>' : available ? connectForm : ''
    : '<a href="/?demo=1">Explore Demo</a>';
  return `<header class="product-header report-product-header">${brand}<nav aria-label="Product navigation">
<a href="/?welcome=1">${demo?'Exit Demo':'Home'}</a>${action}
${demo?'<span class="demo-indicator" title="This report uses synthetic workouts">Demo Mode</span>':''}
</nav></header>`;
}
export const links = '<nav aria-label="About this app"><a href="/privacy">Privacy</a><a href="/support">Support</a><a href="/acknowledgements">Acknowledgements</a></nav>';

const information = {
  '/privacy':['Privacy and data use','<p>Connecting authorizes read-only access to the Hevy username, workouts and exercise classifications used to build your reports. This app does not write to your Hevy account.</p><p>The server keeps your connection and synchronized workout data in memory for up to eight hours. Ending the local session deletes that data immediately. To revoke access at the provider, open your Hevy account settings. The app checks ongoing authorization before returning cached reports after its brief verification window. Revocation in Hevy is detected on a subsequent check.</p><p>The demo uses generated workout records. Tooltip display preferences are saved in this browser.</p>'],
  '/support':['Connection and support','<ol><li>Connect with Hevy and approve read-only access.</li><li>Load your workouts and select a date range that includes your training.</li><li>Use Sync workouts below the report to fetch recent sessions.</li><li>Use End local session to disconnect from this app. To withdraw provider access, revoke the connection in Hevy settings.</li></ol><p>Public support details will be added before release.</p>'],
  '/acknowledgements':['Acknowledgements','<p>This independent analytics application integrates with the Hevy API. Hevy is the provider of connected workout records. The muscle map was drawn for this application.</p>'],
};

export const informationPage = (path) => information[path] && '<article class="welcome-information"><a href="/?welcome=1">← Home</a><h1>'+information[path][0]+'</h1>'+information[path][1]+links+'</article>';

export function landing({available, connected, notice}) {
  const records = demoWorkouts();
  const recent = records.slice(0,12);
  const values = Array.from({length:6}, (_, i) => records.slice(i*3,i*3+3).flatMap(w=>w.exercises.flatMap(e=>e.sets))
    .reduce((sum,set)=>sum+(set.weight_kg??0)*(set.reps??0),0)).reverse();
  const points = values.map((value,i)=>[30+i*92,155-value/Math.max(...values)*115].join(',')).join(' ');
  return `<div class="welcome"><header class="product-header">${brand}</header>
<section class="welcome-hero"><div class="welcome-copy">
<p class="welcome-eyebrow">Independent integration for Hevy</p>
<h1>See how your training is progressing.</h1>
<p>Built for lifters who log their workouts and want to see what’s changing. Compare strength at the same reps, track muscle workload, and open the sets behind each result.</p>
${notice ? '<p class="welcome-notice" role="status">'+notice+'</p>' : ''}
<div class="welcome-actions">${connected?'<a class="welcome-primary" href="/">Open dashboard</a>':available?connectForm:''}<a class="welcome-secondary" href="/?demo=1">Explore Demo</a></div>
${available?'<small>Read-only access to your Hevy data. Hevy Workout Companion is independently developed and has no official affiliation with Hevy.</small>':'<small>Register your OAuth app to enable account connections on this instance. The synthetic demo is available now.</small>'}
</div><a class="welcome-preview" href="/?demo=1" aria-label="Explore the synthetic Training Overview dashboard">
<div class="welcome-preview-heading"><strong>Training Overview</strong><span>Synthetic preview</span></div>
<div class="welcome-preview-kpis"><div>Recent workouts<b>${recent.length}</b></div><div>Routines<b>${new Set(recent.map(w=>w.routine_id)).size}</b></div><div>Working sets<b>${recent.flatMap(w=>w.exercises.flatMap(e=>e.sets)).length}</b></div></div>
<div class="welcome-preview-chart"><strong>Training volume over time</strong><small>Six recent training weeks</small><svg viewBox="0 0 520 175" role="img" aria-label="Weekly training volume trend in synthetic data">
<path d="M30 50H490M30 100H490M30 150H490" stroke="#304058" fill="none"/>
<polygon points="30,155 ${points} 490,155" fill="#659bff" opacity=".14"/>
<polyline points="${points}" stroke="#659bff" stroke-width="3" stroke-linejoin="round" fill="none"/>
</svg></div></a></section>
<section class="welcome-features" aria-label="What you can explore"><article><h2>Strength progression</h2><p>Compare comparable sets and see the workouts behind personal records.</p></article><article><h2>Muscle workload</h2><p>See how your work is distributed and how it changes between periods.</p></article><article><h2>Training habits</h2><p>Review consistency, routine changes, and individual sessions.</p></article></section>
<footer>${links}</footer></div>`;
}
