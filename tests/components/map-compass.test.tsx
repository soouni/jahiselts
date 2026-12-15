import {act,fireEvent,render,screen} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import type Map from 'ol/Map';
import {MapCompass} from '../../src/MapCompass';

it('has one north indicator that follows map rotation and resets north on tap',()=>{
 let rotation=0;
 let update=()=>{};
 const view={
  getRotation:()=>rotation,
  on:vi.fn((_name:string,handler:()=>void)=>{update=handler;}),
  un:vi.fn(),
  animate:vi.fn(),
 };
 const {unmount}=render(<MapCompass map={{getView:()=>view} as unknown as Map}/>);
 const button=screen.getByRole('button',{name:'Ilmakaared. Pööra kaart põhjaga üles'});
 expect(button.querySelectorAll('svg')).toHaveLength(1);
 const north=button.querySelector('text');
 expect(north?.textContent).toBe('N');
 expect(north?.getAttribute('x')).toBe('16');
 act(()=>{rotation=Math.PI/2;update();});
 expect(north?.getAttribute('x')).toBe('28');
 expect(button.querySelector('g')?.getAttribute('transform')).toBe('rotate(90 16 16)');
 fireEvent.click(button);
 expect(view.animate).toHaveBeenCalledWith({rotation:0,duration:250});
 unmount();
 expect(view.un).toHaveBeenCalledWith('change:rotation',update);
});
