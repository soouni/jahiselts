import {isNativeGpsApp} from './nativeGps';
import clubLogo from '../assets/parnjoe-jahiselts.webp';
import {useEffect,useMemo,useRef,useState} from 'react';
import {CloudSun,Download,Info,LocateFixed,LogOut,Navigation,Ruler,Users,Wind,X} from 'lucide-react';
import {Modal} from '../ui/Modal';
import {useGuestSharing} from './useGuestSharing';
import {liveFixFresh} from './session';
import {MapCanvas,type HuntMapMarker,type MapHandle} from '../Map';
import {distanceAndBearing} from '../hunt/navigation';
import {directionsUrl} from '../hunt/parking';
import {GuestError,fetchGuestSnapshot} from './api';
import {loadParnjoeForecast,nextWeatherHours,readWeatherCache,weatherDescription,type WeatherForecast} from '../weather';
import {parnjoeWindUrl,type WindReading} from '../hunt/wind';
import {compassWord,guestProblem,isDriver,roleLabel,privateGuestSnapshot,saveGuestSession,type GuestSnapshot} from './session';
import {lineNeighbours,type Neighbour} from './neighbours';

const REFRESH_MS=12000;
// Kaardi sobitamisel jäetakse ruumi päisele, tööriistadele (vasakul), GPS-nupule (paremal) ja alumisele kastile, et ükski koht ei jääks nende alla.
const FIT_PADDING:[number,number,number,number]=[250,120,330,100];
const noop=()=>{};
type Sheet='list'|'weather'|null;
type OfflineState={completed:number;failed:number;total:number;done:boolean}|null;
type Props={token:string;initial:GuestSnapshot;initialPositionId:string|null;initialSavedAt?:number;onExit:(notice?:string)=>void};
/** Jahikoodiga külalise vaade: ainult vaatamine. Siit ei tehta ühtki andmebaasi kirjutust ega jagata asukohta. */
export function GuestHunt({token,initial,initialPositionId,initialSavedAt=Date.now(),onExit}:Props){
 const map=useRef<MapHandle>(null);
 const [fullSnapshot,setSnapshot]=useState(initial),[myId,setMyId]=useState<string|null>(initialPositionId);
 const [base,setBase]=useState('hybriid'),[sheet,setSheet]=useState<Sheet>(initial.positions.some(p=>p.id===initialPositionId)?null:'list'),[selectedId,setSelectedId]=useState<string|null>(null);
 const [online,setOnline]=useState(navigator.onLine),[syncedAt,setSyncedAt]=useState(initialSavedAt),[stale,setStale]=useState(false),[toast,setToast]=useState('');
 const [distanceOn,setDistanceOn]=useState(false),[windVisible,setWindVisible]=useState(false);
 const [weather,setWeather]=useState<WeatherForecast|null>(()=>readWeatherCache(localStorage)),[weatherError,setWeatherError]=useState('');
 const [windReading,setWindReading]=useState<WindReading|null>(null),[windError,setWindError]=useState('');
 const [fix,setFix]=useState<{coords:[number,number];accuracy:number;at:number}|null>(null),[gpsError,setGpsError]=useState(''),[gpsOn,setGpsOn]=useState(false);
 const [offline,setOffline]=useState<OfflineState>(null);
 const expiresAt=Date.parse(fullSnapshot.expires_at);
 const snapshot=useMemo(()=>online&&!stale?fullSnapshot:privateGuestSnapshot(fullSnapshot,myId),[online,stale,fullSnapshot,myId]);
 const watch=useRef<number|null>(null),fitted=useRef(false);
 const canShare=token.startsWith('v2.')&&(isNativeGpsApp?fullSnapshot:snapshot).gps?.active===true;
 const sharing=useGuestSharing(token,canShare,online,fix,expiresAt);
 const [asked,setAsked]=useState(false);
 const askToShare=canShare&&online&&!asked;
 function consent(){
  setAsked(true);
  if(isNativeGpsApp){sharing.start();return;}
  if(!navigator.geolocation){setGpsError('See brauser ei toeta GPS-asukohta.');return;}
  sharing.start();
  if(watch.current===null)toggleGps();
 }
 useEffect(()=>{saveGuestSession(sessionStorage,{token,snapshot:fullSnapshot,savedAt:syncedAt,myPositionId:myId});},[token,fullSnapshot,syncedAt,myId]);
 useEffect(()=>{
  let alive=true,closed=false,inFlight=false;
  const expire=()=>{
   if(!Number.isFinite(expiresAt)||Date.now()>=expiresAt){if(!closed){closed=true;onExit(guestProblem('guest_expired'));}return true;}
   return false;
  };
  const refresh=async()=>{
   if(closed||expire()||inFlight||document.visibilityState!=='visible'||!navigator.onLine)return;
   inFlight=true;
   try{const fresh=await fetchGuestSnapshot(token);if(!alive||closed||expire())return;setSnapshot(fresh);setMyId(current=>current&&fresh.positions.some(p=>p.id===current)?current:null);setSyncedAt(Date.now());setStale(false);}
   catch(e){if(!alive||closed||expire())return;if(e instanceof GuestError&&e.code==='guest_expired'){closed=true;onExit(guestProblem('guest_expired'));return;}setStale(true);}
   finally{inFlight=false;}
  };
  void refresh();
  const expiry=window.setTimeout(expire,Math.max(0,expiresAt-Date.now()));
  const timer=window.setInterval(()=>void refresh(),REFRESH_MS);
  const wake=()=>{setOnline(navigator.onLine);if(!navigator.onLine){setStale(true);setSelectedId(null);}void refresh();};
  window.addEventListener('online',wake);window.addEventListener('offline',wake);window.addEventListener('focus',wake);document.addEventListener('visibilitychange',wake);
  return()=>{alive=false;clearInterval(timer);clearTimeout(expiry);window.removeEventListener('online',wake);window.removeEventListener('offline',wake);window.removeEventListener('focus',wake);document.removeEventListener('visibilitychange',wake);};
 },[token,expiresAt]);
 useEffect(()=>()=>{if(watch.current!==null)navigator.geolocation.clearWatch(watch.current);},[]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),7000);return()=>clearTimeout(t);},[toast]);
 useEffect(()=>{
  if(!windVisible)return;
  const controller=new AbortController();
  const load=async()=>{try{
   const response=await fetch(parnjoeWindUrl(),{signal:controller.signal});
   if(!response.ok)throw new Error();
   const data=await response.json();
   const speed=data?.current?.wind_speed_10m,direction=data?.current?.wind_direction_10m;
   if(typeof speed!=='number'||typeof direction!=='number')throw new Error();
   setWindReading({speed,direction,time:String(data.current.time||''),fetchedAt:Date.now()});setWindError('');
  }catch{if(!controller.signal.aborted){setWindError('Tuuleandmeid ei saanud laadida.');setToast('Tuuleandmeid ei saanud laadida. Kontrolli võrku.');}}};
  void load();const timer=window.setInterval(()=>void load(),10*60*1000);
  return()=>{controller.abort();clearInterval(timer);};
 },[windVisible]);
 useEffect(()=>{
  if(sheet!=='weather')return;
  const controller=new AbortController();
  void loadParnjoeForecast(controller.signal,localStorage).then(value=>{setWeather(value);setWeatherError('');}).catch(()=>{if(!controller.signal.aborted)setWeatherError('Ilmateadet ei saanud laadida. Kontrolli võrku.');});
  return()=>controller.abort();
 },[sheet]);
 // Võrguta kaardi salvestamise edenemine tuleb teenusetöötajalt (offline-sw.js).
 useEffect(()=>{
  const worker=navigator.serviceWorker;if(!worker)return;
  const handle=(event:MessageEvent)=>{
   const data=event.data;if(!data||typeof data.type!=='string')return;
   if(data.type==='OFFLINE_MAP_PROGRESS')setOffline({completed:Number(data.completed)||0,failed:Number(data.failed)||0,total:Number(data.total)||0,done:false});
   if(data.type==='OFFLINE_MAP_READY'){const m=data.metadata||{};setOffline({completed:Number(m.completed)||0,failed:Number(m.failed)||0,total:Number(m.total)||0,done:true});setToast(Number(m.failed)>0?'Kaart salvestati osaliselt: '+m.failed+' kaardilõiku jäi laadimata.':'Kaart on salvestatud. Aju ala kaart töötab nüüd ka ilma levita.');}
   if(data.type==='OFFLINE_MAP_ERROR'){setOffline(null);setToast('Kaardi salvestamine ebaõnnestus. Proovi uuesti, kui võrk on parem.');}
  };
  worker.addEventListener('message',handle);return()=>worker.removeEventListener('message',handle);
 },[]);
 const mine=useMemo(()=>snapshot.positions.find(p=>p.id===myId)||null,[snapshot,myId]);
 useEffect(()=>{if(!mine&&snapshot.positions.length)setSheet(current=>current==='weather'?current:'list');},[mine,snapshot.positions.length]);
 const selected=snapshot.positions.find(p=>p.id===selectedId)||null;
 // Kaardil on kõik paigutatud inimesed: küttide kohad ja ajajate sisenemiskohad (ajajad teise värviga).
 const markers:HuntMapMarker[]=useMemo(()=>[
  ...snapshot.positions.map(p=>({id:p.id,name:p.name,role:p.role,coordinates:p.coordinates,positionNumber:p.number,isMine:p.id===myId})),
  ...(snapshot.gps?.active?snapshot.gps.live.filter(p=>liveFixFresh(p,sharing.now)).map(p=>({id:p.id,name:p.name+' · GPS',role:'guest',coordinates:p.coordinates,live:true})):[]),
 ],[snapshot,myId,sharing.now]);
 useEffect(()=>{if(fitted.current||!markers.length)return;const t=setTimeout(()=>{map.current?.fitHunt(FIT_PADDING);fitted.current=true;},400);return()=>clearTimeout(t);},[markers.length]);
 const toMine=mine&&fix?distanceAndBearing(fix.coords,mine.coordinates):null;
 /** Kütiliini naabrid vasakul ja paremal käel (näoga aju poole). Ajajad liiguvad, seetõttu neid naabriks ei loeta. */
 const line=useMemo(()=>mine?.role==='hunter'?lineNeighbours(snapshot.positions.filter(p=>p.role==='hunter'),mine.id,snapshot.drive?.area):null,[snapshot,mine]);
 function toggleGps(){
  if(watch.current!==null){sharing.stop();navigator.geolocation.clearWatch(watch.current);watch.current=null;setGpsOn(false);setFix(null);map.current?.clearGps();return;}
  if(!navigator.geolocation){setGpsError('See brauser ei toeta GPS-asukohta.');return;}
  setGpsError('');setGpsOn(true);let first=true;
  watch.current=navigator.geolocation.watchPosition(position=>{
   const coords:[number,number]=[position.coords.longitude,position.coords.latitude];
   setFix({coords,accuracy:position.coords.accuracy,at:position.timestamp});
   if(first){first=false;map.current?.locate(coords,position.coords.accuracy);}else map.current?.showGps(coords,position.coords.accuracy);
  },error=>{sharing.stop();setGpsError(error.code===1?'Asukohaluba on keelatud. Luba brauserile asukoha kasutamine.':'GPS-asukohta ei saanud määrata.');if(watch.current!==null)navigator.geolocation.clearWatch(watch.current);watch.current=null;setGpsOn(false);setFix(null);},{enableHighAccuracy:true,maximumAge:5000,timeout:20000});
 }
 /** Salvestab aju ala (või selle puudumisel jahipiirkonna) aluskaardi ja rakenduse failid telefoni. Käivitub ainult nupust, et mobiilset andmemahtu ei kulutataks küsimata. */
 function saveOfflineMap(){
  const controller=navigator.serviceWorker?.controller;
  if(!controller){setToast('Võrguta kaart ei ole selles brauseris veel valmis. Laadi leht uuesti ja proovi siis.');return;}
  if(!navigator.onLine){setToast('Kaardi salvestamiseks on vaja võrguühendust.');return;}
  const urls=map.current?.offlineUrls(snapshot.drive?.area||null)||[];
  if(!urls.length){setToast('Salvestatavate kaardilõikude loendit ei saanud koostada. Oota, kuni kaart on laadinud.');return;}
  const scope=new URL(import.meta.env.BASE_URL,location.href);
  controller.postMessage({type:'CACHE_APP_SHELL',urls:[scope.href,new URL('data/boundary.geojson',scope).href,new URL('data/wmts.xml',scope).href,...performance.getEntriesByType('resource').map(entry=>entry.name)]});
  setOffline({completed:0,failed:0,total:urls.length,done:false});
  controller.postMessage({type:'CACHE_MAP_PACKAGE',urls,name:'Jahiala',base});
 }
 const open=(next:Sheet)=>{setSelectedId(null);setSheet(current=>current===next?null:next);};
 const meters=(value:number)=>value<1000?Math.round(value)+' m':(value/1000).toFixed(1)+' km';
 const beside=(neighbour:Neighbour|null)=>{const p=neighbour&&snapshot.positions.find(position=>position.id===neighbour.id);return p&&neighbour?p.name+' (K'+p.number+', '+meters(neighbour.meters)+')':'pole kedagi, oled liini otsas';};
 const baseName=base==='kaart'?'Kaart':base==='foto'?'Ortofoto':'Hübriid';
 const title=snapshot.hunt.title+(snapshot.drive?' · '+snapshot.drive.sequence+'. '+snapshot.drive.title:'');
 const walking=mine?directionsUrl(mine.coordinates,'walking'):null,driving=mine?directionsUrl(mine.coordinates,'driving'):null;
 const saving=Boolean(offline&&!offline.done);
 const placeWord=(role:string)=>isDriver(role)?'sisenemiskoht':'koht';
 return <main className="hunt-active guest-hunt">
  <MapCanvas ref={map} huntDriveArea={snapshot.drive?.area||null} huntMarkers={markers} wind={windVisible?{reading:windReading,error:windError,now:Date.now()}:undefined} huntDistanceOn={distanceOn} huntMode huntMoving={false} huntCanDrag={false} onHuntDrag={noop} onHuntSelect={id=>{setSheet(null);setSelectedId(id);}} onHuntPlace={noop} measuring={false} onCloseMeasure={noop} searchResult={null} onClearSearch={noop} entries={[]} base={base} boundaryVisible drawing={null} drawingColor="#173e32" drawingWidth={3} drawType="Point" editGeometry={null} onGeometry={noop} onSelect={noop} onReady={noop} onError={setToast}/>
  <header className="topbar"><div className="brand guest-brand"><img className="brand-logo" src={clubLogo} width={42} height={46} alt=""/><div><strong>Pärnjõe</strong><span>JAHIVAADE</span></div></div><div className="topactions"><button className="login" onClick={()=>{if(window.confirm('Sulgeda jahivaade? Uuesti avamiseks on vaja jahikoodi.')){sharing.stop();onExit();}}}><LogOut size={17}/><span>Välju</span></button></div></header>
  <div className="hunt-statusbar"><span className={`connection-dot ${online&&!stale?'is-online':'is-offline'}`}/><strong>{title}</strong><span>{online&&!stale?'Ainult vaatamine':'Salvestatud vaade · '+new Date(syncedAt).toLocaleTimeString('et-EE',{hour:'2-digit',minute:'2-digit'})}</span></div>
  <div className="basemap basemap-cycle"><button type="button" className="basemap-cycle-button" aria-label={`Aluskaart: ${baseName}. Vajuta kaardi vahetamiseks.`} title={`Aluskaart: ${baseName}`} onClick={()=>setBase(current=>current==='kaart'?'foto':current==='foto'?'hybriid':'kaart')}><svg className="basemap-layer-svg" viewBox="0 0 48 48" aria-hidden="true" fill="none"><path d="M24 6 42 21 24 35 6 21 24 6Z" fill="currentColor"/><path d="M7 29 24 42 41 29" stroke="currentColor" strokeWidth="5" strokeLinecap="square" strokeLinejoin="miter"/></svg><span className="tool-caption">{baseName}</span></button></div>
  <div className="guest-tools" role="group" aria-label="Kaardi tööriistad">
   {windVisible&&windReading&&<span className="guest-chip" role="status">Tuul {windReading.speed.toFixed(1)} m/s · {Math.round(windReading.direction)}°</span>}
   <button type="button" aria-pressed={windVisible} onClick={()=>setWindVisible(v=>!v)}><Wind size={19}/>Tuul</button>
   <button type="button" aria-label="Näita küttide vahemaid kaardil" title="Näita küttide vahemaid kaardil" aria-pressed={distanceOn} onClick={()=>setDistanceOn(v=>!v)}><Ruler size={19}/>Vahemaad</button>
   <button type="button" aria-label="Ilmateade" aria-pressed={sheet==='weather'} onClick={()=>open('weather')}><CloudSun size={19}/>Ilm</button>
   <button type="button" disabled={saving} aria-label="Salvesta aju ala kaart võrguta kasutamiseks" title="Salvesta aju ala kaart võrguta kasutamiseks" aria-describedby={offline?'guest-offline-status':undefined} onClick={saveOfflineMap}><Download size={19}/>{saving?'Salvestan…':'Salvesta kaart'}</button>
   {offline&&<span id="guest-offline-status" className="guest-chip" role="status">{offline.done?(offline.failed?offline.completed+'/'+offline.total+' lõiku, '+offline.failed+' puudu':'Kaart töötab ilma levita'):(offline.completed+offline.failed)+'/'+offline.total+' kaardilõiku'}</span>}
  </div>
  <button type="button" className={`hunt-gps-toggle${gpsOn?' is-active':''}`} aria-pressed={gpsOn} title="Näita minu asukohta" aria-label="Näita minu asukohta kaardil" onClick={toggleGps}><LocateFixed size={22}/><span>GPS</span></button>
  {(selected||sheet)&&<section className="hunt-sheet guest-sheet" aria-label={selected?'Valitud jahikoht':sheet==='weather'?'Pärnjõe ilmateade':'Jahi paigutus'}>
   <button type="button" className="iconbtn guest-sheet-close" aria-label="Sulge" onClick={()=>{setSelectedId(null);setSheet(null);}}><X size={20}/></button>
   {selected?<>
    <h2>K{selected.number} · {selected.name}</h2><p className="muted">{roleLabel(selected.role)}{isDriver(selected.role)?' · sisenemiskoht':''}{selected.id===myId?' · sinu '+placeWord(selected.role):''}</p>
    {selected.id===myId?<button type="button" onClick={()=>{setMyId(null);setSelectedId(null);}}>See ei ole minu koht</button>:<button type="button" className="primary full" onClick={()=>{setMyId(selected.id);setSelectedId(null);}}>See olen mina</button>}
   </>:sheet==='weather'?<>
    <h2>Pärnjõe ilmateade</h2>
    <p className="muted">Open-Meteo prognoos · Pärnjõe piirkond</p>
    {weatherError&&<p role="alert" className="notice">{weatherError}</p>}
    <div className="guest-weather">{nextWeatherHours(weather,Date.now()).map(h=><div key={h.time}><strong>{new Date(h.time*1000).toLocaleTimeString('et-EE',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Tallinn'})}</strong><span>{h.temperature===null?'–':Math.round(h.temperature)+' °C'}</span><span>{h.wind===null?'–':h.wind.toFixed(1)+' m/s'}</span><span>{weatherDescription(h.code)}</span></div>)}</div>
    {!weather&&!weatherError&&<p>Laadin ilmateadet…</p>}
   </>:<>
    <h2>{snapshot.positions.length?'Vali oma nimi':'Paigutus puudub'}</h2>
    {stale&&<p role="alert" className="notice">Paigutuse uuendamine ebaõnnestus. Kontrolli võrguühendust; proovin automaatselt uuesti.</p>}
    {!snapshot.positions.length&&<p className="muted">{online&&!stale?'Jahijuht ei ole selles ajus veel kedagi kaardile paigutanud. Vaade uueneb ise.':'Teiste osalejate paigutust näed võrguühenduse taastudes.'}</p>}
    <div className="guest-list">{snapshot.positions.map(p=><button type="button" key={p.id} className={isDriver(p.role)?'is-driver':undefined} aria-pressed={p.id===myId} onClick={()=>{setMyId(p.id);setSheet(null);}}><strong>K{p.number}</strong><span>{p.name}</span><small>{p.id===myId?'✓ Minu '+placeWord(p.role):roleLabel(p.role)}</small></button>)}</div>
   </>}
  </section>}
  <nav className="bottomnav hunt-dock guest-dock" aria-label="Jahivaate tööriistad">
   <button aria-pressed={sheet==='list'} onClick={()=>open('list')}><Users/><span>{mine?mine.name:'Vali oma nimi'}</span></button>
   <button className="add" onClick={()=>{setSelectedId(null);if(!mine){setSheet('list');return;}setSheet(null);map.current?.fitHunt(FIT_PADDING);}}><Navigation/><span>{mine?'K'+mine.number:'Minu koht'}</span><small>{toMine?meters(toMine.meters):mine?'Vaata kaardil':'Vali nimi'}</small></button>
  </nav>
  {mine&&!selected&&!sheet&&<aside className="guest-mine" aria-label="Minu jahikoht">
   <strong>Sinu {placeWord(mine.role)}: K{mine.number}</strong>
   {isDriver(mine.role)&&<span>{roleLabel(mine.role)} · siit lähed ajusse</span>}
   {toMine&&<span>Kohani {meters(toMine.meters)} · {compassWord(toMine.bearing)}</span>}
   {line&&<span>{line.sided?'Vasakul':'Ühel pool'}: {beside(line.left)}</span>}
   {line&&<span>{line.sided?'Paremal':'Teisel pool'}: {beside(line.right)}</span>}
   <span className="guest-mine-links">{driving&&<a href={driving} target="_blank" rel="noopener noreferrer">Autoga lähemale ↗</a>}{walking&&<a href={walking} target="_blank" rel="noopener noreferrer">Jalgsi ↗</a>}</span>
  </aside>}
  {canShare&&asked&&<div className="guest-share-gps">
   {sharing.error&&<small role="alert">{sharing.error}</small>}
   {sharing.active&&<small role="status">{sharing.sending?'Asukoht on jagatud':!online?'Võrguühendus puudub':'Ootan GPS-i või ühendust'}</small>}
   <button type="button" onClick={()=>sharing.active?sharing.stop():consent()} disabled={(!online&&!sharing.active)||sharing.starting}>{sharing.active?'Peata jagamine':sharing.starting?'Käivitan GPS-i…':'Jaga asukohta'}</button>
  </div>}
  {askToShare&&<Modal title="Kas jagad oma asukohta selle jahi ajal?" onClose={()=>setAsked(true)}>
   <p>Sinu GPS-asukohta näevad selle jahi osalejad, ka jahikoodiga külalised. {isNativeGpsApp?'Jagamine jätkub ka lukustatud ekraaniga. ':''}Jagamise saad igal ajal peatada.</p>
   <div className="hunt-sheet-actions"><button type="button" className="primary" onClick={consent}>Jaga asukohta</button>
    <button type="button" onClick={()=>setAsked(true)}>Mitte praegu</button></div>
  </Modal>}
  {gpsError&&<div className="guest-gps-error" role="alert">{gpsError}</div>}
  <footer className="attribution"><a href="https://geoportaal.maaruum.ee/avaandmete-litsents" target="_blank" rel="noreferrer">{base==='kaart'?'Aluskaart':'Ortofoto'}: Maa- ja Ruumiamet</a><br/><a href="https://metadata.geoportaal.ee/geonetwork/srv/api/records/608db693-7eb4-40f0-a1c5-c54e3f109790" target="_blank" rel="noreferrer">Piir: EELIS, Keskkonnaagentuur · CC BY 4.0</a><br/><span>Kaart ei asenda jahijuhi ohutusjuhiseid.</span></footer>
  {toast&&<div role="status" className="toast"><Info size={18}/><span>{toast}</span><button onClick={()=>setToast('')} aria-label="Sulge teade"><X size={17}/></button></div>}
 </main>;
}
