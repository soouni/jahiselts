import {useEffect,useRef,useState} from 'react';
import {gpsUsable,type GpsFix} from '../hunt/reliability';

export function useMapFollow(onFix:(fix:GpsFix,first:boolean)=>void,onError:(message:string)=>void){
 const [active,setActive]=useState(false),[fix,setFix]=useState<GpsFix|null>(null);
 const watch=useRef<number|null>(null),generation=useRef(0);
 function clear(){
  generation.current++;
  if(watch.current!==null){navigator.geolocation?.clearWatch(watch.current);watch.current=null;}
 }
 function stop(){if(watch.current!==null){clear();setActive(false);setFix(null);}}
 function toggle(){
  if(watch.current!==null){stop();return;}
  if(!navigator.geolocation){onError('See brauser ei toeta asukoha määramist.');return;}
  const token=++generation.current;
  let first=true;
  setFix(null);setActive(true);
  watch.current=navigator.geolocation.watchPosition(p=>{
   if(token!==generation.current)return;
   const next:GpsFix={coords:[p.coords.longitude,p.coords.latitude],accuracy:p.coords.accuracy,at:p.timestamp};
   if(!gpsUsable(next,true))return;
   onFix(next,first);first=false;setFix(next);
  },error=>{
   if(token!==generation.current)return;
   if(error.code===1)stop();else setFix(null);
   onError(error.code===1?'Asukohaluba on keelatud. Luba brauserile asukoha kasutamine.':'GPS-asukohta ei saanud määrata.');
  },{enableHighAccuracy:true,maximumAge:5000,timeout:20000});
 }
 useEffect(()=>()=>{clear();},[]);
 return {active,fix,toggle,stop};
}
