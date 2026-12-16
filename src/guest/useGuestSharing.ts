import {useEffect,useRef,useState} from 'react';
import {isNativeGpsApp,nativeGuestGpsStatus,startNativeGuestGps,stopNativeGuestGps} from './nativeGps';
import {publishGuestFix,withdrawGuestFix} from './api';

type Fix={coords:[number,number];at:number};

export function useGuestSharing(token:string,available:boolean,online:boolean,fix:Fix|null,expiresAt:number){
 const [active,setActive]=useState(false),[sentAt,setSentAt]=useState(0);
 const [error,setError]=useState(''),[starting,setStarting]=useState(false);
 const [now,setNow]=useState(Date.now);
 const allowed=useRef(false),pending=useRef<Promise<void>|null>(null),generation=useRef(0),lastAttempt=useRef(0);
 function start(){
  if(!available||!online||allowed.current||pending.current)return;
  setError('');
  if(isNativeGpsApp){
   const epoch=++generation.current;
   allowed.current=true;
   setStarting(true);
   const request=Promise.resolve().then(()=>startNativeGuestGps(token,expiresAt)).then(status=>{
    if(epoch!==generation.current)return;
    allowed.current=status.active;
    setActive(status.active);setSentAt(status.sentAt||0);
   }).catch(()=>{
    if(epoch!==generation.current)return;
    allowed.current=false;setActive(false);
    setError('GPS-jagamine ei käivitunud. Kontrolli, kas äpil on asukohaluba.');
   }).finally(()=>{if(epoch===generation.current)setStarting(false);});
   pending.current=request;
   void request.finally(()=>{if(pending.current===request)pending.current=null;});
   return;
  }
  generation.current++;lastAttempt.current=0;allowed.current=true;setSentAt(0);setActive(true);
 }
 function stop(){
  if(!allowed.current)return;
  allowed.current=false;generation.current++;setActive(false);setSentAt(0);setStarting(false);
  if(isNativeGpsApp){
   // Ask the native plugin to cancel even if the OS permission prompt is still open.
   const old=pending.current;
   const withdrawal=stopNativeGuestGps().catch(()=>{}).then(()=>old).then(()=>{});
   pending.current=withdrawal;
   void withdrawal.finally(()=>{if(pending.current===withdrawal)pending.current=null;});
   return;
  }
  const old=pending.current;
  const withdraw=(old||Promise.resolve()).catch(()=>{}).then(()=>withdrawGuestFix(token)).catch(()=>{});
  pending.current=withdraw;
  void withdraw.finally(()=>{if(pending.current===withdraw)pending.current=null;});
 }
 useEffect(()=>{
  if(!available)stop();
 },[available]);
 useEffect(()=>{
  const leave=()=>stop();
  if(!isNativeGpsApp)window.addEventListener('pagehide',leave);
  return ()=>{window.removeEventListener('pagehide',leave);stop();};
 },[token]);
 useEffect(()=>{
  const timer=window.setInterval(()=>setNow(Date.now()),3000);
  return ()=>clearInterval(timer);
 },[]);
 useEffect(()=>{
  if(isNativeGpsApp||!active||!available||!online)return;
  const tick=()=>{
   if(!allowed.current||pending.current||!fix||document.hidden||Date.now()-fix.at>22000||Date.now()-lastAttempt.current<9000)return;
   lastAttempt.current=Date.now();
   const epoch=generation.current;
   const request=publishGuestFix(token,fix.coords,fix.at).then(()=>{
    if(allowed.current&&epoch===generation.current)setSentAt(fix.at);
   }).catch(()=>{});
   pending.current=request;
   void request.finally(()=>{if(pending.current===request)pending.current=null;});
  };
  tick();
  const timer=window.setInterval(tick,10000);
  return ()=>clearInterval(timer);
 },[active,available,online,fix,token]);
 useEffect(()=>{
  if(!isNativeGpsApp||!active)return;
  let alive=true,busy=false;
  async function check(){
   if(busy||!allowed.current)return;
   busy=true;
   const epoch=generation.current;
   try{
    const status=await nativeGuestGpsStatus();
    if(!alive||epoch!==generation.current)return;
    setSentAt(status.sentAt||0);
    if(!status.active){allowed.current=false;setActive(false);}
   }catch{/* No fresh acknowledgement: never claim that sharing continues. */}
   finally{busy=false;}
  }
  void check();
  const timer=window.setInterval(check,3000);
  window.addEventListener('focus',check);
  return ()=>{alive=false;clearInterval(timer);window.removeEventListener('focus',check);};
 },[active]);
 return {active,start,stop,now,error,starting,sending:active&&online&&sentAt>0&&now-sentAt<30000};
}
