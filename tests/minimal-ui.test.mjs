import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=['App.tsx','Root.tsx','main.tsx'].map(file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8')).join('\n');
const css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
const docks=readFileSync(new URL('../src/ui/ActionDocks.tsx',import.meta.url),'utf8');
const ui=app+docks;

test('guest navigation exposes working public tools instead of login traps',()=>{
 assert.match(app,/setSearchMode\(member\s*\?\s*'club'\s*:\s*'official'\);\s*setPanel\('search'\)/);
 assert.match(app,/canAdd=\{Boolean\(member\s*&&\s*member\.role\s*!==\s*'viewer'\)\}/);
 assert.match(docks,/canAdd\?<button className="add".*:<button onClick=\{onLocate\}/s);
 assert.doesNotMatch(app,/setPanel\(member\s*\?\s*'search'\s*:\s*'login'\)/);
});

test('layers and observation filters share one map-content surface',()=>{
 assert.match(app,/Modal title="Kaardi sisu"/);
 assert.match(app,/className="filter-details"/);
 assert.doesNotMatch(app,/panel\s*===\s*'filters'/);
});

test('field mode uses one exclusive surface and a dedicated action dock',()=>{
 assert.match(app,/useState<'position'\s*\|\s*'participants'\s*\|\s*'more'\s*\|\s*null>\(null\)/);
 assert.match(docks,/className="bottomnav hunt-dock"/);
 assert.match(ui,/huntSurface\s*===\s*'position'/);
 assert.match(ui,/huntSurface\s*===\s*'participants'/);
 assert.match(app,/aria-pressed=\{windEnabled\}/);
 assert.match(ui,/huntSurface\s*===\s*'more'/);
 assert.doesNotMatch(ui,/huntGpsPanelOpen|huntWindOpen|offlinePanel/);
});

test('UI shell is offline-safe and avoids the former override pile-up',()=>{
 assert.doesNotMatch(css,/fonts\.googleapis\.com/);
 assert.match(css,/font-family:system-ui/);
 assert.match(css,/--muted:#526b5f/);
 assert.ok((css.match(/!important/g)||[]).length<50);
 assert.ok((app.match(/style=\{\{/g)||[]).length<15);
});

test('hunt tools retain circular controls and a scrollable rail',()=>{
 assert.match(css,/\.basemap-cycle-button,\.hunt-round-button\{[^}]*border-radius:50%/);
 assert.match(css,/\.hunt-mode-switch\{[^}]*overflow-y:auto/);
 assert.match(app,/huntMode\s*\?\s*'Jaht sees'\s*:\s*'Jaht'/);
});

test('locate and weather buttons live in the left tool column; weather is open to guests',()=>{
 assert.match(app,/<nav\s+className="hunt-mode-switch"/);
 assert.match(app,/aria-label="Näita minu asukohta kaardil"/);
 assert.match(app,/\{panel\s*===\s*'weather'\s*&&\s*<MapWeatherCard/);
 const weather=readFileSync(new URL('../src/ui/MapWeatherCard.tsx',import.meta.url),'utf8');
 assert.match(weather,/<section id="map-weather-card"/);
 assert.doesNotMatch(weather,/showModal|<dialog/);
 assert.doesNotMatch(app,/panel\s*===\s*'weather'\s*&&\s*member/);
 const planner=readFileSync(new URL('../src/hunt/HuntPlanner.tsx',import.meta.url),'utf8');
 assert.equal((planner.match(/copyPrevious\(/g)||[]).length,2);
 assert.match(planner,/copyPrevious\(selected\)/);
});
