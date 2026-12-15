import {createRoot} from 'react-dom/client';
import {Root} from './Root';
import clubLogo from './assets/parnjoe-jahiselts.webp';
import './style.css';

createRoot(document.getElementById('root')!).render(<Root/>);

if(import.meta.env.PROD&&'serviceWorker' in navigator){
 const scope=new URL(import.meta.env.BASE_URL,location.href);
 void navigator.serviceWorker.register(new URL('offline-sw.js',scope),{scope:scope.href})
  .then(()=>navigator.serviceWorker.ready)
  .then(({active})=>{
   const assets=[...document.querySelectorAll<HTMLScriptElement|HTMLLinkElement>(
    'script[type="module"][src],link[rel="stylesheet"],link[rel="modulepreload"]'
   )].map(el=>el instanceof HTMLScriptElement?el.src:el.href);
   active?.postMessage({type:'CACHE_APP_SHELL',urls:[
    scope.href,new URL(clubLogo,scope).href,...assets,
    ...['manifest.webmanifest','icons/parnjoe-180.png','icons/parnjoe-192.png','icons/parnjoe-512.png','icons/parnjoe-512-maskable.png']
     .map(path=>new URL(path,scope).href),
   ]});
  }).catch(()=>{/* The online page works even if offline storage is unavailable. */});
}
