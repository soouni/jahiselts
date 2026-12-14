import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Plus } from 'lucide-react';
import type { Member } from '../types';
import { Field } from './Modal';
import { MemberDetailsForm } from './MemberDetailsForm';
import './club-menu.css';

const roles = { owner: 'Omanik', admin: 'Admin', member: 'Liige', viewer: 'Vaataja' } as const;
const initial = { name: '', email: '', role: 'member' as Member['role'] };
type Props = {
  members: Member[];
  actor: Member;
  uid: string;
  busy: boolean;
  onUpdate: (draft: { name: string; email: string; role: string }, active?: boolean) => Promise<boolean>;
  onSaveDetails: (target: Member, name: string, email: string) => Promise<boolean>;
  onBack: () => void;
};

export function ClubMembers({ members, actor, uid, busy, onUpdate, onSaveDetails, onBack }: Props) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState<'list' | 'detail' | 'add' | 'edit'>('list');
  const [selected, setSelected] = useState('');
  const [draft, setDraft] = useState(initial);
  const [role, setRole] = useState<Member['role']>('member');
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
  const move = (next: typeof page) => { setConfirmPause(false); setPage(next); };
  const back = (label: string, action: () => void) =>
    <button className="club-back" type="button" onClick={action}><ArrowLeft size={17} /> {label}</button>;
  const row = (m: Member) => <button type="button" key={m.email} className="menurow club-member-row"
    onClick={() => { setSelected(m.email); setRole(m.role); move('detail'); }}>
    <span><strong>{m.display_name}</strong><small>{roles[m.role]}{m.active && !m.user_id ? ' · Konto sidumata' : ''}</small></span><ChevronRight size={18} />
  </button>;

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
      onClick={() => { setDraft(initial); setDuplicate(false); move('add'); }}><Plus size={18} /> Lisa liige</button>
    <Field label="Otsi nime järgi"><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></Field>
    <h3 ref={pageHeading} tabIndex={-1}>Aktiivsed liikmed</h3>
    {!active.some(matches) && <p className="muted">{busy ? 'Laadin liikmeid…' : query.trim() ? 'Sobivaid aktiivseid liikmeid ei leitud.' : 'Aktiivseid liikmeid pole.'}</p>}
    {active.filter(matches).map(row)}
    <section className="club-card" aria-label="Külalised">
      <h4>Külalised</h4>
      <p className="muted">Jahikoodiga külaliste ligipääsu hallatakse jahivaates. Jahikood ei loo liikmekontot.</p>
    </section>
    {paused.length > 0 && <details className="club-card" open={pausedOpen} onToggle={(e) => setPausedOpen(e.currentTarget.open)}>
      <summary>Peatatud ligipääs ({paused.length})</summary>
      {!paused.some(matches) && <p className="muted">Sobivaid peatatud kontosid ei leitud.</p>}
      {paused.filter(matches).map(row)}
    </details>}
  </>;
}
