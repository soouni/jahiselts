import {useEffect,useState} from 'react';
import type Map from 'ol/Map';

export function MapCompass({map}:{map:Map}){
 const [rotation,setRotation]=useState(()=>map.getView().getRotation());
 useEffect(()=>{
  const view=map.getView(),update=()=>setRotation(view.getRotation());
  update();view.on('change:rotation',update);
  return()=>view.un('change:rotation',update);
 },[map]);
 return <button type="button" className="map-compass" aria-label="Ilmakaared. Pööra kaart põhjaga üles" title="Ilmakaared · vajuta, et põhi oleks üleval" onClick={()=>map.getView().animate({rotation:0,duration:250})}>
  <svg className="map-compass-compact" viewBox="0 0 32 32" aria-hidden="true">
   <g transform={`rotate(${rotation*180/Math.PI} 16 16)`}>
    <path d="M16 8 11 17 16 15 21 17Z" fill="#aa3e36"/>
    <path d="M16 24 11 17 16 18.5 21 17Z" fill="#527160"/>
   </g>
   <text x={16+12*Math.sin(rotation)} y={16-12*Math.cos(rotation)} textAnchor="middle" dominantBaseline="central" fill="#254435" fontSize="7.5" fontWeight="800">N</text>
  </svg>
 </button>;
}
