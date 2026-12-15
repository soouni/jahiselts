import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {GuestHunt} from '../../src/guest/GuestHunt';
import type {GuestSnapshot} from '../../src/guest/session';

const calls=vi.hoisted(()=>({publish:vi.fn(),stop:vi.fn(),snapshot:vi.fn()}));
vi.mock('../../src/guest/api',()=>({publishGuestFix:calls.publish,withdrawGuestFix:calls.stop,fetchGuestSnapshot:calls.snapshot,GuestError:Error}));
vi.mock('../../src/Map',()=>({MapCanvas:()=>null}));
vi.mock('../../src/ui/Modal',()=>({Modal:({title,children}:{title:string;children:React.ReactNode})=><section aria-label={title} role="dialog">{children}</section>}));
const old=Object.getOwnPropertyDescriptor(navigator,'geolocation');
let callback:PositionCallback;
const watch=vi.fn((cb:PositionCallback)=>{callback=cb;return 1;});
const clear=vi.fn();
const token='v2.fixture';
function setup(active=true){
 const now=Date.now();
 const snapshot:GuestSnapshot={hunt:{title:'Näidisjaht',status:'active'},drive:null,positions:[],expires_at:new Date(now+5e5).toISOString(),generated_at:new Date(now).toISOString(),gps:{active,live:[]}};
 calls.snapshot.mockResolvedValue(snapshot);
 render(<GuestHunt token={token} initial={snapshot} initialPositionId={null} onExit={vi.fn()}/>);
}
beforeEach(()=>{
 vi.clearAllMocks();calls.publish.mockResolvedValue(undefined);calls.stop.mockResolvedValue(undefined);
 Object.defineProperty(navigator,'geolocation',{configurable:true,value:{watchPosition:watch,clearWatch:clear}});
});
afterEach(()=>{cleanup();if(old)Object.defineProperty(navigator,'geolocation',old);else Reflect.deleteProperty(navigator,'geolocation');});

it('asks before requesting the browser location, and declining sends nothing',async()=>{
 setup();await screen.findByRole('dialog',{name:/Kas jagad oma asukohta/});
 expect(watch).not.toHaveBeenCalled();expect(calls.publish).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Mitte praegu'}));
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(watch).not.toHaveBeenCalled();expect(calls.publish).not.toHaveBeenCalled();
});

it('shares only after consent and a fix, and sends a withdrawal on stop',async()=>{
 setup();
 fireEvent.click(screen.getByRole('button',{name:'Jaga asukohta'}));
 expect(watch).toHaveBeenCalledOnce();expect(calls.publish).not.toHaveBeenCalled();
 const at=Date.now();
 act(()=>callback({timestamp:at,coords:{longitude:24.9,latitude:58.6,accuracy:10}} as GeolocationPosition));
 await waitFor(()=>expect(calls.publish).toHaveBeenCalledWith(token,[24.9,58.6],at));
 fireEvent.click(screen.getByRole('button',{name:'Peata jagamine'}));
 await waitFor(()=>expect(calls.stop).toHaveBeenCalledWith(token));
});

it('does not ask for sharing when the hunt is not active',async()=>{
 setup(false);
 await waitFor(()=>expect(calls.snapshot).toHaveBeenCalled());
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(watch).not.toHaveBeenCalled();
});
