import {useEffect,useState} from 'react';
import {loadParnjoeForecast,readWeatherCache,weatherIsStale,type WeatherForecast} from '../weather';
import {windCardinal,type WindReading} from '../hunt/wind';

const clock=new Intl.DateTimeFormat('et-EE',{timeZone:'Europe/Tallinn',hour:'2-digit',minute:'2-digit'});
const speed=new Intl.NumberFormat('et-EE',{maximumFractionDigits:1});
const HOUR=3600000;
const HOURS_AHEAD=6;

function browserStorage(){try{return window.localStorage;}catch{return undefined;}}

export function useMapWindForecast(enabled:boolean,online:boolean){
 const [forecast,setForecast]=useState<WeatherForecast|null>(null);
 const [step,setStep]=useState(0),[now,setNow]=useState(Date.now);
 const [loading,setLoading]=useState(false),[failed,setFailed]=useState(false),[refresh,setRefresh]=useState(0);

 useEffect(()=>{
  if(!enabled)return;
  const storage=browserStorage();
  if(storage)setForecast(old=>readWeatherCache(storage)??old);
  setStep(0);setNow(Date.now());
  const clockTimer=window.setInterval(()=>setNow(Date.now()),30000);
  const refreshTimer=window.setInterval(()=>setRefresh(v=>v+1),15*60*1000);
  return ()=>{window.clearInterval(clockTimer);window.clearInterval(refreshTimer);};
 },[enabled]);

 useEffect(()=>{
  if(!enabled||!online){setLoading(false);return;}
  const controller=new AbortController();
  const timeout=window.setTimeout(()=>controller.abort(),12000);
  let live=true;
  setLoading(true);setFailed(false);
  loadParnjoeForecast(controller.signal,browserStorage()).then(data=>{
   if(live){setForecast(data);setNow(Date.now());}
  }).catch(()=>{if(live)setFailed(true);})
   .finally(()=>{window.clearTimeout(timeout);if(live)setLoading(false);});
  return ()=>{live=false;window.clearTimeout(timeout);controller.abort();};
 },[enabled,online,refresh]);

 const time=(Math.floor(now/HOUR)+step)*HOUR;
 const hour=forecast?.hours.find(h=>h.time===time/1000);
 const stale=forecast&&weatherIsStale(forecast,now);
 const reading:WindReading|null=forecast&&!stale&&hour&&hour.wind!==null&&hour.direction!==null
  ? {speed:hour.wind,direction:hour.direction,time:new Date(time).toISOString(),fetchedAt:forecast.fetchedAt}
  : null;
 const message=reading
  ? (!online||failed?'Salvestatud prognoos':'')
  : loading?'Laadin prognoosi…'
  : !online?'Võrguühendus puudub.'
  : failed?'Prognoosi ei saanud laadida.'
  : stale?'Prognoos on aegunud.'
  : 'Selle tunni tuuleandmed puuduvad.';
 return {step,setStep,time,reading,now,message};
}

export function MapWindSlider({forecast,id='map-wind-slider'}:{forecast:ReturnType<typeof useMapWindForecast>;id?:string}){
 const {step,setStep,time,reading,message}=forecast;
 const hour=clock.format(time);
 const selection=`${step===0?'See tund':'+'+step+' h'} · ${hour}`;
 return <section className="map-wind-slider" id={id} aria-label="Pärnjõe tuuleprognoos">
  <div><strong>{selection}</strong><span>{reading&&(reading.speed<0.3?'Tuulevaikus':`${windCardinal(reading.direction)} · ${speed.format(reading.speed)} m/s`)}</span></div>
  <input type="range" min={0} max={HOURS_AHEAD} step={1} value={step} onChange={e=>setStep(Number(e.target.value))}
   aria-label="Tuuleprognoosi tund" aria-valuetext={selection}/>
  <div><small>See tund</small><a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a><small>+6 h</small></div>
  {message&&<small role="status">{message}</small>}
 </section>;
}
