import Interaction from 'ol/interaction/Interaction.js';
import {defaults} from 'ol/interaction/defaults.js';

// Touch browsers may not focus a tabindex-enabled map on pointerdown.
// Panning must work immediately while keyboard navigation keeps its Tab target.
export function mapInteractions(){return defaults({onFocusOnly:false});}

// A pinch also emits pointerdrag, sometimes before the second finger lands
// or after it lifts. Classify the whole gesture before stopping GPS follow.
export function manualPanInteraction(onPan:()=>void){
 let dragged=false, multiTouch=false;
 return new Interaction({handleEvent(event){
  const count=event.activePointers?.length;
  if(event.type==='pointerdown'&&count===1){
   dragged=false;
   multiTouch=false;
  }
  if((count??0)>1)multiTouch=true;
  if(event.type==='pointerdrag')dragged=true;
  if(event.type==='pointerup'&&count===0){
   if(dragged&&!multiTouch&&event.originalEvent.type!=='pointercancel')onPan();
   dragged=false;
   multiTouch=false;
  }
  return true;
 }});
}
