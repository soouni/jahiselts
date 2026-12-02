import { defineConfig, loadEnv } from 'vite';
import stageEmpty from './src/backend-config.staging.json';
import production from './src/backend-config.json';
import react from '@vitejs/plugin-react';
export default defineConfig(({mode})=>{
 const staging=mode==='staging';
 let isolated={};
 if(staging){
  const env=loadEnv(mode,'.','JAHIKAART_STAGING_');
  const ref=env.JAHIKAART_STAGING_REF||'';
  const key=env.JAHIKAART_STAGING_PUBLISHABLE_KEY||'';
  const origin=env.JAHIKAART_STAGING_ORIGIN||'';
  const url='https://'+ref+'.supabase.co';
  if(!/^[a-z0-9]{20}$/.test(ref)||url===production.url)
   throw new Error('Testehitus vajab eraldi Supabase’i projektitunnust. Tootmisprojekt ei ole lubatud.');
  if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||key===production.publishableKey)
   throw new Error('Testehitus vajab testprojekti avalikku Supabase’i võtit.');
  let host:URL;
  try{host=new URL(origin);}catch{throw new Error('Määra testveebi HTTPS-aadress ilma lõpukaldkriipsuta.');}
  if(host.protocol!=='https:'||host.origin!==origin||host.hostname==='parnjoe.ee'||host.hostname.endsWith('.parnjoe.ee')||host.hostname==='soouni.github.io')
   throw new Error('Testveeb vajab eraldi HTTPS-päritolu, mitte päris kaardi aadressi.');
  isolated={
   resolve:{alias:[{find:/^\.{1,2}\/backend-config\.json$/,replacement:new URL('./src/backend-config.staging.json',import.meta.url).pathname}]},
   define:{
    'import.meta.env.VITE_SUPABASE_URL':JSON.stringify(url),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY':JSON.stringify(key),
    'import.meta.env.VITE_SUPABASE_ANON_KEY':JSON.stringify(stageEmpty.publishableKey),
    'import.meta.env.VITE_JAHIKAART_STAGING_ORIGIN':JSON.stringify(origin)
   }
  };
 }
 return {
 ...isolated,
 base:'/',
 plugins:[react()],
 build:{
  ...(staging?{outDir:'dist-staging'}:{}),
  rollupOptions:{
   output:{
    manualChunks(id){
     if(id.includes('/node_modules/react'))return 'react';
     if(id.includes('/node_modules/@supabase'))return 'supabase';
     if(id.includes('/node_modules/ol/'))return 'map';
     if(id.includes('/node_modules/proj4/'))return 'projection';
     if(id.includes('/node_modules/lucide-react/'))return 'icons';
    }
   }
  }
 }
 };
});
