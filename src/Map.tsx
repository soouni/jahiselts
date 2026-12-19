import {entryMapFeatures,entryMapStyle} from './entryMap';
import {manualPanInteraction,mapInteractions} from './mapInteractions';
import type {FeatureLike} from 'ol/Feature.js';
import {huntAreaStyles,markerObstacles,distanceLabelObstacle,distanceLabelAnchor} from './hunt/areaStyles';
import {WindOverlay,type WindOverlayState} from './hunt/WindOverlay';
import {huntMarkerUrl} from './hunt/markers';
import {MapCompass} from './MapCompass';
import {MeasureTool} from './MeasureTool';
import {forwardRef,useEffect,useId,useImperativeHandle,useRef,useState} from 'react';
import './ui/mapAccessibility.css';
import Map from 'ol/Map';import View from 'ol/View';import Feature from 'ol/Feature';import GeoJSON from 'ol/format/GeoJSON';import WMTSCapabilities from 'ol/format/WMTSCapabilities';
import WKT from 'ol/format/WKT';
import {transformExtent} from 'ol/proj';
import {X} from 'lucide-react';
import LineString from 'ol/geom/LineString';
import {lengthLabel} from './measurement';
import type {OfficialPlace} from './gazetteerSearch';
import type WMTS from 'ol/source/WMTS';import VectorSource from 'ol/source/Vector';import VectorLayer from 'ol/layer/Vector';import TileLayer from 'ol/layer/Tile';
import {createBasemapSource} from './basemaps';
import {colorOutline} from './mapColors';
import {Fill,Stroke,Style,Circle as CircleStyle,RegularShape,Text,Icon} from 'ol/style';import {Draw,Modify,DragPan} from 'ol/interaction';import {defaults as defaultControls,ScaleLine} from 'ol/control';import {fromLonLat,toLonLat,transform,get as getProjection} from 'ol/proj';import Point from 'ol/geom/Point';import Polygon from 'ol/geom/Polygon';import Circle from 'ol/geom/Circle';import {getPointResolution} from 'ol/proj';
import type {Entry,Geometry,Kind} from './types';import 'ol/ol.css';
import './projection';
const format=new GeoJSON();
export type HuntMapMarker={id:string;name:string;role:string;coordinates:[number,number];positionNumber?:number;isMine?:boolean;live?:boolean;stale?:boolean};
export type MapHandle={showParking:(coords:[number,number]|null)=>void;fit:()=>void;focus:(e:Entry)=>void;undo:()=>void;finish:()=>void;locate:(coords:number[],accuracy:number)=>void;recenter:(coords:number[],zoomIn?:boolean)=>void;clearGps:()=>void;showGps:(coords:number[],accuracy:number)=>void;boundaryCheck:(coords:number[],accuracy?:number)=>string;geometry:()=>Geometry|null;fitHunt:(padding?:[number,number,number,number])=>void;offlineUrls:(area?:{type:'Polygon';coordinates:[number,number][][]}|null)=>string[]};
type Props={phoneChrome?:boolean;onManualPan?:()=>void;selectedEntryId?:string;wind?:WindOverlayState;huntDriveArea?:{type:'Polygon';coordinates:[number,number][][]}|null;huntMarkers:HuntMapMarker[];huntDistanceOn:boolean;measuring:boolean;onCloseMeasure:()=>void;searchResult:OfficialPlace|null;onClearSearch:()=>void;entries:Entry[];base:string;boundaryVisible:boolean;drawing:Kind|null;drawingColor:string;drawingWidth:number;drawType:'Point'|'LineString'|'Polygon';editGeometry:Geometry|null;onGeometry:(g:Geometry)=>void;onSelect:(id:string)=>void;onHuntSelect:(id:string)=>void;onHuntPlace:(coords:[number,number])=>void;huntMode:boolean;huntMoving:boolean;huntCanDrag:boolean;onHuntDrag:(id:string,coords:[number,number])=>void;onReady:()=>void;onError:(s:string)=>void};
export const MapCanvas=forwardRef<MapHandle,Props>(function MapCanvas(p,ref){const keyboardHelpId=useId();const el=useRef<HTMLDivElement>(null),map=useRef<Map|null>(null),official=useRef(new VectorSource()),source=useRef(new VectorSource()),draft=useRef(new VectorSource()),gps=useRef(new VectorSource()),parkingSource=useRef(new VectorSource()),huntSource=useRef(new VectorSource()),huntAreaSource=useRef(new VectorSource()),huntDistanceSource=useRef(new VectorSource()),search=useRef(new VectorSource()),draw=useRef<Draw|null>(null),tiles=useRef<Record<string,TileLayer<WMTS>>>({});const callbacks=useRef(p);callbacks.current=p;const [tileProblem,setTileProblem]=useState('');const [mapInstance,setMapInstance]=useState<Map|null>(null);
useImperativeHandle(ref,()=>({showParking(coords){parkingSource.current.clear();if(!coords)return;const pt=fromLonLat(coords);parkingSource.current.addFeature(new Feature(new Point(pt)));const m=map.current;if(m){const height=m.getSize()?.[1]||600;m.getView().fit(new Point(pt),{padding:[80,30,Math.min(height*.6,height-120),30],maxZoom:16,duration:500});}},fitHunt(padding){const m=map.current;if(!m)return;const features=huntSource.current.getFeatures();if(!features.length)return;const extent=huntSource.current.getExtent();if(!extent||!extent.every(Number.isFinite))return;if(features.length===1){const geometry=features[0].getGeometry();if(geometry instanceof Point)m.getView().animate({center:geometry.getCoordinates(),zoom:15,duration:500});return;}m.getView().fit(extent,{padding:padding||[145,55,190,55],maxZoom:16,duration:550});},fit(){if(map.current&&!official.current.isEmpty())map.current.getView().fit(official.current.getExtent()!,{padding:[85,45,115,45],duration:500});},focus(e){const f=format.readFeature({type:'Feature',geometry:e.geometry},{dataProjection:'EPSG:4326',featureProjection:'EPSG:3857'}) as Feature;map.current?.getView().fit(f.getGeometry()!.getExtent(),{padding:[130,80,170,80],maxZoom:17,duration:450});},undo(){draw.current?.removeLastPoint();},finish(){draw.current?.finishDrawing();},geometry(){const f=draft.current.getFeatures()[0];return f?format.writeGeometryObject(f.getGeometry()!,{dataProjection:'EPSG:4326',featureProjection:'EPSG:3857'}) as Geometry:null;},recenter(c,zoomIn){const v=map.current?.getView();if(!v)return;v.cancelAnimations();if(zoomIn&&(v.getZoom()??0)<15)v.setZoom(15);v.setCenter(fromLonLat(c));},clearGps(){gps.current.clear();},showGps(c,a){const pt=fromLonLat(c);gps.current.clear();gps.current.addFeatures([new Feature(new Circle(pt,a/getPointResolution('EPSG:3857',1,pt))),new Feature(new Point(pt))]);},locate(c,a){const pt=fromLonLat(c);gps.current.clear();gps.current.addFeatures([new Feature(new Circle(pt,a/getPointResolution('EPSG:3857',1,pt))),new Feature(new Point(pt))]);map.current?.getView().animate({center:pt,zoom:16,duration:500});},boundaryCheck(c,a=0){const f=official.current.getFeatures()[0];if(!f)return 'Piir laadimata';const g=f.getGeometry()!.clone().transform('EPSG:3857','EPSG:3301') as any;const pt=transform(c,'EPSG:4326','EPSG:3301');const inside=g.intersectsCoordinate(pt);const ring=g.getLinearRing?.(0)||g;const near=ring.getClosestPoint(pt);if(Math.hypot(near[0]-pt[0],near[1]-pt[1])<=a)return 'Piiri lähedal · GPS ebatäpne';return inside?'Jahiala sees':'Väljaspool jahiala';},offlineUrls(area){const geometry=area?.type==='Polygon'?new Polygon(area.coordinates.map(ring=>ring.map(coord=>fromLonLat(coord)))):official.current.getFeatures()[0]?.getGeometry();if(!geometry)return [];const projection=getProjection('EPSG:3857');if(!projection)return [];const names=callbacks.current.base==='kaart'?['kaart']:callbacks.current.base==='foto'?['foto']:['foto','hybriid'];const byZoom=new globalThis.Map<number,string[]>();for(const name of names){const tileSource=tiles.current[name]?.getSource();const grid=tileSource?.getTileGrid();const urlFunction=tileSource?.getTileUrlFunction();if(!grid||!urlFunction)continue;for(let z=10;z<=15;z++){const zoomUrls=byZoom.get(z)||[];grid.forEachTileCoord(geometry.getExtent(),z,coord=>{const url=urlFunction(coord,1,projection);if(url)zoomUrls.push(url);});byZoom.set(z,zoomUrls);}}const urls=new Set<string>();for(let z=10;z<=15;z++)for(const url of byZoom.get(z)||[]){urls.add(url);if(urls.size>=2500)return [...urls];}return [...urls];}}),[]);
useEffect(()=>{let disposed=false;const boundaryLayer=new VectorLayer({source:official.current,style:[new Style({stroke:new Stroke({color:'#fff',width:6}),fill:new Fill({color:'rgba(27,76,57,.035)'})}),new Style({stroke:new Stroke({color:'#d97726',width:3})})]});
const entriesLayer=new VectorLayer({source:source.current,declutter:true,style:(f,res)=>entryMapStyle(f,res,callbacks.current.selectedEntryId,callbacks.current.base!=='kaart')});
const draftStyle=()=>{const color=callbacks.current.drawingColor,width=callbacks.current.drawingWidth;return [
 new Style({stroke:new Stroke({color:colorOutline(color),width:width+1.5})}),
 new Style({stroke:new Stroke({color,width}),fill:new Fill({color:color+'20'}),image:new CircleStyle({radius:7,fill:new Fill({color}),stroke:new Stroke({color:colorOutline(color),width:1.5})})})
];};
const draftLayer=new VectorLayer({source:draft.current,style:draftStyle});
const gpsLayer = new VectorLayer({source:gps.current,style:new Style({fill:new Fill({color:'rgba(38,126,231,.13)'}),stroke:new Stroke({color:'#2680eb',width:1}),image:new CircleStyle({radius:7,fill:new Fill({color:'#1976df'}),stroke:new Stroke({color:'#fff',width:1.5})})})});
const markerImage=(driver:boolean,isMine:boolean)=>{
 const fill=new Fill({color:isMine?'#f2b544':driver?'#8a5a14':'#176c52'}),stroke=new Stroke({color:isMine?'#173e32':'#fff',width:isMine?3:1.5});
 return driver?new RegularShape({points:4,radius:isMine?23:21,angle:Math.PI/4,declutterMode:'none',fill,stroke}):new CircleStyle({radius:isMine?18:16,declutterMode:'none',fill,stroke});
};
// zIndex 115: kohamärgid on vahemaade joonte (110) peal, et joon ei kataks koha numbrit.
const huntLayer=new VectorLayer({source:huntSource.current,declutter:'hunt',zIndex:115,style:f=>{
 const live=f.get('live'),stale=f.get('stale'),positionNumber=f.get('positionNumber'),isMine=f.get('isMine');
 if(typeof positionNumber==='number'){
  // Ajaja sisenemiskoht on pruun, et see ei seguneks kütiliini roheliste kohtadega.
  const driver=f.get('role')==='driver'||f.get('role')==='dog_driver';
  // declutterMode 'none': number ja nimi peavad olema alati näha, ka siis kui kohad on lähestikku või sildid kattuvad aju ala mõõtudega.
  const marker=new Style({
   // Ajaja on ruut, kütt ring: värvipime ei pea rohelist ja pruuni eristama. Oma koht on kollane tumeda äärisega (kontrast valge äärise vastu oli alla 3:1).
   image:markerImage(driver,isMine),
   text:new Text({text:'K'+positionNumber,font:'800 13px system-ui',declutterMode:'none',fill:new Fill({color:isMine?'#173e32':'#fff'})})
  });
  const name=new Style({text:new Text({text:(isMine?'MINA · ':'')+String(f.get('name')||''),offsetY:-28,font:'700 12px system-ui',declutterMode:'none',fill:new Fill({color:'#173e32'}),stroke:new Stroke({color:'#fff',width:4}),overflow:true})});
  return [marker,name];
 }
 return new Style({image:live?new CircleStyle({radius:9,declutterMode:'obstacle',fill:new Fill({color:stale?'#718078':'#167a59'}),stroke:new Stroke({color:'#fff',width:1.5})}):new Icon({src:huntMarkerUrl(f.get('role')),scale:.9,anchor:[.5,.5],declutterMode:'obstacle'}),text:new Text({text:f.get('name'),offsetY:live?-18:-36,font:'700 14px system-ui',fill:new Fill({color:stale?'#526b5f':'#173e32'}),stroke:new Stroke({color:'#fff',width:5})})});
}});
// Kohamärgid ja nende nimesildid takistustena teiste siltide paigutamisel.
const markerBoxes=()=>huntSource.current.getFeatures().flatMap(f=>markerObstacles((f.getGeometry() as Point).getCoordinates(),(f.get('isMine')?'MINA · ':'')+String(f.get('name')||'')));
// Vahemaa silt asub joone kõrval aju ala pool; sama arvutust kasutab külgede pikkuste siltide paigutus.
const distanceAnchor=(feature:FeatureLike,resolution:number)=>{const c=(feature.getGeometry() as LineString).getCoordinates();const area=huntAreaSource.current.getFeatures()[0]?.getGeometry();return distanceLabelAnchor(c[0],c[1],resolution,map.current?.getView().getRotation()||0,area instanceof Polygon?area.getInteriorPoint().getCoordinates():null,String(feature.get('distanceLabel')||''),markerBoxes());};
const huntDistanceLayer=new VectorLayer({source:huntDistanceSource.current,zIndex:110,style:(feature,resolution)=>{return [new Style({stroke:new Stroke({color:'#fff',width:6,lineDash:[9,7]})}),new Style({stroke:new Stroke({color:'#176c52',width:3,lineDash:[9,7]})}),new Style({geometry:new Point(distanceAnchor(feature,resolution)),text:new Text({text:feature.get('distanceLabel'),font:'bold 14px system-ui',fill:new Fill({color:'#173e32'}),backgroundFill:new Fill({color:'#fff'}),backgroundStroke:new Stroke({color:'#176c52',width:1}),padding:[5,8,5,8]})})];}});
const searchLayer=new VectorLayer({source:search.current,style:[new Style({stroke:new Stroke({color:'#fff',width:8})}),new Style({stroke:new Stroke({color:'#d72f79',width:4}),fill:new Fill({color:'rgba(215,47,121,.10)'}),image:new CircleStyle({radius:10,fill:new Fill({color:'#d72f79'}),stroke:new Stroke({color:'#fff',width:3})})})]});
const m=new Map({interactions:mapInteractions(),target:el.current!,view:new View({center:fromLonLat([24.887,58.638]),zoom:11}),controls:defaultControls({zoom:false,rotate:false,attribution:false}),layers:[new VectorLayer({source:parkingSource.current,zIndex:120,style:new Style({image:new CircleStyle({radius:15,fill:new Fill({color:"#173e32"}),stroke:new Stroke({color:"white",width:1.5})}),text:new Text({text:"P · Minu auto",offsetY:-27,font:"bold 14px system-ui",fill:new Fill({color:"#173e32"}),stroke:new Stroke({color:"white",width:4})})})}),boundaryLayer,entriesLayer,new VectorLayer({source:huntAreaSource.current,declutter:'hunt',style:(feature,resolution)=>huntAreaStyles(feature,resolution,{rotation:map.current?.getView().getRotation()||0,obstacles:[
 // Külje pikkuse silt ei tohi jääda kohamärgi, nimesildi ega küttide vahemaa sildi alla.
 ...markerBoxes(),
 ...huntDistanceSource.current.getFeatures().map(f=>distanceLabelObstacle(distanceAnchor(f,resolution)))]})}),draftLayer,gpsLayer,searchLayer,huntLayer,huntDistanceLayer]});map.current=m;setMapInstance(m);
if(callbacks.current.phoneChrome)m.addControl(new ScaleLine({className:"pj-scale",minWidth:50}));
m.addInteraction(manualPanInteraction(()=>callbacks.current.onManualPan?.()));
// Mouse drag is immediate; on touch a 450 ms long press activates dragging.
const viewport=m.getViewport();
if(!viewport)return;
let drag:{id:string;feature:Feature;start:[number,number];active:boolean;pointerId:number;touch:boolean;timer:number|null;moved:boolean}|null=null;
let suppressClick=false;
const dragPans=m.getInteractions().getArray().filter(i=>i instanceof DragPan);
const restorePan=()=>dragPans.forEach(i=>i.setActive(true));
const nearest=(event:PointerEvent)=>{
 const rect=viewport.getBoundingClientRect();const pixel:[number,number]=[event.clientX-rect.left,event.clientY-rect.top];
 return huntSource.current.getFeatures().map(feature=>{const point=(feature.getGeometry() as Point).getCoordinates();const p=m.getPixelFromCoordinate(point);return {feature,distance:Math.hypot(p[0]-pixel[0],p[1]-pixel[1])};}).filter(item=>item.distance<=34).sort((a,b)=>a.distance-b.distance)[0]?.feature;
};
const activateDrag=()=>{if(!drag)return;drag.active=true;dragPans.forEach(i=>i.setActive(false));};
const down=(event:PointerEvent)=>{
 if(!callbacks.current.huntMode||!callbacks.current.huntCanDrag||callbacks.current.huntMoving||callbacks.current.measuring||callbacks.current.drawing||event.button!==0)return;
 const feature=nearest(event);if(!feature)return;
 const id=feature.get('huntPositionId') as string;if(!id)return;
 drag={id,feature,start:[event.clientX,event.clientY],active:false,pointerId:event.pointerId,touch:event.pointerType!=='mouse',timer:null,moved:false};
 if(event.pointerType==='mouse')activateDrag();
 else drag.timer=window.setTimeout(activateDrag,450);
};
const move=(event:PointerEvent)=>{
 if(!drag||event.pointerId!==drag.pointerId)return;
 if(!drag.active){if(Math.hypot(event.clientX-drag.start[0],event.clientY-drag.start[1])>10){if(drag.timer!==null)clearTimeout(drag.timer);drag=null;}return;}
 event.preventDefault();event.stopPropagation();
 const rect=viewport.getBoundingClientRect();const coordinate=m.getCoordinateFromPixel([event.clientX-rect.left,event.clientY-rect.top]);
 if(!coordinate)return;
 (drag.feature.getGeometry() as Point).setCoordinates(coordinate);drag.moved=true;
};
const end=(event:PointerEvent)=>{
 if(!drag||event.pointerId!==drag.pointerId)return;
 if(drag.timer!==null)clearTimeout(drag.timer);
 const finished=drag;drag=null;restorePan();
 if(finished.active&&finished.moved){event.preventDefault();event.stopPropagation();suppressClick=true;
  const coordinate=(finished.feature.getGeometry() as Point).getCoordinates();const lonLat=toLonLat(coordinate);
  callbacks.current.onHuntDrag(finished.id,[lonLat[0],lonLat[1]]);
 }
};
viewport.addEventListener('pointerdown',down,true);
viewport.addEventListener('pointermove',move,true);
viewport.addEventListener('pointerup',end,true);
viewport.addEventListener('pointercancel',end,true);
m.on('singleclick',ev=>{if(suppressClick){suppressClick=false;return;}if(callbacks.current.drawing||callbacks.current.measuring)return;if(callbacks.current.huntMode){if(callbacks.current.huntMoving){const c=toLonLat(ev.coordinate);callbacks.current.onHuntPlace([c[0],c[1]]);return;}
const candidates=huntSource.current.getFeatures().map(feature=>{
 const pixel=m.getPixelFromCoordinate((feature.getGeometry() as Point).getCoordinates());
 return {id:feature.get('huntPositionId') as string,distance:Math.hypot(pixel[0]-ev.pixel[0],pixel[1]-ev.pixel[1])};
}).filter(candidate=>candidate.id&&candidate.distance<=42).sort((a,b)=>a.distance-b.distance);
if(candidates.length)callbacks.current.onHuntSelect(candidates[0].id);
return;}
m.forEachFeatureAtPixel(ev.pixel,f=>{const id=f.get('entryId');if(id){callbacks.current.onSelect(id);return true;}},{hitTolerance:12,layerFilter:l=>l===entriesLayer});});
fetch(import.meta.env.BASE_URL+'data/boundary.geojson').then(r=>{if(!r.ok)throw Error();return r.json();}).then(j=>{if(disposed)return;official.current.addFeatures(format.readFeatures(j,{dataProjection:'EPSG:4326',featureProjection:'EPSG:3857'}));if(!callbacks.current.searchResult&&!callbacks.current.measuring)m.getView().fit(official.current.getExtent()!,{padding:[90,50,110,50]});callbacks.current.onReady();}).catch(()=>callbacks.current.onError('Ametliku piiri laadimine ebaõnnestus.'));
fetch(import.meta.env.BASE_URL+'data/wmts.xml').then(r=>{if(!r.ok)throw Error();return r.text();}).then(xml=>{if(disposed)return;const cap=new WMTSCapabilities().read(xml);for(const name of ['kaart','foto','hybriid']){const s=createBasemapSource(cap,name);s.on('tileloaderror',()=>{if(!disposed&&tiles.current[name]?.getVisible())setTileProblem('Aluskaart ei lae. Kontrolli ühendust või vali teine aluskaart.');});s.on('tileloadend',()=>{if(!disposed&&tiles.current[name]?.getVisible())setTileProblem('');});const layer=new TileLayer({source:s,visible:name==='kaart'});tiles.current[name]=layer;m.getLayers().insertAt(['kaart','foto','hybriid'].indexOf(name),layer);}setBase(callbacks.current.base);}).catch(()=>{if(!disposed)setTileProblem('Aluskaardi kirjeldus ei avanenud. Laadi leht uuesti.');});
function setBase(b:string){for(const [name,l]of Object.entries(tiles.current))l.setVisible(name==='kaart'?b==='kaart':name==='foto'?b!=='kaart':b==='hybriid');}
return()=>{viewport.removeEventListener('pointerdown',down,true);viewport.removeEventListener('pointermove',move,true);viewport.removeEventListener('pointerup',end,true);viewport.removeEventListener('pointercancel',end,true);if(drag?.timer!==null&&drag?.timer!==undefined)clearTimeout(drag.timer);restorePan();disposed=true;m.setTarget(undefined);map.current=null;official.current.clear();};},[]);
useEffect(()=>{
 search.current.clear();const place=p.searchResult,m=map.current;if(!place||!m)return;
 let shape:import('ol/geom/Geometry').default=new Point(fromLonLat(place.coordinates));
 try{
  const raw=place.geometry;
  const parsed=raw?.format==='wkt'?new WKT().readGeometry(raw.value,{dataProjection:'EPSG:3301',featureProjection:'EPSG:3857'}):raw?.format==='geojson'?format.readGeometry(raw.value,{dataProjection:'EPSG:4326',featureProjection:'EPSG:3857'}):null;
  if(parsed&&parsed.getExtent().every(Number.isFinite))shape=parsed;
 }catch{/* The service's valid reference point remains usable if a shape is unavailable. */}
 search.current.addFeature(new Feature(shape));
 const target=shape.getType()==='Point'&&place.extent?transformExtent(place.extent,'EPSG:4326','EPSG:3857'):shape.getExtent();
 const size=m.getSize()||[window.innerWidth,window.innerHeight],desktop=size[0]>=1000;
 const padding=desktop?[180,80,175,380]:[205,35,180,35];
 const scale=Math.min(1,Math.max(size[1]-100,0)/(padding[0]+padding[2]));
 padding[0]*=scale;padding[2]*=scale;
 m.getView().fit(target,{padding,maxZoom:16,duration:450});
},[p.searchResult]);
useEffect(()=>{huntAreaSource.current.clear();if(p.huntMode&&p.huntDriveArea?.type==='Polygon'){try{huntAreaSource.current.addFeature(new Feature({geometry:new Polygon(p.huntDriveArea.coordinates.map(ring=>ring.map(coord=>fromLonLat(coord))))}));}catch(e){console.error('Aju ala:',e);}}},[p.huntMode,p.huntDriveArea]);
useEffect(()=>{huntSource.current.clear();huntSource.current.addFeatures(p.huntMarkers.map(person=>new Feature({geometry:new Point(fromLonLat(person.coordinates)),name:person.name,role:person.role,positionNumber:person.positionNumber,isMine:person.isMine,huntPositionId:person.live?undefined:person.id,live:person.live,stale:person.stale})));huntAreaSource.current.changed();},[p.huntMarkers]);
useEffect(()=>{
 huntDistanceSource.current.clear();
 // Külgede pikkuste sildid paigutatakse ümber, kui vahemaade jooned ilmuvad või kaovad.
 huntAreaSource.current.changed();
 if(!p.huntMode||!p.huntDistanceOn)return;
 const hunters=p.huntMarkers.filter(marker=>marker.role==='hunter');
 if(hunters.length<2)return;
 const points=hunters.map(marker=>transform(marker.coordinates,'EPSG:4326','EPSG:3301'));
 const connected=new Set<number>([0]);
 while(connected.size<hunters.length){
  let best:{from:number;to:number;distance:number}|null=null;
  for(const from of connected)for(let to=0;to<hunters.length;to++){
   if(connected.has(to))continue;
   const distance=Math.hypot(points[from][0]-points[to][0],points[from][1]-points[to][1]);
   if(!best||distance<best.distance)best={from,to,distance};
  }
  if(!best)break;
  const edge:{from:number;to:number;distance:number}=best;
  connected.add(edge.to);
  const geometry=new LineString([fromLonLat(hunters[edge.from].coordinates),fromLonLat(hunters[edge.to].coordinates)]);
  huntDistanceSource.current.addFeature(new Feature({geometry,distanceLabel:lengthLabel(edge.distance)}));
 }
},[p.huntMode,p.huntDistanceOn,p.huntMarkers]);
useEffect(()=>{source.current.changed();},[p.selectedEntryId]);
useEffect(()=>{source.current.clear();source.current.addFeatures(entryMapFeatures(p.entries));},[p.entries]);
useEffect(()=>{for(const [name,l]of Object.entries(tiles.current))l.setVisible(name==='kaart'?p.base==='kaart':name==='foto'?p.base!=='kaart':p.base==='hybriid');},[p.base]);
useEffect(()=>{map.current?.getLayers().getArray().find(l=>l instanceof VectorLayer&&l.getSource()===official.current)?.setVisible(p.boundaryVisible);},[p.boundaryVisible]);
useEffect(()=>{draft.current.changed();draw.current?.getOverlay().changed();},[p.drawingColor,p.drawingWidth]);
useEffect(()=>{const m=map.current;if(!m)return;draft.current.clear();if(!p.drawing)return;let modify:Modify|null=null;if(p.editGeometry){draft.current.addFeature(format.readFeature({type:'Feature',geometry:p.editGeometry},{dataProjection:'EPSG:4326',featureProjection:'EPSG:3857'}) as Feature);modify=new Modify({source:draft.current});m.addInteraction(modify);modify.on('modifyend',()=>{const f=draft.current.getFeatures()[0];callbacks.current.onGeometry(format.writeGeometryObject(f.getGeometry()!,{dataProjection:'EPSG:4326',featureProjection:'EPSG:3857'}) as Geometry);});}else{const d=new Draw({source:draft.current,type:p.drawType,style:()=>{const color=callbacks.current.drawingColor,width=callbacks.current.drawingWidth;return [new Style({stroke:new Stroke({color:colorOutline(color),width:width+1.5})}),new Style({stroke:new Stroke({color,width}),fill:new Fill({color:color+'20'}),image:new CircleStyle({radius:7,fill:new Fill({color}),stroke:new Stroke({color:colorOutline(color),width:1.5})})})];}});draw.current=d;m.addInteraction(d);d.on('drawstart',()=>draft.current.clear());d.on('drawend',ev=>callbacks.current.onGeometry(format.writeGeometryObject(ev.feature.getGeometry()!,{dataProjection:'EPSG:4326',featureProjection:'EPSG:3857'}) as Geometry));}return()=>{if(draw.current)m.removeInteraction(draw.current);if(modify)m.removeInteraction(modify);draw.current=null;draft.current.clear();};},[p.drawing,p.drawType,p.editGeometry]);
return <>{mapInstance&&p.wind&&<WindOverlay map={mapInstance} {...p.wind}/>} {mapInstance&&<MapCompass map={mapInstance}/>} {p.measuring&&mapInstance&&<MeasureTool map={mapInstance} onClose={p.onCloseMeasure}/>}<div ref={el} className="map" tabIndex={0} role="region" aria-label="Pärnjõe jahipiirkonna interaktiivne kaart" aria-describedby={keyboardHelpId}/><p id={keyboardHelpId} className="map-keyboard-help">Kaart: nooleklahvid liigutavad, + ja − suumivad. Tab viib järgmise nupuni.</p>{p.searchResult&&<div className="search-selection"><div><strong>{p.searchResult.name}</strong><small>{p.searchResult.type} · {p.searchResult.source}</small></div><button className="iconbtn" aria-label="Peida otsingutulemus" onClick={p.onClearSearch}><X size={20}/></button></div>}{tileProblem&&<div className="basemap-error" role="alert">{tileProblem}</div>}</>;});
