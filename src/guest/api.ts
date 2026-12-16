import {CapacitorHttp} from '@capacitor/core';
import {isNativeGpsApp} from './nativeGps';
import backend from '../backend-config.json';
import {cleanSnapshot,type GuestSnapshot} from './session';

const url=import.meta.env.VITE_SUPABASE_URL||backend.url;
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||import.meta.env.VITE_SUPABASE_ANON_KEY||backend.publishableKey;
export const guestAvailable=Boolean(url&&key);
export class GuestError extends Error{code:string;constructor(code:string){super(code);this.code=code;}}
async function call(body:Record<string,unknown>){
 if(!guestAvailable)throw new GuestError('unavailable');
 if(isNativeGpsApp){
  let reply;
  try{
   // In the installed app, call just this one fixed endpoint through the native network stack.
   // Do not patch browser fetch globally or loosen the Edge Function's web-origin check.
   reply=await CapacitorHttp.post({url:backend.url+'/functions/v1/hunt-code',
    headers:{'Content-Type':'application/json',apikey:backend.publishableKey},
    data:body,connectTimeout:10000,readTimeout:10000,disableRedirects:true,responseType:'json'});
  }catch{throw new GuestError('network');}
  const data=typeof reply.data==='object'&&reply.data!==null?reply.data:{};
  if(reply.status<200||reply.status>=300)throw new GuestError(data.code||'unavailable');
  return data as {code?:string;token?:string;snapshot?:unknown};
 }
 let response:Response;
 try{response=await fetch(url+'/functions/v1/hunt-code',{method:'POST',headers:{'Content-Type':'application/json',apikey:key},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});}
 catch{throw new GuestError('network');}
 let data:{code?:string;token?:string;snapshot?:unknown}={};
 try{data=await response.json();}catch{/* Vigane vastus käsitletakse ühenduse veana. */}
 if(!response.ok)throw new GuestError(data.code||'unavailable');
 return data;
}
/** Vahetab koodi jahivaate ja piiratud seadmetähise vastu. */
export async function redeemHuntCode(code:string):Promise<{token:string;snapshot:GuestSnapshot}>{
 const data=await call({action:'redeem',code,gps:true});
 const snapshot=cleanSnapshot(data.snapshot);
 if(typeof data.token!=='string'||!snapshot)throw new GuestError('unavailable');
 return {token:data.token,snapshot};
}
export async function fetchGuestSnapshot(token:string):Promise<GuestSnapshot>{
 const snapshot=cleanSnapshot((await call({action:'view',token})).snapshot);
 if(!snapshot)throw new GuestError('unavailable');
 return snapshot;
}

export async function publishGuestFix(token:string,coords:[number,number],at:number){
 await call({action:'gps_share',token,lon:coords[0],lat:coords[1],at:new Date(at).toISOString()});
}
export async function withdrawGuestFix(token:string){
 await call({action:'gps_stop',token});
}
