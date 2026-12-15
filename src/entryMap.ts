import type {FeatureLike} from 'ol/Feature.js';
import Feature from 'ol/Feature.js';
import GeoJSON from 'ol/format/GeoJSON.js';
import {Fill,Stroke,Style,Circle as CircleStyle,Text,Icon} from 'ol/style.js';
import {isWaterSymbol,placeSymbolSize,placeTypes,symbolType,symbolUrl} from './placeSymbols.ts';
import {mapColor,colorOutline,mapWidth} from './mapColors.ts';
import type {Entry,Kind} from './types.ts';
import {label} from './types.ts';
const pointIcons=Object.fromEntries(placeTypes.map(t=>[t,new Icon({src:symbolUrl(t),declutterMode:isWaterSymbol(t)?'obstacle':undefined,width:placeSymbolSize(t),height:placeSymbolSize(t)})]));
const selectedPointIcons=Object.fromEntries(placeTypes.map(t=>[t,new Icon({src:symbolUrl(t,true),declutterMode:isWaterSymbol(t)?'obstacle':undefined,width:placeSymbolSize(t,true),height:placeSymbolSize(t,true)})]));

export function entryMapStyle(f:FeatureLike,res:number,selectedEntryId?:string,photo=false){
 const kind=f.get('kind') as Kind,color=mapColor(kind,f.get('color')),named=kind==='area'||kind==='line';
 const width=mapWidth(kind,f.get('stroke_width')),house=kind==='place';
 const selected=selectedEntryId!==undefined&&f.get('entryId')===selectedEntryId,type=symbolType(f.get('objectType'));
 const line=kind==='line',zIndex=selected?2:line?-1:0;
 const name=f.get('label');
 const text=name&&(selected||res<(line?8:18))?new Text({
  text:(kind==='sign'?'↟ ':kind==='observation'?'◉ ':'')+name,
  offsetY:house?-(placeSymbolSize(type,selected)/2+8):line?(selected?-12:-9):-18,
  font:selected?'600 14px system-ui':line?'500 13px system-ui':'500 14px system-ui',
  fill:new Fill({color:'#162f28'}),
  stroke:selected||photo?undefined:new Stroke({color:'rgba(255,255,255,.94)',width:2.4}),
  backgroundFill:selected||photo?new Fill({color:selected?'#fff':'rgba(249,250,242,.94)'}):undefined,
  padding:selected?[3,6,3,6]:photo?[2,4,2,4]:undefined,
 }):undefined;
 const mainStyle=new Style({
  zIndex,text,
  stroke:new Stroke({color,width,lineDash:kind==='sign'?[6,4]:undefined}),
  fill:new Fill({color:kind==='area'?color+'20':'rgba(124,72,148,.08)'}),
  image:house?(selected?selectedPointIcons[type]:pointIcons[type]):new CircleStyle({
   radius:kind==='observation'?8:7,
   fill:new Fill({color}),
   stroke:new Stroke({color:'#fff',width:selected?3:1}),
  }),
 });
 return named?[new Style({zIndex:zIndex-1,stroke:new Stroke({color:colorOutline(color),width:width+(selected?3:1.5)})}),mainStyle]:mainStyle;
}
const format=new GeoJSON();
export function entryMapFeatures(entries:Entry[]):Feature[]{
 return entries.filter(e=>!e.deleted_at).map(e=>format.readFeature({type:'Feature',geometry:e.geometry,properties:{kind:e.kind,objectType:e.properties.type,label:label(e),entryId:e.id,color:mapColor(e.kind,e.properties.color),stroke_width:mapWidth(e.kind,e.properties.stroke_width)}},{dataProjection:'EPSG:4326',featureProjection:'EPSG:3857'}) as Feature);
}
