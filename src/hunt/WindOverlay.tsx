import {useEffect,useId,useState} from 'react';
import type Map from 'ol/Map';
import {windFlowDegrees,windIsCurrent,type WindReading} from './wind';
export type WindOverlayState={reading:WindReading|null;error:string;now:number};
export function WindOverlay({map,reading,error,now}:WindOverlayState&{map:Map}){
 const [rotation,setRotation]=useState(()=>map.getView().getRotation());
 const id=useId().replace(/[^a-zA-Z0-9_-]/g,'');
 useEffect(()=>{const view=map.getView(),update=()=>setRotation(view.getRotation());update();view.on('change:rotation',update);return()=>view.un('change:rotation',update);},[map]);
 const current=windIsCurrent(reading,now)&&!error;
 const calm=current&&reading!.speed<0.3;
 if(!current||calm)return null;
 return <svg className="wind-map-arrows" aria-hidden="true" width="100%" height="100%">
  <defs>
   <pattern id={id} width="160" height="160" patternUnits="userSpaceOnUse">
    <g transform={`translate(80 80) rotate(${windFlowDegrees(reading!.direction,rotation)})`}>
     <path d="M0-23 11-7H3v30h-6V-7h-8Z" fill="#71d5ff" stroke="#142331" strokeWidth="2.5" strokeLinejoin="round"/>
    </g>
   </pattern>
  </defs>
  <rect width="100%" height="100%" fill={`url(#${id})`}/>
 </svg>;
}
