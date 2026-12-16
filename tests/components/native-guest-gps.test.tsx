import {act,renderHook,waitFor} from '@testing-library/react';
import {beforeEach,expect,it,vi} from 'vitest';
import {useGuestSharing} from '../../src/guest/useGuestSharing';

const native=vi.hoisted(()=>({start:vi.fn(),stop:vi.fn(),status:vi.fn()}));
const browser=vi.hoisted(()=>({send:vi.fn(),stop:vi.fn()}));
vi.mock('../../src/guest/nativeGps',()=>({isNativeGpsApp:true,startNativeGuestGps:native.start,
 stopNativeGuestGps:native.stop,nativeGuestGpsStatus:native.status}));
vi.mock('../../src/guest/api',()=>({publishGuestFix:browser.send,withdrawGuestFix:browser.stop}));
beforeEach(()=>{
 vi.resetAllMocks();
 native.start.mockResolvedValue({active:true,sentAt:Date.now()});
 native.status.mockResolvedValue({active:true,sentAt:Date.now()});
 native.stop.mockResolvedValue({active:false,sentAt:0});
});

it('only starts after consent, stays active on hiding the view, and uses the native stop',async()=>{
 const expiry=Date.now()+10000;
 const h=renderHook(()=>useGuestSharing('v2.test',true,true,null,expiry));
 expect(native.start).not.toHaveBeenCalled();
 act(()=>h.result.current.start());
 await waitFor(()=>expect(h.result.current.active).toBe(true));
 expect(native.start).toHaveBeenCalledWith('v2.test',expiry);
 act(()=>{window.dispatchEvent(new Event('pagehide'));});
 expect(native.stop).not.toHaveBeenCalled();
 expect(browser.send).not.toHaveBeenCalled();
 act(()=>h.result.current.stop());
 expect(h.result.current.active).toBe(false);
 expect(native.stop).toHaveBeenCalledOnce();
 expect(browser.stop).not.toHaveBeenCalled();
});

it('stays off when native permission is rejected',async()=>{
 native.start.mockRejectedValue(new Error('permission denied'));
 const h=renderHook(()=>useGuestSharing('v2.test',true,true,null,Date.now()+10000));
 act(()=>h.result.current.start());
 await waitFor(()=>expect(h.result.current.error).toContain('asukohaluba'));
 expect(h.result.current.active).toBe(false);
 expect(browser.send).not.toHaveBeenCalled();
});
