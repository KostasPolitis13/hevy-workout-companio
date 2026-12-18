import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { dashboard } from './dashboard.mjs';
import { appConfig, hevySessions } from './hevy-auth.mjs';

import { demoParams, demoWorkouts } from './demo.mjs';
import { connectForm, informationPage, landing, links, productName, reportNavigation } from './welcome.mjs';

const welcomeCss = await readFile(new URL('./welcome.css',import.meta.url),'utf8');
const browserScripts = new Map(await Promise.all(['onboarding.mjs','charts.mjs','dates.mjs','records-chart.mjs','tooltip-preferences.mjs','volume-format.mjs','axis-scale.mjs'].map(async (name)=>
  ['/'+name,await readFile(new URL('./'+name,import.meta.url))])));
function page(response, content, status = 200, welcome = false) {
  response.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  response.end(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${productName}</title>
<style>
body { background:#10141b; color:#e7edf5; font:1rem system-ui; margin:0; }
main { max-width:76rem; padding:2rem clamp(1rem,4vw,3rem); margin:auto; }
h1 { font-size:1.15rem; line-height:1.1; color:#aabedb; }
a { color:#8ee9dc; } p { line-height:1.55; } code { overflow-wrap:anywhere; }
ul { padding:0; list-style:none; } li { border-top:1px solid #374151; padding:1rem 0; }
small { display:block; color:#b2bfce; margin-top:.4rem; }
nav { display:flex; gap:1.25rem; margin:1.5rem 0; }
button { font:inherit; cursor:pointer; padding:.55rem .85rem; border:0; border-radius:.4rem; }
.dashboard-title { display:flex; align-items:end; justify-content:space-between; gap:1rem; flex-wrap:wrap; margin-top:2rem; }
.dashboard-title p { margin:0; color:#aabedb; }
.dashboard-title h2 { font-size:clamp(2rem,5vw,3.3rem); margin:.15rem 0 0; letter-spacing:-.045em; }
.actions,.tabs,.filters { display:flex; flex-wrap:wrap; gap:.65rem; }
.actions button { color:#e7edf5; background:#22304a; }
.tabs { border-bottom:1px solid #33425e; }
.tabs a { padding:.65rem .8rem; color:#c2d1e8; text-decoration:none; border-bottom:3px solid transparent; }
.tabs a[aria-current] { border-color:#4dd8c7; color:#fff; }
.filters { align-items:end; gap:1rem; }
.filters label { display:grid; gap:.35rem; color:#d5e0ef; font-size:.86rem; min-width:0; }
.filters select,.filters input { background:#19233a; color:#eef4fc; border:1px solid #415376; padding:.55rem; border-radius:.4rem; font:inherit; max-width:100%; min-height:2.4rem; box-sizing:border-box; color-scheme:dark; }
.filters button { background:#659bff; color:#101726; font-weight:700; }
.period,.muted { color:#aac0df; font-size:.9rem; }
.cards,.panels { display:grid; gap:1rem; grid-template-columns:repeat(auto-fit,minmax(min(100%, 12rem),1fr)); margin:1.2rem 0; }
.panels { grid-template-columns:repeat(auto-fit,minmax(min(100%, 23rem),1fr)); }
.card,.panel { background:#182237; border:1px solid #304362; border-radius:.8rem; padding:1.15rem; min-width:0; }
.panel { margin-bottom:1rem; }
.panel h2,.card h2 { font-size:1rem; margin:0 0 .75rem; }
.card h2 { color:#bdd0ec; }
.card > strong { font-size:1.85rem; font-variant-numeric:tabular-nums; }
.bars li { display:grid; grid-template-columns:minmax(5rem,1fr) minmax(3rem,2fr) auto; gap:.55rem; align-items:center; font-size:.85rem; }
meter { width:100%; height:.8rem; }
meter::-webkit-meter-bar { background:#273754; border:0; }
meter::-webkit-meter-optimum-value { background:#4dd8c7; }
.table-wrap { overflow:auto; }
table { width:100%; border-collapse:collapse; text-align:center; font-variant-numeric:tabular-nums; font-size:.9rem; }
th,td { border-bottom:1px solid #324361; padding:.65rem .45rem; }
th { color:#c8daf4; }
.session { border-top:1px solid #324361; padding:.7rem 0; }
summary { cursor:pointer; line-height:1.5; }
.heatmap { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:.4rem; max-width:32rem; }
.tile { text-align:center; background:#27344e; border-radius:.35rem; padding:.4rem .1rem; }
.tile small { margin:0; color:inherit; }
.tile[data-level="1"] { background:#235a68; }
.tile[data-level="2"] { background:#277d80; }
.tile[data-level="3"] { background:#4dd8c7; color:#10202a; }
.chart { margin:0; }
.chart canvas { display:block; width:100%; height:245px; cursor:crosshair; border-radius:.35rem; }
.chart canvas:focus-visible { outline:2px solid #89aaff; outline-offset:3px; }
.records-chart { position:relative; }
.records-chart canvas { cursor:default; }
.record-bar { position:absolute; padding:0; border-radius:3px; background:transparent; }
.record-bar:is(:hover,:focus-visible) { outline:2px solid #89aaff; background:#fff2; }
.record-tooltip,.records-explorer { color:#e7edf7; background:#131d2d; border:1px solid #415675; border-radius:12px; box-shadow:0 12px 34px #0008; }
.record-tooltip { position:fixed; z-index:20; padding:10px 12px; max-width:calc(100vw - 16px); max-height:calc(100vh - 16px); box-sizing:border-box; overflow:hidden; pointer-events:none; font-size:.78rem; }
.record-tooltip.tooltip-scrollable { pointer-events:auto; overflow:auto; overscroll-behavior:contain; }
.record-tooltip.tooltip-interactive { pointer-events:auto; }
.compact-chart-tooltip { padding:5px 8px; border-radius:5px; max-width:min(330px,calc(100vw - 16px)); }
.record-tooltip.records-preview { max-width:min(780px,calc(100vw - 16px)); }
.pbi-title { container-type:inline-size; }
.report-preferences { display:flex; align-items:center; gap:8px; margin-top:8px; }
.report-detail-control,.chart-detail-control { display:inline-flex; align-items:center; justify-content:center; gap:6px; min-height:27px; padding:2px 8px; border:1px solid #384d69; border-radius:999px; background:#18273c; color:#d5e2f5; font-size:11px; line-height:1.2; white-space:nowrap; }
.report-detail-control { min-height:29px; font-size:12px; }
.report-detail-help { color:#a0b1c9; font-size:11px; }
@container (max-width:455px) {
  .report-detail-help { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
}
.report-detail-control [data-detail-state],.chart-detail-control [data-detail-state] { color:#afc0d7; font-weight:700; }
.chart-detail-control [data-detail-state] { border-left:1px solid #405572; padding-left:6px; }
.report-detail-control[aria-checked="true"],.chart-detail-control[aria-pressed="true"] { background:#173137; border-color:#327875; }
.report-detail-control[aria-checked="true"] [data-detail-state],.chart-detail-control[aria-pressed="true"] [data-detail-state] { color:#57dfce; }
.report-detail-control[aria-checked="mixed"] { background:#262542; border-color:#635382; }
.report-detail-control[aria-checked="mixed"] [data-detail-state] { color:#d3bcfa; }
.detail-switch { position:relative; flex:none; width:25px; height:13px; border-radius:999px; background:#526783; }
.detail-switch::before { content:''; position:absolute; inset:2px auto 2px 2px; width:9px; border-radius:50%; background:#eef4fc; }
[aria-checked="true"] .detail-switch { background:#3a9d92; }
[aria-checked="true"] .detail-switch::before { left:14px; }
[aria-checked="mixed"] .detail-switch { background:#79649d; }
[aria-checked="mixed"] .detail-switch::before { left:8px; top:5px; bottom:5px; border-radius:1px; }
.hover-icon { position:relative; flex:none; width:12px; height:9px; border:1px solid currentColor; border-radius:3px; margin-bottom:2px; }
.hover-icon::after { content:''; position:absolute; bottom:-3px; left:2px; width:3px; height:3px; border-left:1px solid currentColor; border-bottom:1px solid currentColor; background:inherit; transform:skewY(-35deg); }
.chart-detail-control:focus-visible,.report-detail-control:focus-visible { outline:2px solid #659bff; outline-offset:2px; }
.chart-detail-control:hover,.report-detail-control:hover { border-color:#8aa7cd; }
.chart-header { display:flex; flex-wrap:wrap; align-items:center; gap:4px 10px; }
.chart-header h3 { flex:1 1 150px; }
.chart-header-controls { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:4px 9px; margin-left:auto; }
@media (pointer:coarse) {
  .report-detail-control,.chart-detail-control { min-height:32px; }
}
.record-tooltip p,.records-explorer p { margin:.4rem 0 .65rem; }
.record-tooltip table,.records-explorer table { width:100%; border-collapse:collapse; }
.record-tooltip :is(th,td),.records-explorer :is(th,td) { text-align:right; padding:.35rem .5rem; border-bottom:1px solid #29384f; }
.record-tooltip :is(th,td):first-child,.records-explorer :is(th,td):nth-child(-n+2) { text-align:left; overflow-wrap:anywhere; }
.record-tooltip :is(th,td):not(:first-child),.records-explorer :is(th,td):nth-child(n+3) { white-space:nowrap; }
.record-tooltip strong,.record-gain { color:#f1c782; }
.records-explorer { width:min(1120px,calc(100% - 32px)); max-width:none; max-height:calc(100% - 32px); padding:16px; }
.records-explorer::backdrop { background:#070b14b8; }
.records-explorer header,.records-controls { display:flex; flex-wrap:wrap; gap:.75rem; align-items:center; }
.records-explorer header { justify-content:space-between; }
.records-explorer h2 { margin:0; }
.records-explorer > .table-wrap { max-height:60vh; }
.records-explorer > .table-wrap th { position:sticky; top:0; background:#1b2a40; }
.records-explorer > .records-controls { margin-top:.75rem; }
.records-explorer .table-wrap :is(th,td),.record-tooltip.overview-tooltip :is(th,td) { white-space:normal; overflow-wrap:anywhere; }
.records-explorer a,a.analytics-link { color:#bcd8ff; text-decoration:underline; text-decoration-color:#bcd8ff88; text-underline-offset:2px; cursor:pointer; }
.records-explorer a:hover,a.analytics-link:hover { color:#8ee9dc; text-decoration-color:currentColor; }
.records-explorer a:focus-visible,a.analytics-link:focus-visible { outline:2px solid #8ee9dc; outline-offset:2px; border-radius:2px; }
.explorer-summary { display:grid; grid-template-columns:repeat(auto-fill,minmax(190px,1fr)); gap:4px 16px; margin:.2rem 0 .75rem; }
.explorer-summary[hidden],.explorer-actions[hidden],.records-controls[hidden] { display:none; }
.explorer-summary div { display:flex; justify-content:space-between; gap:10px; padding:4px 0; border-bottom:1px solid #29384f; font-size:13px; }
.explorer-summary dt { color:#a0b1c9; }
.explorer-summary dd { margin:0; font-weight:650; text-align:right; overflow-wrap:anywhere; }
.explorer-actions { display:flex; flex-wrap:wrap; gap:.35rem 1rem; align-items:baseline; }
.explorer-actions small { color:#a0b1c9; }
.slicer-field { display:grid; gap:7px; flex:1; min-width:0; align-content:start; }
.pbi-slicer .slicer-head { display:flex; align-items:center; gap:8px; min-width:0; }
.pbi-slicer .slicer-head label { display:block; flex:0 0 auto; max-width:72%; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.pbi-slicer .slicer-head .slicer-search { flex:1 1 44px; min-width:44px; min-height:20px; padding:1px 6px; font-size:11px; font-weight:400; background:#0d1321; border-color:#405572; }
.pbi-slicer .slicer-search::placeholder { color:#7f91aa; }
.slicer-no-results { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
.slicer-results { position:fixed; z-index:1000; margin:0; padding:4px; list-style:none; overflow:auto; box-sizing:border-box; background:#131d2d; color:#e7edf7; border:1px solid #415675; border-radius:8px; box-shadow:0 12px 34px #0008; font:13px/1.35 "Segoe UI",system-ui,sans-serif; }
.slicer-results li { padding:5px 8px; border-radius:5px; overflow-wrap:anywhere; }
.slicer-results [role="option"] { cursor:pointer; }
.slicer-results [role="option"]:is(.active,:hover) { background:#20395f; }
.slicer-results [aria-selected="true"] { color:#8ee9dc; font-weight:700; }
.slicer-results .slicer-empty { color:#a0b1c9; }
.muscle-compare [data-context-muted],.muscle-frequency [data-context-muted],.muscle-radar [data-context-muted],.muscle-region[data-context-muted],.habits-routine[data-context-muted] { opacity:.48; }
.muscle-compare tr[data-context-selected] { box-shadow:inset 3px 0 0 #4dd8c7; background:#1a2c42; }
.muscle-compare tr[data-context-selected] td,.muscle-frequency span[data-context-selected] { color:#e7fbf9; font-weight:700; }
.muscle-frequency button[data-context-selected] { box-shadow:inset 0 0 0 1px #4dd8c7; }
.muscle-region[data-context-selected] { stroke:#e7fbf9; stroke-width:1.6; }
.radar-target[data-context-selected] rect { stroke:#4dd8c7; }
.habits-routine[data-context-selected] { background:#20395f; }
.habits-routine[data-context-selected] > span:first-child { color:#e7fbf9; font-weight:700; }
[data-detail-explorer],canvas.chart-explorable { cursor:pointer; }
.muscle-frequency > .table-wrap { max-height:calc(var(--pbi-visual-height) - 70px); }
.records-explorer button,.records-controls :is(input,select) { background:#1b2a40; color:inherit; border:1px solid #415675; border-radius:5px; font:inherit; padding:.45rem; }
.records-controls label { display:grid; gap:.25rem; font-size:.85rem; }
.records-table { overflow:auto; max-height:45vh; }
.records-table th { position:sticky; top:0; background:#1b2a40; }
@media (max-width:680px) {
  .record-tooltip :is(th,td) { white-space:normal !important; padding:.25rem .2rem; }
  .record-tooltip { font-size:.72rem; }
}
.chart-legend { display:flex; gap:1rem; margin:.4rem 0; color:#c4d2e8; font-size:.85rem; }
.chart-legend span::before { content:""; display:inline-block; width:.65rem; height:.65rem; margin-right:.4rem; border-radius:.15rem; background:#4dd8c7; }
.chart-legend span:nth-child(2)::before { background:#89aaff; }
.chart-status,.chart details { font-size:.85rem; color:#c4d2e8; margin:.55rem 0; }
.pbi-shell { overflow:auto; background:var(--pbi-page); color:var(--pbi-text); font-family:"Segoe UI",system-ui,sans-serif; }
main:has(.pbi-shell) { max-width:1440px; padding:0; }
main:has(.pbi-shell)>h1 { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
.pbi-canvas { position:relative; margin:0; }
.pbi-slot { position:absolute; box-sizing:border-box; }
.pbi-slot[hidden] { display:none !important; }
.pbi-rail { background:#101a2d; border-right:1px solid var(--pbi-border); }
.pbi-visual { background:var(--pbi-panel); border:1px solid var(--pbi-border); border-radius:14px; padding:11px 13px; overflow:auto; }
.pbi-visual h3 { font-size:15px; margin:0 0 7px; }
.pbi-card { overflow:hidden; }
.pbi-card h3 { color:#b3c2d9; margin-bottom:5px; }
.pbi-callout { font-size:28px; font-variant-numeric:tabular-nums; }
.pbi-brand { background:var(--pbi-accent); border-radius:10px; color:#0b1120; display:grid; place-items:center; font-size:26px; font-weight:700; }
.pbi-text { color:#a0b1c9; font-size:13px; }
.pbi-text:nth-child(3) { color:var(--pbi-text); font-size:18px; font-weight:650; }
.pbi-title h2 { font-size:clamp(23px,2.4vw,36px); letter-spacing:-.03em; margin:0; line-height:1.13; }
.pbi-nav { display:flex; align-items:center; width:100%; height:100%; text-align:left; box-sizing:border-box; border-radius:7px; padding:4px 8px; color:#d5e0ef; background:#141f32; font-size:12px; text-decoration:none; border:1px solid var(--pbi-border); }
.pbi-nav[aria-current],.pbi-nav:hover { color:white; background:#233955; border-color:var(--pbi-accent); }
.pbi-slicer { display:flex; align-items:end; gap:5px; padding:8px; border:1px solid var(--pbi-border); border-radius:10px; background:var(--pbi-panel); justify-content:stretch; }
.pbi-slicer label { display:grid; gap:3px; flex:1; min-width:0; font-size:11px; color:#a0b1c9; }
.pbi-slicer select,.pbi-slicer input { width:100%; box-sizing:border-box; min-width:0; color-scheme:dark; background:#0b1120; color:#f2f6fc; border:1px solid #415376; padding:4px; font:inherit; border-radius:4px; min-height:26px; }
.pbi-slicer button { font-size:11px; padding:5px; min-height:26px; color:#0b1120; background:var(--pbi-accent); }
.pbi-slot .chart canvas { height:clamp(68px, calc(var(--pbi-visual-height, 245px) - 90px), 250px); }
.pbi-slot table { font-size:12px; }
.pbi-slot td,.pbi-slot th { padding:.35rem .4rem; }
.pbi-slot .bars li { padding:.35rem 0; }
.pbi-empty { color:#a0b1c9; font-size:13px; }
.pbi-footer { display:flex; gap:.6rem; padding:1rem; }
main:has(.pbi-shell)>details { padding:0 1rem 1rem; }
.pbi-calendar { grid-template-columns:repeat(14,minmax(0,1fr)); max-width:100%; }
.pbi-year { grid-auto-flow:column; grid-template-rows:repeat(7,9px); grid-template-columns:repeat(53,minmax(4px,1fr)); gap:3px; max-width:100%; }
.pbi-year .tile { padding:0; border-radius:2px; }
.pbi-matrix { display:block; padding:3px; background:#27344e; }
.pbi-matrix[data-level="1"] { background:#235a68; }
.pbi-matrix[data-level="2"] { background:#277d80; }
.pbi-matrix[data-level="3"] { background:#4dd8c7; color:#10202a; }
.pbi-muscle-tiles { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:6px; }
.pbi-muscle-tiles a { display:flex; justify-content:space-between; gap:4px; padding:6px; border-radius:4px; font-size:11px; color:inherit; }
.pbi-overview { background:#0d1321; }
.pbi-overview .pbi-visual,.pbi-overview .pbi-slicer { background:#131d2d; border-color:#243249; }
.pbi-overview .pbi-rail { background:#101827; border:0; }
.pbi-overview .pbi-brand { background:#20395f; color:#c8ddfa; }
.pbi-overview .pbi-text:nth-child(3) { color:#f2f6fc; font-weight:750; font-size:16px; line-height:1.35; }
.pbi-overview .pbi-title h2 { font-size:32px; font-weight:750; letter-spacing:-.02em; }
.pbi-overview .pbi-subtitle { font-size:14px; }
.pbi-overview .pbi-nav { justify-content:center; font-weight:700; font-size:13px; border:0; border-radius:12px; color:#a0b1c9; background:#152133; }
.pbi-overview .pbi-nav[aria-current],.pbi-overview .pbi-nav:hover { color:#c8ddfa; background:#20395f; }
.pbi-overview .pbi-slicer { align-items:flex-start; padding:6px 15px; border-radius:14px; }
.pbi-overview .pbi-slicer label,.overview-date legend { font-weight:700; color:#f2f6fc; font-size:13px; }
.pbi-overview .pbi-slicer label { gap:7px; }
.pbi-overview .pbi-slicer select,.pbi-overview .pbi-slicer input { border-radius:0; background:#131d2d; border-color:#8390a4; font-weight:400; min-height:28px; font-size:13px; }
.overview-date { padding:0; border:0; margin:0; width:100%; min-width:0; display:flex; align-items:center; gap:5px; }
.overview-date legend { padding:0 0 6px; }
.overview-date input { flex:0 1 106px; }
.pbi-slicer input[type="date"] { font-size:11px; min-height:25px; padding:2px 3px; }
.pbi-slicer input[type="date"]::-webkit-datetime-edit { padding:0; }
.pbi-slicer input[type="date"]::-webkit-datetime-edit-fields-wrapper { padding:0; }
.pbi-slicer input[type="date"]::-webkit-calendar-picker-indicator { width:11px; height:11px; margin:0 0 0 2px; padding:0; }
.pbi-slicer button[aria-label="Apply date range"] { flex:none; font-size:10px; min-height:25px; padding:3px 4px; }
.pbi-overview .pbi-visual { padding:10px 13px; overflow:hidden; }
.pbi-overview .pbi-visual h3 { font-size:17px; margin:0 0 1px; font-weight:650; }
.pbi-overview .pbi-card { position:absolute; display:flex; flex-direction:column; padding:8px 13px 3px; }
.pbi-overview .pbi-card h3 { font-size:13px; color:#a0b1c9; }
.pbi-overview .pbi-callout { display:flex; align-items:center; min-height:39px; margin-top:auto; padding:0 14px; height:57px; background:#0d1321; border-radius:9px; font-size:34px; font-weight:650; }
.pbi-overview .pbi-card:has(.overview-caption) .pbi-callout { height:39px; }
@media (max-width:680px) { .pbi-overview .pbi-callout { font-size:clamp(20px,6vw,34px); white-space:nowrap; } }
.pbi-overview .overview-teal { color:#4dd8c7; }
.pbi-overview .overview-blue { color:#659bff; }
.overview-caption { margin:0; color:#a0b1c9; line-height:1.4; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.pbi-overview .overview-chart { position:relative; margin-top:26px; }
.pbi-overview .overview-chart canvas { height:181px; }
.pbi-overview .overview-chart figcaption { display:none; position:absolute; top:-25px; right:0; padding:3px 6px; background:#1b2a40; border-radius:4px; margin:0; pointer-events:none; }
.pbi-overview .overview-chart figcaption[data-active] { display:block; }
.pbi-overview [data-detail-chart] .overview-chart figcaption[data-active] { width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
.pbi-overview .overview-chart details { position:absolute; bottom:0; right:0; margin:0; opacity:0; }
.pbi-overview .overview-chart details:is(:focus-within,[open]) { opacity:1; background:#131d2d; top:0; bottom:auto; max-height:181px; overflow:auto; }
.pbi-overview .pbi-visual > .table-wrap { margin-top:15px; max-height:204px; }
.pbi-overview .pbi-visual > .table-wrap th { position:sticky; top:0; background:#1a293e; color:#c8ddfa; border-bottom:1px solid #c8d3e6; }
.pbi-overview .pbi-visual > .table-wrap th,.pbi-overview .pbi-visual > .table-wrap td { padding:7px 5px; font-size:13px; white-space:nowrap; }
.pbi-overview .pbi-visual > .table-wrap td { border:0; }
.pbi-overview .pbi-visual > .table-wrap tr:nth-child(even) { background:#172235; }
.pbi-overview .pbi-visual > .table-wrap a { color:inherit; text-decoration:none; }
.pbi-overview .pbi-visual > .table-wrap a:hover { text-decoration:underline; }
.overview-muscles { margin-top:23px; color:#a0b1c9; font-size:12px; }
.overview-muscle-rows { max-height:172px; overflow:auto; }
.overview-muscle-row { display:grid; grid-template-columns:78px 1fr; width:100%; min-height:23px; align-items:stretch; padding:0; color:inherit; background:transparent; }
.overview-muscle-row > span:first-child { text-align:right; align-self:center; padding-right:8px; }
.overview-muscle-row:hover { background:#1b2a40; }
.overview-workout-link { text-decoration:underline; text-decoration-color:#527298; text-underline-offset:2px; }
.overview-workout-link:hover { color:#badeff; }
.overview-tooltip { width:min(415px,calc(100vw - 16px)); overflow-wrap:anywhere; }
.overview-tooltip > strong { color:#e7edf7; font-size:.9rem; }
.overview-tooltip .table-wrap { max-height:none; overflow:visible; }
.overview-tooltip th,.overview-tooltip td { background:transparent; }
.routine-context-title { margin-bottom:0 !important; color:#e7edf7; font-weight:650; }
.routine-context-legend { display:flex; align-items:center; gap:.4rem; color:#b9c7da; }
.routine-context-legend i { flex:none; width:10px; height:10px; border-radius:2px; background:#20395f; box-shadow:inset 3px 0 #4dd8c7; }
.record-tooltip .routine-context :is(th,td):first-child { overflow-wrap:break-word; word-break:normal; }
.record-tooltip .routine-context :is(th,td):not(:first-child) { white-space:nowrap !important; overflow-wrap:normal; font-variant-numeric:tabular-nums; width:1%; }
.record-tooltip .routine-context tr[data-match] td { background:#20395f; color:#e7fbf9; font-weight:650; }
.record-tooltip .routine-context tr[data-match] td:first-child { box-shadow:inset 3px 0 #4dd8c7; }
@media (max-width:680px) { .record-tooltip .routine-context :is(th,td) { padding:.25rem .3rem; } }
.overview-muscle-track { display:flex; align-items:center; border-right:1px solid #29384f; background:repeating-linear-gradient(to right,#29384f 0 1px,transparent 1px var(--step)); }
.overview-muscle-track i { height:10px; background:#659bff; width:calc(var(--value) / var(--axis-high) * 100%); }
.overview-muscle-row[data-highlight="muted"] .overview-muscle-track i { opacity:.38; }
.overview-muscle-row[data-highlight="selected"] span { color:#e7fbf9; font-weight:650; }
.overview-muscle-row[data-highlight="selected"] .overview-muscle-track i { background:#4dd8c7; }
.overview-muscle-row:focus-visible { outline:1px solid #659bff; outline-offset:-1px; }
.overview-muscle-axis { position:relative; margin:4px 8px 0 78px; height:16px; }
.overview-muscle-axis span { position:absolute; transform:translateX(-50%); white-space:nowrap; }
.muscle-progression { margin-top:10px; }
.muscle-progression-row { display:grid; grid-template-columns:68px minmax(12px,1fr) 101px; gap:8px; align-items:center; text-align:left; width:100%; min-height:27px; padding:3px 6px; color:#e7edf7; background:transparent; font-size:12px; --progression-color:#a0b1c9; }
.muscle-progression-row:is(:hover,:focus-visible,[data-highlight]) { background:#20334d; }
.muscle-progression-row[data-highlight] { box-shadow:inset 2px 0 #659bff; }
.muscle-progression-row strong { text-align:right; color:var(--progression-color); }
.muscle-progression-row.positive { --progression-color:#4bd2c5; }
.muscle-progression-row.negative { --progression-color:#ad9ae8; }
.muscle-progression-track { position:relative; height:17px; background:linear-gradient(#415675,#415675) center/1px 100% no-repeat; }
.muscle-progression-track i { position:absolute; left:50%; top:5px; width:var(--share); height:7px; background:var(--progression-color); border-radius:4px; }
.negative .muscle-progression-track i { left:auto; right:50%; }
.neutral .muscle-progression-track i { width:7px; left:calc(50% - 3.5px); }
.muscle-progression-note { margin:5px 6px 0; color:#a0b1c9; font-size:11px; }
.muscle-progression-info { padding:0 2px; background:transparent; }
.muscle-tooltip { width:max-content; max-width:min(470px,calc(100vw - 16px)); }
.muscle-tooltip strong { color:#c8ddfa; font-size:.9rem; }
.muscle-tooltip dl { display:flex; flex-wrap:wrap; gap:6px; margin:.5rem 0; }
.muscle-tooltip dl div { background:#1b2a40; border-radius:4px; padding:4px 6px; }
.muscle-tooltip dd { margin:0; font-weight:650; }
.kpi-info-button { display:inline-grid; place-items:center; vertical-align:middle; padding:0; width:19px; height:19px; font-size:12px; line-height:1; color:#a9c5e7; background:transparent; }
.kpi-info-button:is(:hover,:focus-visible) { background:#294362; color:#e7f2ff; }
.kpi-tooltip { width:min(340px,calc(100vw - 16px)); line-height:1.35; overflow-wrap:anywhere; }
.kpi-tooltip > strong { display:block; font-size:.92rem; color:#e7edf7; }
.kpi-context,.kpi-definition,.kpi-method { display:block; margin-top:.4rem; }
.kpi-context,.kpi-method { color:#b3c2d9; }
.kpi-metrics { display:grid; border-block:1px solid #29384f; margin-top:.55rem; padding:.3rem 0; gap:.2rem; }
.kpi-metrics > span { display:grid; grid-template-columns:1fr auto; gap:.7rem; }
.kpi-metrics b { text-align:right; color:#d5e6fb; }
.kpi-segments { display:flex; background:#26354c; border-radius:4px; overflow:hidden; height:5px; margin-top:.5rem; }
.kpi-segments i[data-segment="0"] { background:#4bd2c5; }
.kpi-segments i[data-segment="1"] { background:#a0b1c9; }
.kpi-segments i[data-segment="2"] { background:#ad9ae8; }
.pbi-strength .pbi-visual > .table-wrap { max-height:205px; }
.pbi-strength .pbi-visual > .table-wrap tr:nth-child(even) { background:transparent; }
.pbi-strength .pbi-visual > .table-wrap th,.pbi-strength .pbi-visual > .table-wrap td { padding:6px 4px; border-bottom:1px solid #26364b; font-size:12px; }
.strength-info { color:#90abc8; cursor:help; }
.strength-ranking { display:flex; flex-direction:column; height:calc(var(--pbi-visual-height,281px) - 22px); min-height:0; }
.strength-ranking-header { flex:none; position:relative; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:flex-start; gap:5px 16px; }
.strength-controls { display:flex; flex-wrap:wrap; gap:8px 14px; align-items:center; font-size:11px; }
.strength-controls label { display:flex; align-items:center; gap:5px; }
.strength-controls input,.strength-controls select { font:inherit; background:#0d1321; border:1px solid #405572; color:#f2f6fc; border-radius:4px; padding:4px 6px; }
.strength-controls details p { position:absolute; z-index:2; top:100%; right:0; margin:4px 0 0; width:min(340px,100%); box-sizing:border-box; padding:8px; border:1px solid #405572; border-radius:4px; background:#1a293e; color:#c8d6ea; }
.strength-ranking .table-wrap { flex:1 1 auto; min-height:0; margin-top:8px; }
.strength-ranking table { min-width:820px; }
.strength-ranking th,.strength-ranking td { white-space:nowrap; padding:6px 5px; }
.strength-ranking th:first-child { width:26%; }
.strength-ranking th { position:sticky; top:0; background:#1a293e; }
.strength-ranking small { font-size:10px; margin:2px 0 0; color:#aabbd1; }
.strength-ranking a { color:#c8ddfa; }
.strength-ranking a[aria-current] { color:#4dd8c7; }
.pbi-strength .pbi-visual:has(.strength-ranking) { overflow:hidden; }
@media (max-width:1439px) {
  .pbi-strength.pbi-canvas { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px; padding:12px; box-sizing:border-box; width:100%!important; height:auto!important; }
  .pbi-strength .pbi-slot { position:relative; inset:auto!important; width:auto!important; height:auto!important; min-width:0; }
  .pbi-strength .pbi-rail,.pbi-strength .pbi-brand,.pbi-strength .pbi-text { display:none; }
  .pbi-strength .pbi-title,.pbi-strength .pbi-visual:not(.pbi-card) { grid-column:1/-1; }
  .pbi-strength .pbi-title { order:-4; }
  .pbi-strength .pbi-title h2 { font-size:26px; }
  .pbi-strength .pbi-action { order:-3; }
  .pbi-strength .pbi-nav { min-height:32px; }
  .pbi-strength .pbi-slicer { min-height:55px; order:-2; }
  .pbi-strength .pbi-card { order:-1; }
  .pbi-strength .pbi-visual { min-height:88px; }
}
@media (max-width:680px) {
  .pbi-strength.pbi-canvas { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .pbi-strength .pbi-slicer:has(.overview-date) { grid-column:1/-1; }
}
.pbi-workload .pbi-title h2 { font-size:24px; white-space:nowrap; }
.pbi-workload .pbi-period { display:grid; align-items:center; }
.muscle-period { border:1px solid var(--pbi-border); border-radius:10px; padding:6px 10px; background:var(--pbi-panel); color:#d5e2f5; font-size:10px; line-height:1.3; }
.muscle-period-row { display:grid; grid-template-columns:88px 1fr auto; align-items:baseline; gap:8px; }
.muscle-period-row + .muscle-period-row { margin-top:4px; padding-top:4px; border-top:1px solid var(--pbi-border); }
.period-current,.muscle-period-row:first-child strong { color:#4bd2c5; }
.period-reference,.muscle-period-row:last-child strong { color:#89b4ff; }
.muscle-period-row small { color:#a0b1c9; font-size:inherit; }
.muscle-period-unavailable { display:block; }
.muscle-compare { margin-top:17px; font-size:11px; }
.muscle-compare p { margin:0 0 3px; color:#aabbd1; }
.muscle-comparison-scroll { max-height:172px; overflow:auto; }
.muscle-comparison-scroll td { border:0; text-align:right; white-space:nowrap; font-size:10.5px; padding:3px 4px; }
.muscle-comparison-scroll td:first-child { text-align:left; padding-left:0; }
.muscle-comparison-scroll td:nth-child(2) { width:32%; }
.muscle-comparison-scroll svg { display:block; width:100%; min-width:70px; }
.muscle-radar { display:block; margin:8px auto 0; width:100%; height:185px; }
.muscle-body { display:grid; place-items:center; margin-top:19px; }
.muscle-body svg { width:100%; height:190px; }
.muscle-frequency { margin-top:16px; }
.muscle-frequency table { border-collapse:separate; border-spacing:2px; }
.muscle-frequency td,.muscle-frequency th { border:0; padding:0 1px; white-space:nowrap; font-size:10.5px; }
.muscle-frequency td:first-child,.muscle-frequency th:first-child { text-align:left; }
.muscle-frequency td button { display:block; width:100%; border-radius:4px; padding:4px; color:inherit; background:#233047; }
.muscle-frequency td button[data-level="1"] { background:#24465c; }
.muscle-frequency td button[data-level="2"] { background:#286477; }
.muscle-frequency td button[data-level="3"] { background:#287c80; }
.muscle-region,.radar-target,.muscle-comparison-scroll tr[data-chart-tooltip] { cursor:help; }
:is(.muscle-region,.radar-target,.muscle-comparison-scroll tr)[data-detail-explorer] { cursor:pointer; }
.muscle-region:is(:hover,:focus-visible) > path { stroke:#c8edff; stroke-width:1.6; }
.radar-target:is(:hover,:focus-visible) rect { stroke:#659bff; }
.muscle-comparison-scroll tr:is(:hover,:focus-visible) td { background:#1b2a40; }
.pbi-workload .pbi-visual > .table-wrap tr:nth-child(even) { background:transparent; }
.pbi-workload .pbi-visual > .table-wrap td,.pbi-workload .pbi-visual > .table-wrap th { padding:6px 3px; border-bottom:1px solid #26364b; font-size:11px; }
.pbi-exercise [data-detail-chart="exercise-trend"] { display:flex; flex-direction:column; }
.pbi-exercise [data-detail-chart="exercise-trend"] .chart-header { gap:4px 8px; }
.pbi-exercise [data-detail-chart="exercise-trend"] h3 { flex:1 0 auto; white-space:nowrap; }
.pbi-exercise [data-detail-chart="exercise-trend"] .chart-header-controls { gap:4px 6px; }
.pbi-exercise .overview-chart { flex:1 1 0; min-height:0; margin:9px 0 2px; }
.pbi-exercise .overview-chart canvas { height:100%; }
.exercise-trend-caption { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:4px; }
.exercise-trend-legend { flex:none; display:flex; gap:9px; color:#aabbd1; font-size:11px; }
.exercise-trend-legend span::before { content:''; display:inline-block; box-sizing:border-box; width:8px; height:8px; margin-right:4px; border-radius:50%; background:#4dd8c7; }
.exercise-trend-legend span:last-child::before { border:1.5px solid #e9bd73; background:transparent; }
.pbi-exercise .pbi-slicer { padding-inline:15px; }
.pbi-exercise .overview-date input { flex-basis:108px; }
.exercise-chart-options { display:flex; flex-wrap:wrap; gap:5px 8px; align-items:center; font-size:11px; color:#aabbd1; }
.exercise-chart-options select { margin-left:5px; background:#0d1321; border:1px solid #405572; border-radius:4px; padding:3px; color:#f2f6fc; font:inherit; }
.exercise-chart-options label { font-size:0; }
.exercise-chart-options select { font-size:11px; margin-left:0; }
.exercise-session-heading { color:#c8ddfa; font-weight:650; }
.pbi-exercise tr:not(:first-child):has(.exercise-session-heading) td { border-top:1px solid #35485f; }
.exercise-heat { margin-top:15px; }
.exercise-heat .table-wrap { max-height:165px; }
.exercise-heat table { table-layout:fixed; border-collapse:separate; border-spacing:4px 3px; min-width:max-content; }
.exercise-heat th { position:sticky; top:0; z-index:1; background:#131d2d; }
.exercise-heat th,.exercise-heat td { border:0; padding:0; line-height:17px; }
.exercise-heat th:first-child,.exercise-heat td:first-child { width:60px; text-align:right; padding-right:4px; white-space:nowrap; }
.exercise-heat td :is(span,button) { display:block; width:100%; min-width:32px; border-radius:4px; background:#1c283b; }
.exercise-heat td button { color:inherit; padding:0 3px; }
.exercise-heat td button[data-level="1"] { background:#23445a; }
.exercise-heat td button[data-level="2"] { background:#2a6073; }
.exercise-heat td button[data-level="3"] { background:#277e80; }
.exercise-heat td button[data-level="4"] { color:#0b1724; background:#3ab1ab; }
.exercise-heat p { margin:5px 0 0 4px; color:#aabbd1; font-size:11px; }
.habits-calendar { display:grid; grid-template-columns:repeat(3,minmax(0,300px)); gap:26px; padding:13px 10px 0; }
.habits-window { display:contents; }
.habits-window[hidden] { display:none; }
.habits-nav { display:inline-flex; align-items:center; gap:6px; }
.habits-nav-step { min-height:27px; padding:2px 9px; border:1px solid #384d69; border-radius:999px; background:#18273c; color:#d5e2f5; font-size:11px; line-height:1.2; white-space:nowrap; }
.habits-nav-step:not(:disabled):hover { border-color:#8aa7cd; }
.habits-nav-step:disabled { opacity:.45; cursor:default; }
.habits-nav-step:focus-visible { outline:2px solid #659bff; outline-offset:1px; }
.habits-nav-label { min-width:176px; text-align:center; color:#e7eef8; font-size:12px; font-weight:650; white-space:nowrap; }
.habits-month h4 { font-size:12px; margin:0 0 3px; }
.habits-days { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:3px; text-align:center; font-size:12px; }
.habits-days strong { text-align:left; padding-left:3px; }
.habits-day { height:20px; padding:0; color:inherit; line-height:20px; border-radius:4px; background:#233047; }
.habits-day[data-count="1"] { background:#23546d; }
.habits-day[data-count="2"] { background:#287c80; }
.habits-day.habits-outside { background:transparent; }
.habits-key { margin:7px 10px 0; color:#aabbd1; font-size:12px; }
.pbi-habits .overview-chart { margin-top:17px; }
.pbi-habits .overview-chart canvas { height:198px; }
.pbi-habits .chart-header { column-gap:6px; }
.pbi-habits .chart-header h3 { font-size:15px; flex-basis:auto; white-space:nowrap; }
.habits-routines { margin-top:22px; color:#a0b1c9; font-size:11px; }
.habits-routine-scroll { max-height:181px; overflow:auto; }
.habits-routine { display:grid; grid-template-columns:46% 1fr; width:100%; min-height:22px; align-items:stretch; padding:0; color:inherit; background:transparent; }
.habits-routine > span:first-child { text-align:right; align-self:center; padding-right:8px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.habits-routine:hover,.habits-day:hover { box-shadow:inset 0 0 0 1px #8aa7cd; }
.habits-routine:focus-visible,.habits-day:focus-visible { outline:2px solid #659bff; outline-offset:-2px; }
.habits-routine-track { display:flex; align-items:center; border-right:1px solid #29384f; background:repeating-linear-gradient(to right,#29384f 0 1px,transparent 1px var(--step)); }
.habits-routine-track i { height:10px; background:#4dd8c7; width:calc(var(--value) / var(--axis-high) * 100%); }
.habits-routine-axis { position:relative; margin:3px 8px 0 46%; height:16px; }
.habits-routine-axis span { position:absolute; transform:translateX(-50%); white-space:nowrap; }
.pbi-view-routines .pbi-title h2,.pbi-view-history .pbi-title h2 { font-size:26px; }
.pbi-view-heatmaps .pbi-card .pbi-callout { height:38px; font-size:29px; }
.pbi-nav[aria-disabled="true"] { opacity:.75; cursor:default; }
[data-detail-chart="routine-workload"] canvas { cursor:pointer; }
.routine-rotation { margin-top:15px; }
.routine-rotation .table-wrap { max-height:min(228px,calc(var(--pbi-visual-height) - 96px)); }
.routine-rotation table { border-collapse:separate; border-spacing:2px; width:max-content; min-width:100%; }
.routine-rotation td,.routine-rotation th { border:0; padding:2px; min-width:55px; }
.routine-rotation th { position:sticky; top:0; z-index:2; background:#1a293e; font-size:11px; height:27px; }
.routine-rotation th small { display:block; color:#a0b1c9; max-width:120px; white-space:normal; overflow-wrap:anywhere; }
.routine-rotation td:first-child { text-align:left; }
.routine-rotation td:first-child,.routine-rotation th:first-child { position:sticky; left:0; background:#182437; width:145px; min-width:145px; max-width:145px; overflow-wrap:anywhere; z-index:1; }
.routine-rotation th:first-child { z-index:3; }
.routine-rotation td :is(span,button) { display:block; width:100%; border-radius:3px; padding:3px; color:inherit; background:#223047; }
.routine-rotation td [data-sets="1"],.routine-rotation td [data-sets="2"] { background:#22465c; }
.routine-rotation td [data-sets="3"],.routine-rotation td [data-sets="4"] { background:#286477; }
.routine-rotation .overview-caption { margin-top:5px; }
.role-coverage { display:block; }
.role-coverage i { display:block; width:var(--coverage); height:2px; max-width:100%; margin-top:3px; background:#4bd2c5; opacity:.65; }
.pbi-view-routines .pbi-visual > .table-wrap { max-height:calc(var(--pbi-visual-height) - 74px); }
.pbi-view-routines .pbi-visual > .table-wrap a,.routine-rotation a { text-decoration:underline; text-underline-offset:2px; }
@media (max-width:900px) {
  .pbi-view-routines.pbi-canvas { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; padding:12px; box-sizing:border-box; width:100%!important; height:auto!important; }
  .pbi-view-routines .pbi-slot { position:relative; inset:auto!important; width:auto!important; height:auto!important; min-width:0; }
  .pbi-view-routines .pbi-rail,.pbi-view-routines .pbi-brand,.pbi-view-routines .pbi-text { display:none; }
  .pbi-view-routines .pbi-title,.pbi-view-routines .pbi-slicer,.pbi-view-routines .pbi-visual:not(.pbi-card) { grid-column:1/-1; }
  .pbi-view-routines .pbi-title { order:-4; }
  .pbi-view-routines .pbi-action { order:-3; }
  .pbi-view-routines .pbi-slicer { order:-2; }
  .pbi-view-routines .pbi-card { order:-1; min-height:82px; }
}
.pbi-view-routines .pbi-visual > .table-wrap { max-height:275px; }
.pbi-view-routines tr:has(a[data-report-selection]),.pbi-view-history tr:has(a[data-report-selection]) { cursor:pointer; }
.pbi-view-routines tr:has(a[aria-current="true"]),.pbi-view-history tr:has(a[aria-current="true"]) { background:#20395f!important; }
.activity-toolbar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:5px 10px; margin-bottom:5px; font-size:11px; color:#aabbd1; }
.activity-summary { display:grid; grid-template-columns:7fr 12fr 5fr; gap:12px; }
.activity-summary-panel { background:#101a2b; border:1px solid #283852; border-radius:12px; padding:8px 10px; }
.activity-summary-panel h4 { margin:0 0 5px; font-size:14px; font-weight:500; }
.activity-buckets { display:grid; grid-template-columns:35px repeat(var(--buckets),minmax(0,1fr)); gap:5px 3px; align-items:center; font-size:10px; }
.activity-buckets small { margin:0; font-size:9px; text-align:center; }
.activity-buckets button { width:100%; min-width:0; max-width:28px; height:16px; border-radius:3px; justify-self:center; padding:0; background:var(--activity-color,#1b2639); color:#fff; font-size:9px; font-weight:650; }
.activity-scale { display:flex; align-items:center; gap:3px; margin:5px 0 0; font-size:9px; color:#aabbd1; }
.activity-scale i { width:9px; height:8px; border-radius:2px; background:var(--activity-color); }
.activity-legend { display:flex; flex-wrap:wrap; gap:5px 10px; }
.activity-legend span { display:inline-flex; align-items:center; gap:4px; white-space:nowrap; }
.activity-legend i { width:10px; height:10px; border-radius:2px; }
.pbi-visual[data-detail-chart="activity-annual"] { display:flex; flex-direction:column; }
.activity-year { display:grid; grid-template-columns:43px minmax(0,1fr) 139px; gap:10px; flex:1; min-height:0; }
.activity-year h4 { margin:1px 0 0 4px; font-size:15px; }
.activity-year h4 + small { color:#aabbd1; font-size:9px; margin-left:4px; white-space:nowrap; }
.activity-year-plot { position:relative; align-self:center; }
.activity-month-labels { height:18px; position:relative; padding-left:2px; color:#aabbd1; font-size:10px; }
.activity-month-labels span { position:absolute; }
.activity-week-labels { display:grid; grid-template-rows:repeat(4,1fr); position:absolute; top:19px; bottom:0; left:-25px; color:#aabbd1; font-size:9px; }
.activity-days { display:grid; grid-template-rows:repeat(7,10px); grid-template-columns:repeat(var(--weeks),minmax(0,1fr)); grid-auto-flow:column; gap:3px; padding:3px; border-radius:7px; background:#101a2b; }
.activity-days :is(a,button) { display:block; min-width:0; border-radius:2px; padding:0; }
.activity-days a:hover,.activity-days a:focus-visible,.activity-buckets button:focus-visible { outline:2px solid #d6e5ff; outline-offset:1px; }
[data-activity-state="zero"] { background:#29354c; }
[data-activity-state="one"] { background:#477ec6; }
[data-activity-state="multiple"] { background:#ad8cf2; }
[data-activity-state="unavailable"] { background:repeating-linear-gradient(135deg,#182236 0 2px,#243149 2px 4px); }
[data-activity-state="future"] { background:#101a2b; box-shadow:inset 0 0 0 1px #25344d; }
.activity-year-stats { align-self:center; display:grid; padding-left:13px; border-left:1px solid #31445e; }
.activity-year-stats > span { color:#aabbd1; font-size:9px; text-transform:uppercase; }
.activity-year-stats strong { font-size:18px; }
.activity-year-stats strong:first-of-type { margin-bottom:11px; }
@media (max-width:900px) {
  .pbi-view-heatmaps.pbi-canvas { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; padding:12px; box-sizing:border-box; width:100%!important; height:auto!important; }
  .pbi-view-heatmaps .pbi-slot { position:relative; inset:auto!important; width:auto!important; height:auto!important; min-width:0; }
  .pbi-view-heatmaps .pbi-rail,.pbi-view-heatmaps .pbi-brand,.pbi-view-heatmaps .pbi-text:not(.pbi-subtitle) { display:none; }
  .pbi-view-heatmaps :is(.pbi-title,.pbi-subtitle,.pbi-slicer,.pbi-visual:not(.pbi-card)) { grid-column:1/-1; }
  .pbi-view-heatmaps .pbi-title { order:-5; }
  .pbi-view-heatmaps .pbi-subtitle { order:-4; }
  .pbi-view-heatmaps .pbi-action { order:-3; }
  .pbi-view-heatmaps .pbi-slicer { order:-2; }
  .pbi-view-heatmaps .pbi-card { order:-1; min-height:75px; }
  .pbi-view-heatmaps .pbi-visual[data-detail-chart="activity-annual"] { overflow:auto; }
  .activity-summary { grid-template-columns:1fr; }
  .activity-year { min-width:660px; min-height:120px; }
}
.pbi-view-history .pbi-visual > .table-wrap { max-height:calc(var(--pbi-visual-height) - 96px); }
.pbi-view-history .pbi-visual:has(.history-search) > .table-wrap table { width:100%; table-layout:fixed; }
.pbi-view-history .pbi-visual:has(.history-search) > .table-wrap :is(th,td) {
  padding:6px 3px; font-size:12px; white-space:normal; overflow-wrap:anywhere;
}
.pbi-view-history .pbi-visual:has(.history-search) > .table-wrap th:nth-child(2) { width:26%; }
.pbi-view-history .pbi-visual:has(.history-search) > .table-wrap th:nth-child(5) { width:8%; }
.pbi-view-history tr:has(a[data-report-selection]):hover td { background:#1b2a40; }
.pbi-view-history tr:has(a[aria-current="true"]) td { background:#20395f; }
.history-search input,.history-search-button { background:#0d1321; border:1px solid #405572; border-radius:4px; padding:3px 5px; font:inherit; color:#f2f6fc; }
.history-search input { width:92px; }
.history-search-button { background:#1a293e; }
.history-previous { margin:15px 0 6px; color:#aabbd1; font-size:11px; }
.history-previous + .table-wrap { margin-top:0!important; }
.history-previous + .table-wrap th,.history-previous + .table-wrap td { padding:3px 4px!important; font-size:11px!important; border:0!important; }
.history-previous + .table-wrap :is(th,td):first-child { text-align:left; }
.history-previous + .table-wrap th:first-child { padding-inline-start:9px!important; }
.history-metric { background:#1b2a40; color:#c8ddfa; font:inherit; padding:3px 5px; }
.history-previous + .table-wrap small { display:block; color:#aabbd1; }
.history-detail { max-height:calc(var(--pbi-visual-height) - 65px); overflow:auto; margin-top:12px; }
.history-detail > h4 { margin:0; color:#4bd2c5; font-size:17px; }
.history-detail p { margin:9px 0; font-size:11px; }
.history-block { margin-bottom:6px; border-radius:5px; overflow:hidden; background:#172436; font-size:11px; }
.history-block h4 { margin:0; padding:6px 7px; }
.history-block h4 a { text-decoration:underline; text-underline-offset:2px; }
.history-block > p { margin:0; padding:0 7px 7px; color:#aabbd1; }
.history-block th { background:#1a293e; }
.history-block td,.history-block th { padding:4px 6px; font-size:11px; }
.history-block td:first-child { text-align:left; color:#aabbd1; }
.pbi-view-history .overview-chart { margin-top:12px; }
.pbi-view-history .overview-chart canvas { height:clamp(150px,calc(var(--pbi-visual-height) - 94px),235px); }
@media (max-width:900px) {
  .pbi-view-history.pbi-canvas { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; padding:12px; box-sizing:border-box; width:100%!important; height:auto!important; }
  .pbi-view-history .pbi-slot { position:relative; inset:auto!important; width:auto!important; height:auto!important; min-width:0; }
  .pbi-view-history .pbi-rail,.pbi-view-history .pbi-brand,.pbi-view-history .pbi-text:not(.pbi-subtitle) { display:none; }
  .pbi-view-history :is(.pbi-title,.pbi-subtitle,.pbi-slicer,.pbi-visual:not(.pbi-card)) { grid-column:1/-1; }
  .pbi-view-history .pbi-title { order:-5; }
  .pbi-view-history .pbi-subtitle { order:-4; }
  .pbi-view-history .pbi-action { order:-3; }
  .pbi-view-history .pbi-slicer { order:-2; }
  .pbi-view-history .pbi-card { order:-1; min-height:80px; }
  .pbi-view-history [data-detail-chart="history-session-trend"] { order:1; }
  .pbi-view-history .history-detail { max-height:420px; }
}
.date-grain { font-size:11px; color:#aabbd1; white-space:nowrap; }
.date-grain select { margin-left:6px; background:#0d1321; border:1px solid #405572; border-radius:4px; padding:3px 4px; color:#f2f6fc; font:inherit; }
.muscle-frequency .table-wrap { overflow:auto; }
/* Use one thumb and track treatment for both axes on every report surface. */
::-webkit-scrollbar { width:8px; height:8px; }
::-webkit-scrollbar-track,::-webkit-scrollbar-corner { background:transparent; }
::-webkit-scrollbar-thumb { background:#405572; border-radius:5px; }
::-webkit-scrollbar-thumb:hover { background:#526b8b; }
@supports not selector(::-webkit-scrollbar) {
  * { scrollbar-width:thin; scrollbar-color:#405572 transparent; }
}
${welcomeCss}
</style>
<main>${welcome ? '' : '<h1>'+productName+'</h1>'}${content}${welcome ? '' : links}
</main><script type="module" src="/onboarding.mjs"></script>${welcome?'':'<script type="module" src="/charts.mjs"></script>'}</html>`);
}

function redirect(response, location) {
  response.writeHead(303, { Location: location });
  response.end();
}


export function createAppServer(config, {request, now, catalog = {}} = {}) {
  const sessions = hevySessions(config,{request,now});
  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    // Keep Origin available on same-origin form posts without sending a referrer to Hevy.
    response.setHeader('Referrer-Policy', 'same-origin');
    response.setHeader('Content-Security-Policy', "default-src 'none'; connect-src 'self'; script-src 'self'; style-src 'unsafe-inline'; form-action 'self' https://hevy.com; frame-ancestors 'none'");
    if (config.secure) response.setHeader('Strict-Transport-Security', 'max-age=31536000');
    // The provider's internal health probe may address the instance by port or private host. Answer it
    // before the public Host check: it reads no cookies, calls no provider and returns only ok.
    if (request.url === '/healthz' && ['GET','HEAD'].includes(request.method)) {
      response.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'});
      return response.end(request.method === 'HEAD' ? undefined : 'ok\n');
    }
    if (request.headers.host !== config.authority || !request.url?.startsWith('/') || request.url.startsWith('//')) {
      return page(response, '<p>Open the app using its configured address.</p>', 400);
    }
    const session = sessions.lookup(request.headers.cookie);
    try {
      const url = new URL(request.url,config.origin);
      if (url.origin !== config.origin) return page(response,'<p>Invalid request.</p>',400);
      if (request.method === 'POST' && url.pathname === '/connect' && config.clientId) {
        if (request.headers.origin !== config.origin) return page(response,'<p>Invalid origin.</p>',403);
        const flow = sessions.begin(session);
        response.setHeader('Set-Cookie',flow.cookie);
        return redirect(response,flow.location);
      }
      if (request.method === 'POST' && ['/refresh','/disconnect'].includes(url.pathname)) {
        if (request.headers.origin !== config.origin) return page(response,'<p>Invalid origin.</p>',403);
        if (url.pathname === '/disconnect') {
          sessions.remove(session);
          response.setHeader('Set-Cookie',sessions.cookie('',0));
        } else {
          if (!session?.tokens) return page(response,'<p>Invalid session.</p>',403);
          await sessions.sync(session);
        }
        return redirect(response,url.pathname === '/disconnect' ? '/?connection=disconnected' : '/');
      }
      if (request.method !== 'GET') return page(response,'<p>Method unavailable.</p>',405);
      if (browserScripts.has(url.pathname)) {
        response.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});
        return response.end(browserScripts.get(url.pathname));
      }
      if (url.pathname === '/connect') return redirect(response,'/');
      if (url.pathname === '/oauth/callback') {
        const flow = await sessions.complete(session,url.searchParams);
        if (flow.invalid) return page(response,'<p>This connection request is invalid or expired.</p><p><a href="/">Start again</a></p>',400);
        response.setHeader('Set-Cookie',flow.cookie);
        return redirect(response,flow.location === '/' ? '/?connection=ready' : flow.location);
      }
      const information = informationPage(url.pathname);
      if (information) return page(response,information,200,true);
      if (url.pathname !== '/') return page(response,'<p>Page unavailable.</p>',404);
      if (url.searchParams.get('demo') === '1') {
        return page(response,reportNavigation({demo:true,connected:Boolean(session?.tokens),available:Boolean(config.clientId)})+
          dashboard(demoWorkouts(),demoParams(url.searchParams),'Demo'));
      }
      if (!session?.tokens || url.searchParams.get('welcome') === '1') {
        const notices = new Map([
          ['cancelled','Connection cancelled. You can try again when ready.'],
          ['expired','Your connection ended. Reconnect to load your workouts.'],
          ['disconnected','Your local session and its cached workouts have been deleted.'],
        ]);
        return page(response,landing({available:Boolean(config.clientId),connected:Boolean(session?.tokens),
          notice:notices.get(url.searchParams.get('connection'))}),200,true);
      }
      if (!session.history && url.searchParams.get('connection') === 'ready') {
        return page(response,'<section class="connection-notice" data-first-load><h2>Connected to Hevy</h2><p role="status">Loading your workout history. The first sync can take a moment.</p><a href="/?load=1">Load workouts</a></section>');
      }
      if (!session.history) await sessions.sync(session);
      await sessions.verify(session);
      if (!sessions.current(session)) return redirect(response,'/?connection=expired');
      const empty = session.history.length === 0 ? '<aside class="connection-notice"><strong>No workouts found.</strong> Log a workout in Hevy, then use Sync workouts below the report.</aside>' : '';
      return page(response,reportNavigation()+empty+dashboard(session.history,url.searchParams,session.tokens.username,{...catalog,...session.catalog})+
        (session.metadataUnavailable?'<p>Some exercise classifications may be unavailable. Check the Read exercises permission or try syncing again.</p>':''));
    } catch (error) {
      if (error.authorizationLost) {
        sessions.remove(session);
        response.setHeader('Set-Cookie',sessions.cookie('',0));
        return redirect(response,'/?connection=expired');
      }
      if (error.status === 429) return page(response,'<p>Hevy has limited requests. Wait before trying again.</p><p><a href="/">Return to the report</a></p>',429);
      console.warn('Hevy request or report could not be completed');
      return page(response,'<p>Hevy could not complete the request. Try again shortly.</p><p><a href="/">Return to the app</a></p>'+(session?.tokens || !config.clientId ? '' : connectForm),502);
    }
  });
  const cleanup = setInterval(sessions.sweep,60000).unref();
  server.once('close',()=>clearInterval(cleanup));
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = appConfig(process.env);
  const catalog = config.secure ? {} : await readFile(new URL('./.exercise-catalog.json',import.meta.url),'utf8')
    .then(JSON.parse).catch((error)=>{
      if (error.code === 'ENOENT') return {};
      throw error;
    });
  createAppServer(config,{catalog}).listen(config.port,config.host,()=>console.log('Hevy Workout Companion running at '+config.origin));
}
