import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Plus } from 'lucide-react';
import type { Member } from '../types';
import type { RosterPerson } from '../hunt/api';
import { type HuntPersonCategory, type HuntPersonCategoryTarget } from '../hunt/personCategory';
import { Field } from './Modal';
import { MemberDetailsForm } from './MemberDetailsForm';
import './club-menu.css';

const roles = { owner: 'Omanik', admin: 'Admin', member: 'Liige', viewer: 'Vaataja' } as const;
const rosterRoles = { hunter: 'Kütt', driver: 'Ajaja', dog_driver: 'Ajaja koeraga' } as const;
const addedAt = new Intl.DateTimeFormat('et-EE', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Europe/Tallinn' });
const addedLabel = (value?: string) => value && Number.isFinite(Date.parse(value)) ? 'Lisatud ' + addedAt.format(new Date(value)) : '';
const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('et-EE');
const initial = { name: '', email: '', role: 'member' as Member['role'] };
type Props = {
  members: Member[];
  roster?: RosterPerson[];
  onRenameRoster?: (id: string, expectedName: string, name: string) => Promise<boolean>;
  onRemoveRoster?: (id: string) => Promise<boolean>;
  onSaveCategory?: (target: HuntPersonCategoryTarget, category: HuntPersonCategory) => Promise<boolean>;
  actor: Member;
  uid: string;
  busy: boolean;
  onUpdate: (draft: { name: string; email: string; role: string }, active?: boolean) => Promise<boolean>;
  onSaveDetails: (target: Member, name: string, email: string) => Promise<boolean>;
  onBack: () => void;
};

export function ClubMembers({ members, roster = [], onSaveCategory, onRenameRoster, onRemoveRoster, actor, uid, busy, onUpdate, onSaveDetails, onBack }: Props) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState<'list' | 'detail' | 'add' | 'edit'>('list');
  const [selected, setSelected] = useState('');
  const [rosterId, setRosterId] = useState('');
  const [category, setCategory] = useState<HuntPersonCategory | ''>('');
  const [draft, setDraft] = useState(initial);
  const [role, setRole] = useState<Member['role']>('member');
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [confirmPause, setConfirmPause] = useState(false);
  const [pausedOpen, setPausedOpen] = useState(false);
  const [duplicate, setDuplicate] = useState(false);
  const pageHeading = useRef<HTMLHeadingElement>(null);
  const previous = useRef(page);
  useEffect(() => {
    if (previous.current !== page) pageHeading.current?.focus();
    previous.current = page;
  }, [page]);
  if (actor.role !== 'owner' && actor.role !== 'admin') return null;
  const target = members.find((m) => m.email === selected);
  const active = members.filter((m) => m.active);
  const paused = members.filter((m) => !m.active);
  const matches = (m: Member) => m.display_name.toLocaleLowerCase('et-EE').includes(query.trim().toLocaleLowerCase('et-EE'));
  const permitted = !!target && target.user_id !== uid && target.role !== 'owner' && (actor.role === 'owner' || target.role !== 'admin');
  const canEdit = actor.role === 'owner' && !!target && target.role !== 'owner' && target.contact_email !== undefined;
  const roleOptions = <>
    <option value="member">Liige</option><option value="viewer">Vaataja</option>
    {actor.role === 'owner' && <option value="admin">Admin</option>}
  </>;
  const move = (next: typeof page) => { setConfirmPause(false); setConfirmRemoval(false); setNameDraft(null); setPage(next); };
  const back = (label: string, action: () => void) =>
    <button className="club-back" type="button" onClick={action}><ArrowLeft size={17} /> {label}</button>;
  const targetRoster = roster.find(p => p.id === rosterId);
  const linkedRoster = new Map(roster.filter(p => p.user_id).map(p => [p.user_id, p]));
  const accountIds = new Set(members.flatMap(m => m.user_id ? [m.user_id] : []));
  const personCategory = (m: Member) => m.hunt_category ?? linkedRoster.get(m.user_id)?.hunt_category;
  const categoryForm = (key: HuntPersonCategoryTarget, original?: HuntPersonCategory | null) => onSaveCategory && <section className="club-card" aria-label="Kuuluvus">
    <h4>Kuuluvus</h4>
    <Field label="Seltsiliige või külalisjahimees"><select disabled={busy} value={category} onChange={e => setCategory(e.target.value as HuntPersonCategory | '')}>
      <option value="" disabled>Määramata</option><option value="member">Seltsiliige</option><option value="guest">Külalisjahimees</option>
    </select></Field>
    <p className="muted">See määrab, kummas jahi osalejate nimekirjas nimi on. Kaardi ligipääs ja konto roll ei muutu.</p>
    <button type="button" disabled={busy || !category || original === category} onClick={() => {if(category)void onSaveCategory(key,category);}}>Salvesta kuuluvus</button>
  </section>;
  const row = (m: Member) => <button type="button" key={m.email} className="menurow club-member-row"
    onClick={() => { setSelected(m.email); setRosterId(''); setRole(m.role); setCategory(personCategory(m) ?? ''); move('detail'); }}>
    <span><strong>{m.display_name}</strong><small>{roles[m.role]}{m.active && !m.user_id ? ' · Konto sidumata' : ''}</small></span><ChevronRight size={18} />
  </button>;
  const rosterNames = new Map<string, number>();
  for (const p of roster) rosterNames.set(nameKey(p.display_name), (rosterNames.get(nameKey(p.display_name)) ?? 0) + 1);
  const directory = [
    ...active.map(m => ({ name: m.display_name, category: personCategory(m), element: row(m) })),
    ...roster.filter(p => !p.user_id || !accountIds.has(p.user_id)).map(p => ({ name: p.display_name, category: p.hunt_category,
      element: <button type="button" key={p.id} className="menurow club-member-row"
        onClick={() => {setSelected('');setRosterId(p.id);setCategory(p.hunt_category ?? '');move('detail');}}>
        <span><strong>{p.display_name}</strong><small>Jahinimekirjas · {p.user_id ? 'konto seotud' : 'kontota'}{(rosterNames.get(nameKey(p.display_name)) ?? 0) > 1 && addedLabel(p.created_at) ? ' · ' + addedLabel(p.created_at) : ''}</small></span><ChevronRight size={18}/>
      </button> })),
  ].sort((a,b) => a.name.localeCompare(b.name, 'et'));
  if (page === 'detail' && targetRoster) return <>
    {back('Tagasi nimekirja', () => move('list'))}
    <h3 ref={pageHeading} tabIndex={-1}>{targetRoster.display_name}</h3>
    <p className="muted">Jahinimekirja kirje. Selle muutmine ei loo kasutajakontot.</p>
    <p className="muted">{[rosterRoles[targetRoster.default_role], addedLabel(targetRoster.created_at)].filter(Boolean).join(' · ')}</p>
    {!targetRoster.user_id && onRenameRoster && (nameDraft === null ?
      <button type="button" disabled={busy || confirmRemoval} onClick={() => setNameDraft(targetRoster.display_name)}>Muuda nime</button> :
      <form className="club-card" onSubmit={async e => {
        e.preventDefault();
        const name = nameDraft.trim().replace(/\s+/g, ' ');
        if (!busy && name && name !== targetRoster.display_name && await onRenameRoster(targetRoster.id, targetRoster.display_name, name)) setNameDraft(null);
      }}>
        <Field label="Nimi jahinimekirjas"><input autoFocus required maxLength={120} disabled={busy} value={nameDraft} onChange={e => setNameDraft(e.target.value)} /></Field>
        <button type="submit" disabled={busy || !nameDraft.trim() || nameDraft.trim().replace(/\s+/g, ' ') === targetRoster.display_name}>Salvesta nimi</button>
        <button type="button" disabled={busy} onClick={() => setNameDraft(null)}>Tühista</button>
      </form>)}
    {categoryForm({rosterId: targetRoster.id}, targetRoster.hunt_category)}
    {!targetRoster.user_id && onRemoveRoster && (confirmRemoval ?
      <section className="club-card" aria-label="Kirje eemaldamise kinnitus">
        <p>Kas eemaldada „{targetRoster.display_name}“ püsivast jahinimekirjast? Juba salvestatud jahtide osalejakirjed jäävad alles.</p>
        <button type="button" disabled={busy} className="club-pause" onClick={async () => {
          if (await onRemoveRoster(targetRoster.id)) { setRosterId(''); move('list'); }
        }}>Kinnita eemaldamine</button>
        <button type="button" disabled={busy} onClick={() => setConfirmRemoval(false)}>Tühista</button>
      </section> :
      <button type="button" disabled={busy || nameDraft !== null} className="club-pause" onClick={() => setConfirmRemoval(true)}>Eemalda jahinimekirjast…</button>)}

  </>;

  if (page === 'add') return <>
    {back('Tagasi liikmete juurde', () => move('list'))}
    <h3 ref={pageHeading} tabIndex={-1}>Lisa liige</h3>
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (busy || !draft.name.trim()) return;
      if (members.some((m) => m.email.toLowerCase() === draft.email.trim().toLowerCase())) {
        setDuplicate(true);
        return;
      }
      if (await onUpdate({ ...draft, name: draft.name.trim() })) move('list');
    }}>
      <Field label="Nimi"><input required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
      <Field label="Sisselogimise e-post"><input required type="email" value={draft.email}
        onChange={(e) => { setDuplicate(false); setDraft({ ...draft, email: e.target.value }); }} /></Field>
      {duplicate && <p role="alert">See e-post on juba nimekirjas. Ava olemasolev liikmekaart.</p>}
      <Field label="Roll"><select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as Member['role'] })}>{roleOptions}</select></Field>
      <p className="muted">Lisamine ei saada e-kirja.</p>
      <button className="primary full" disabled={busy || active.length >= 30}>Lisa liige</button>
    </form>
  </>;

  if (page === 'edit' && target && canEdit) return <>
    {back('Tagasi liikmekaardile', () => move('detail'))}
    <h3 ref={pageHeading} tabIndex={-1}>Muuda liikme andmeid</h3>
    <MemberDetailsForm member={target} busy={busy} onCancel={() => move('detail')} onSave={async (name, email) => {
      if (await onSaveDetails(target, name, email)) {
        if (!target.user_id) setSelected(email.trim().toLowerCase() || target.email);
        move('detail');
      }
    }} />
  </>;

  if (page === 'detail' && target) return <>
    {back('Tagasi liikmete juurde', () => move('list'))}
    <h3 ref={pageHeading} tabIndex={-1}>{target.display_name}</h3>
    <p className="muted">{roles[target.role]} · {target.active ? 'Ligipääs aktiivne' : 'Ligipääs peatatud'}
      {target.active && !target.user_id ? ' · Konto sidumata' : ''}</p>
    {categoryForm({email: target.email, userId: target.user_id}, personCategory(target))}
    <section className="club-card" aria-label="Kontaktandmed">
      <h4>Kontaktandmed</h4>
      <p>Kontaktmeil: {target.contact_email || '—'}</p>
      {canEdit && <button type="button" disabled={busy} onClick={() => move('edit')}>Muuda andmeid</button>}
      {actor.role === 'owner' && target.role !== 'owner' && target.contact_email === undefined &&
        <p className="muted">Andmete muutmine vajab andmebaasi uuendust.</p>}
    </section>
    <section className="club-card" aria-label="Ligipääs">
      <h4>Ligipääs</h4>
      <p>Sisselogimise e-post: {target.email}</p>
      {permitted && <>
        <Field label="Konto roll"><select disabled={busy} value={role} onChange={(e) => setRole(e.target.value as Member['role'])}>{roleOptions}</select></Field>
        <button type="button" disabled={busy || role === target.role}
          onClick={() => void onUpdate({ email: target.email, name: target.display_name, role }, target.active)}>Salvesta roll</button>
      </>}
    </section>
    {permitted && (target.active && !confirmPause ?
      <button type="button" disabled={busy} className="club-pause" onClick={() => setConfirmPause(true)}>Peata ligipääs…</button> :
      <div className="club-card">
        {target.active && <p>Peatada selle konto ligipääs kaardile? Liikmekirje jääb alles.</p>}
        <button type="button" disabled={busy || (!target.active && active.length >= 30)} onClick={async () => {
          if (await onUpdate({ email: target.email, name: target.display_name, role: target.role }, !target.active)) setConfirmPause(false);
        }}>{target.active ? 'Kinnita peatamine' : 'Taasta ligipääs'}</button>
        {target.active && <button type="button" disabled={busy} onClick={() => setConfirmPause(false)}>Tühista</button>}
      </div>)}
  </>;

  return <>
    {back('Menüü', onBack)}
    {page !== 'list' && <p role="status">Seda liikmekirjet pole enam nimekirjas.</p>}
    <p className="muted">Aktiivne ligipääs: {active.length}/30</p>
    <button type="button" className="primary full" disabled={busy || active.length >= 30}
      onClick={() => { setDraft(initial); setDuplicate(false); move('add'); }}><Plus size={18} /> {onSaveCategory ? 'Lisa kasutajakonto' : 'Lisa liige'}</button>
    <Field label="Otsi nime järgi"><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></Field>
    {onSaveCategory ? <>
      <h3 ref={pageHeading} tabIndex={-1}>Jahinimekiri</h3>
      <p className="muted">Nimele vajutades saad määrata, kas inimene on seltsiliige või külalisjahimees.</p>
      {(['member','guest','unassigned'] as const).map(group => {
        const rows=directory.filter(p => (p.category ?? 'unassigned')===group && p.name.toLocaleLowerCase('et-EE').includes(query.trim().toLocaleLowerCase('et-EE')));
        const label=group==='unassigned'?'Määramata':group==='member'?'Seltsiliikmed':'Külalisjahimehed';
        return <section className="club-card" aria-label={label} key={group}><h4>{label} ({rows.length})</h4>
          {rows.length ? rows.map(p => p.element) : <p className="muted">Nimesid pole.</p>}
        </section>;
      })}
    </> : <>
    <h3 ref={pageHeading} tabIndex={-1}>Aktiivsed liikmed</h3>
    {!active.some(matches) && <p className="muted">{busy ? 'Laadin liikmeid…' : query.trim() ? 'Sobivaid aktiivseid liikmeid ei leitud.' : 'Aktiivseid liikmeid pole.'}</p>}
    {active.filter(matches).map(row)}
    <section className="club-card" aria-label="Külalised">
      <h4>Külalised</h4>
      <p className="muted">Jahikoodiga külaliste ligipääsu hallatakse jahivaates. Jahikood ei loo liikmekontot.</p>
    </section>
    </>}
    {paused.length > 0 && <details className="club-card" open={pausedOpen} onToggle={(e) => setPausedOpen(e.currentTarget.open)}>
      <summary>Peatatud ligipääs ({paused.length})</summary>
      {!paused.some(matches) && <p className="muted">Sobivaid peatatud kontosid ei leitud.</p>}
      {paused.filter(matches).map(row)}
    </details>}
  </>;
}
