import {useEffect,useRef,useState,type FormEvent,type MouseEvent} from 'react';
import {KeyRound,LoaderCircle,LogIn,MapPinned} from 'lucide-react';
import clubLogo from '../assets/parnjoe-jahiselts.webp';
import {GuestError,guestAvailable,redeemHuntCode} from './api';
import {guestProblem,validCode,type GuestSnapshot} from './session';

type Props={notice?:string;onGuest:(token:string,snapshot:GuestSnapshot)=>void;onLogin:()=>void;onPublicMap:()=>void};
/** Avaleht: jahikoodi sisestamine. Kontoga sisenemine on jahijuhtidele ja adminidele eraldi nupu taga. */
export function CodeGate({notice='',onGuest,onLogin,onPublicMap}:Props){
 const [code,setCode]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const input=useRef<HTMLInputElement>(null);
 // Fookus tagasi alles siis, kui väli pole enam keelatud: `disabled` väljale fookust ei saa.
 useEffect(()=>{if(!busy&&error)input.current?.focus();},[busy,error]);
 async function submit(value:string){
  if(busy||!guestAvailable||!validCode(value))return;
  setBusy(true);setError('');
  try{const result=await redeemHuntCode(value);onGuest(result.token,result.snapshot);}
  catch(e){const problem=e instanceof GuestError?e.code:undefined;setError(guestProblem(problem));if(problem==='invalid_code')setCode('');}
  finally{setBusy(false);}
 }
 function change(value:string){
  const digits=value.replace(/\D/g,'');
  if(digits.length<=4)setCode(digits);
 }
 function restartAt(e:MouseEvent<HTMLInputElement>){
  if(e.detail===0)return;
  const {left,width}=e.currentTarget.getBoundingClientRect();
  if(!width)return;
  const slot=Math.max(0,Math.min(3,Math.floor(4*(e.clientX-left)/width)));
  const prefix=code.slice(0,slot);
  setCode(prefix);
  e.currentTarget.setSelectionRange(prefix.length,prefix.length);
 }
 return <main className="code-gate">
  <form className="code-gate-card" onSubmit={(e:FormEvent)=>{e.preventDefault();void submit(code);}}>
   <div className="code-gate-brand"><img src={clubLogo} width={81} height={90} alt="Pärnjõe Jahiselts"/></div>
   <h1 id="code-gate-heading">Sisesta neljakohaline kood</h1>
   {notice&&<p className="notice" role="status">{notice}</p>}
   <div className="code-gate-field">
    {[0,1,2,3].map(i=><span key={i} aria-hidden="true" data-current={i===Math.min(code.length,3)?'':undefined}>{code[i]}</span>)}
    <input ref={input} autoFocus inputMode="numeric" pattern="[0-9]{4}" autoComplete="one-time-code"
     aria-labelledby="code-gate-heading" aria-describedby={error?'code-gate-error':undefined}
     aria-invalid={Boolean(error)} disabled={busy||!guestAvailable} value={code} onClick={restartAt} onChange={e=>change(e.target.value)}/>
   </div>
   {error&&<p id="code-gate-error" className="notice" role="alert">{error}</p>}
   {!guestAvailable&&<p className="notice">Koodiga sisenemine pole praegu saadaval.</p>}
   <button className="primary full" disabled={busy||!guestAvailable||!validCode(code)}>{busy?<LoaderCircle className="spin"/>:<KeyRound size={18}/>} Ava külalisvaade</button>
   <div className="code-gate-links">
    <button type="button" className="subtle" onClick={onLogin}><LogIn size={16}/> Jahijuht või admin: logi sisse</button>
    <button type="button" className="subtle" onClick={onPublicMap}><MapPinned size={16}/> Vaata avalikku jahiala kaarti</button>
   </div>
   <details className="code-gate-install">
    <summary>Lisa jahikaart avaekraanile</summary>
    <p><strong>Android (Chrome):</strong> ava kolme punkti menüü ja vali paigaldamine või avaekraanile lisamine.</p>
    <p><strong>iPhone (Safari):</strong> vali Jaga → Lisa avaekraanile ja lülita sisse „Ava veebirakendusena“, kui seda pakutakse.</p>
   </details>
  </form>
 </main>;
}
