import {act,renderHook} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {useMapFollow} from '../../src/ui/useMapFollow';

let previous:PropertyDescriptor|undefined;
afterEach(()=>{
 if(previous)Object.defineProperty(navigator,'geolocation',previous);
 else Reflect.deleteProperty(navigator,'geolocation');
});
function testGps(){
 previous=Object.getOwnPropertyDescriptor(navigator,'geolocation');
 let position!:PositionCallback,fail!:PositionErrorCallback;
 const clearWatch=vi.fn();
 const watchPosition=vi.fn((onPosition:PositionCallback,onError:PositionErrorCallback)=>{
  position=onPosition;fail=onError;return 5;
 });
 Object.defineProperty(navigator,'geolocation',{configurable:true,value:{watchPosition,clearWatch}});
 return {watchPosition,clearWatch,fix:(longitude:number,at=Date.now())=>position({timestamp:at,coords:{longitude,latitude:58.62,accuracy:12,altitude:null,altitudeAccuracy:null,heading:null,speed:null}} as GeolocationPosition),deny:()=>fail({code:1,message:'denied'} as GeolocationPositionError)};
}

it('only starts on request, ignores stale fixes, and stops after the user pans',()=>{
 const gps=testGps(),received=vi.fn(),error=vi.fn();
 const {result}=renderHook(()=>useMapFollow(received,error));
 expect(gps.watchPosition).not.toHaveBeenCalled();
 act(()=>result.current.toggle());
 expect(result.current.active).toBe(true);
 act(()=>gps.fix(24.88,Date.now()-40000));
 expect(received).not.toHaveBeenCalled();
 act(()=>gps.fix(24.88));
 act(()=>gps.fix(24.89));
 expect(received.mock.calls.map(([f,first])=>[f.coords[0],first])).toEqual([[24.88,true],[24.89,false]]);
 act(()=>result.current.stop());
 expect(gps.clearWatch).toHaveBeenCalledWith(5);
 expect(result.current.active).toBe(false);
 act(()=>gps.fix(24.90));
 expect(received).toHaveBeenCalledTimes(2);
});
it('cleans up denied location permission',()=>{
 const gps=testGps(),error=vi.fn();
 const {result}=renderHook(()=>useMapFollow(vi.fn(),error));
 act(()=>result.current.toggle());
 act(()=>gps.deny());
 expect(result.current.active).toBe(false);
 expect(error).toHaveBeenCalledWith(expect.stringContaining('Asukohaluba'));
 expect(gps.clearWatch).toHaveBeenCalledWith(5);
});
