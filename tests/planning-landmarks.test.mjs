import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const originalImage=globalThis.Image;
globalThis.Image=class Image {width=32;height=32;addEventListener(){} removeEventListener(){}};
const {entryMapFeatures,entryMapStyle}=await import('../src/entryMap.ts');
if(originalImage===undefined)delete globalThis.Image;else globalThis.Image=originalImage;
import {symbolUrl} from '../src/placeSymbols.ts';

const entry=(id,kind,type,coordinates)=>({id,kind,geometry:{type,coordinates},properties:{name:id,type:'Jahitorn',color:'#66E0FF',stroke_width:2},deleted_at:null});
test('planning landmarks preserve point symbols, line/area styling and projected positions',()=>{
 const inputs=[entry('Torn','place','Point',[24.9,58.6]),entry('Siht','line','LineString',[[24.9,58.6],[24.91,58.61]]),entry('Mets','area','Polygon',[[[24.9,58.6],[24.91,58.6],[24.91,58.61],[24.9,58.6]]])];
 const features=entryMapFeatures([...inputs,{...inputs[0],id:'deleted',deleted_at:'2026-10-24'}]);
 assert.equal(features.length,3);
 assert.equal(features[0].get('entryId'),'Torn');
 assert.ok(features[0].getGeometry().getCoordinates()[0]>1000000);
 // Icon construction requires the browser's Image class; provide its dimensions only.
 const previous=globalThis.Image;globalThis.Image=class Image {width=32;height=32;};
 try{
  const point=entryMapStyle(features[0],10);
  assert.equal(point.getImage().getSrc(),symbolUrl('Jahitorn'));
  assert.equal(point.getText().getText(),'Torn');
  const selectedPoint=entryMapStyle(features[0],10,'Torn');
  assert.equal(selectedPoint.getImage().getSrc(),symbolUrl('Jahitorn',true));
  assert.notEqual(point.getImage().getSrc(),selectedPoint.getImage().getSrc());
  const [observation]=entryMapFeatures([entry('Märk','observation','Point',[24.9,58.6])]);
  assert.equal(entryMapStyle(observation,10).getImage().getStroke().getWidth(),1);
  assert.equal(entryMapStyle(observation,10,'Märk').getImage().getStroke().getWidth(),3);
  const line=entryMapStyle(features[1],10);
  assert.equal(line.length,2);assert.equal(line[1].getStroke().getColor(),'#66E0FF');
  assert.equal(line[1].getStroke().getWidth(),2);
  assert.equal(line[0].getStroke().getWidth(),3.5);
  assert.equal(entryMapStyle(features[1],10,'Siht')[0].getStroke().getWidth(),5);
  assert.ok(entryMapStyle(features[2],10)[1].getFill());
 }finally{if(previous===undefined)delete globalThis.Image;else globalThis.Image=previous;}
});
test('planning receives the same permission-filtered entries as the main map',()=>{
 const app=['App.tsx','Root.tsx','main.tsx'].map(file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8')).join('\n');
 const planner=readFileSync(new URL('../src/hunt/HuntPlanner.tsx',import.meta.url),'utf8');
 const map=readFileSync(new URL('../src/hunt/HuntPositionMap.tsx',import.meta.url),'utf8');
 assert.match(app,/<HuntPlanner entries=\{visible\}/);
 assert.match(planner,/<HuntPositionMap entries=\{entries\}/);
 assert.match(map,/entriesSource.current.addFeatures\(entryMapFeatures\(entries\)\)/);
 assert.match(map,/source:entriesSource.current,declutter:true,style:/);
});

test('place names outrank routes and selected labels stay visible at overview zoom',()=>{
 const [landmark,route]=entryMapFeatures([
  entry('Tiik','place','Point',[24.9,58.6]),
  entry('Siht','line','LineString',[[24.9,58.6],[24.91,58.61]]),
 ]);
 const point=entryMapStyle(landmark,10);
 const line=entryMapStyle(route,7)[1];
 assert.equal(point.getText().getFont(),'500 14px system-ui');
 assert.equal(point.getText().getStroke().getWidth(),2.4);
 assert.equal(point.getText().getBackgroundFill(),null);
 assert.equal(line.getText().getFont(),'500 13px system-ui');
 assert.ok(point.getZIndex()>line.getZIndex());
 assert.equal(entryMapStyle(route,8)[1].getText(),null);
 assert.equal(entryMapStyle(landmark,18).getText(),null);
 const selected=entryMapStyle(route,30,'Siht')[1];
 assert.equal(selected.getText().getText(),'Siht');
 assert.equal(selected.getText().getBackgroundFill().getColor(),'#fff');
 assert.deepEqual(selected.getText().getPadding(),[3,6,3,6]);
 assert.ok(selected.getZIndex()>point.getZIndex());
});
