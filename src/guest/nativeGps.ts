import {Capacitor,registerPlugin} from '@capacitor/core';
import backend from '../backend-config.json';

type Status={active:boolean;sentAt:number};
const plugin=registerPlugin<{
 start(options:{token:string;endpoint:string;key:string;expiresAt:number}):Promise<Status>;
 stop():Promise<Status>;
 status():Promise<Status>;
}>('HuntGps');
export const isNativeGpsApp=Capacitor.isNativePlatform();

export function startNativeGuestGps(token:string,expiresAt:number){
 if(!Capacitor.isPluginAvailable('HuntGps')||!token.startsWith('v2.')||
    !Number.isFinite(expiresAt)||expiresAt<=Date.now())
  throw new Error('GPS sharing not available');
 return plugin.start({token,expiresAt,endpoint:backend.url+'/functions/v1/hunt-code',key:backend.publishableKey});
}
export function stopNativeGuestGps(){return plugin.stop();}
export function nativeGuestGpsStatus(){return plugin.status();}
