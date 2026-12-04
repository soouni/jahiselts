import {useState} from 'react';
import {Field} from './Modal';
import type {Member} from '../types';

export function MemberDetailsForm({member,busy,onSave,onCancel}:{
 member:Member;busy:boolean;onSave:(name:string,email:string)=>void;onCancel:()=>void;
}){
 const [name,setName]=useState(member.display_name);
 const [email,setEmail]=useState(member.contact_email??member.email);
 const linked=member.user_id!==null;

 return <form onSubmit={event=>{event.preventDefault();if(!busy&&name.trim())onSave(name,email);}}>
  <Field label="Nimi"><input autoFocus required maxLength={150} value={name} onChange={event=>setName(event.target.value)} disabled={busy}/></Field>
  <Field label={linked?'Kontaktmeil':'Kutse e-posti aadress'}>
   <input required type="email" maxLength={254} value={email} onChange={event=>setEmail(event.target.value)} disabled={busy}/>
  </Field>
  {linked&&<p className="muted">Sisselogimisaadress ({member.email}) ei muutu.</p>}
  <div className="drawbuttons">
   <button type="submit" className="primary" disabled={busy||!name.trim()}>Salvesta</button>
   <button type="button" onClick={onCancel} disabled={busy}>Loobu</button>
  </div>
 </form>;
}
