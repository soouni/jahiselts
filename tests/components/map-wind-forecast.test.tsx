import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {MapWindSlider,useMapWindForecast} from '../../src/ui/MapWindForecast';
import {windFlowDegrees} from '../../src/hunt/wind';

const now=Date.parse('2026-12-04T20:45:00Z');
const start=Math.floor(now/3600000)*3600;
const payload={
 hourly_units:{time:'unixtime',temperature_2m:'°C',precipitation:'mm',wind_speed_10m:'m/s',wind_gusts_10m:'m/s'},
 hourly:{time:Array.from({length:8},(_,i)=>start+i*3600),wind_speed_10m:[2,3,4,5,6,7,8,9],
  wind_direction_10m:[0,90,null,180,270,90,225,360]}
};
const fetchForecast=()=>Promise.resolve(new Response(JSON.stringify(payload)));
function Harness({enabled=true,online=true}:{enabled?:boolean;online?:boolean}){
 const result=useMapWindForecast(enabled,online);
 return enabled?<><MapWindSlider forecast={result}/><output aria-label="Noole suund">{result.reading?windFlowDegrees(result.reading.direction):'—'}</output></>:null;
}
beforeEach(()=>{localStorage.clear();vi.spyOn(Date,'now').mockReturnValue(now);});
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});

it('steps from the current hour through +6 hours, updates arrows and never replaces missing wind with zero',async()=>{
 const fetchMock=vi.fn(fetchForecast);
 vi.stubGlobal('fetch',fetchMock);
 render(<Harness/>);
 await screen.findByText('N · 2 m/s');
 const control=screen.getByRole('slider',{name:'Tuuleprognoosi tund'});
 expect(control.getAttribute('aria-valuetext')).toBe('See tund · 22:00');
 expect(control.getAttribute('max')).toBe('6');
 expect(screen.getByLabelText('Noole suund').textContent).toBe('180');

 fireEvent.change(control,{target:{value:'1'}});
 expect(control.getAttribute('aria-valuetext')).toBe('+1 h · 23:00');
 expect(screen.getByLabelText('Noole suund').textContent).toBe('270');
 fireEvent.change(control,{target:{value:'2'}});
 expect(control.getAttribute('aria-valuetext')).toBe('+2 h · 00:00');
 expect(screen.getByLabelText('Noole suund').textContent).toBe('—');
 expect(screen.getByText('Selle tunni tuuleandmed puuduvad.')).toBeTruthy();

 fireEvent.change(control,{target:{value:'6'}});
 expect(control.getAttribute('aria-valuetext')).toBe('+6 h · 04:00');
 expect(screen.getByLabelText('Noole suund').textContent).toBe('45');
 expect(fetchMock).toHaveBeenCalledOnce();
});

it('does not request the forecast until the map layer is opened',()=>{
 const fetchMock=vi.fn(fetchForecast);
 vi.stubGlobal('fetch',fetchMock);
 render(<Harness enabled={false}/>);
 expect(fetchMock).not.toHaveBeenCalled();
 expect(screen.queryByRole('slider')).toBeNull();
});

it('does not show arrows or make a network request without connectivity or cached data',()=>{
 const fetchMock=vi.fn(fetchForecast);
 vi.stubGlobal('fetch',fetchMock);
 render(<Harness online={false}/>);
 expect(screen.getByText('Võrguühendus puudub.')).toBeTruthy();
 expect(screen.getByLabelText('Noole suund').textContent).toBe('—');
 expect(fetchMock).not.toHaveBeenCalled();
});
