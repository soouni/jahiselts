import {useEffect,useRef,useState} from 'react';
import {publishGuestFix,withdrawGuestFix} from './api';

type Fix={coords:[number,number];at:number};

export function useGuestSharing(token:string,available:boolean,online:boolean,fix:Fix|null){
 const [active,setActive]=useState(false),[sentAt,setSentAt]=useState(0);
 const [now,setNow]=useState(Date.now);
 const allowed=useRef(false),pending=useRef<Promise<void>|null>(null),generation=useRef(0),lastAttempt=useRef(0);
 function start(){
  if(!available||!online)return;
  generation.current++;lastAttempt.current=0;allowed.current=true;setSentAt(0);setActive(true);
 }
 function stop(){
  if(!allowed.current)return;
  allowed.current=false;generation.current++;setActive(false);setSentAt(0);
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
  window.addEventListener('pagehide',leave);
  return ()=>{window.removeEventListener('pagehide',leave);stop();};
 },[token]);
 useEffect(()=>{
  const timer=window.setInterval(()=>setNow(Date.now()),3000);
  return ()=>clearInterval(timer);
 },[]);
 useEffect(()=>{
  if(!active||!available||!online)return;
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
 return {active,start,stop,now,sending:active&&online&&sentAt>0&&now-sentAt<30000};
}
