import {createRoot} from 'react-dom/client';
import {Root} from './Root';
import './style.css';

const root=document.getElementById('root')!;
const staging=import.meta.env.MODE==='staging';
if(staging&&location.origin!==import.meta.env.VITE_JAHIKAART_STAGING_ORIGIN){
 root.textContent='See jahikaardi testehitus ei ole sellele aadressile mõeldud.';
}else{
 if(staging){
  document.title='TEST · Pärnjõe jahikaart';
  const robots=document.createElement('meta');
  robots.name='robots';robots.content='noindex, nofollow';document.head.append(robots);
  const mark=document.createElement('span');
  mark.className='test-environment-mark';
  mark.textContent='TESTKESKKOND';
  document.body.append(mark);
 }
 createRoot(root).render(<Root/>);
}
