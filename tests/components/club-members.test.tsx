import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ClubMembers } from '../../src/ui/ClubMembers';
import { useState } from 'react';
import type { RosterPerson } from '../../src/hunt/api';
import type { Member } from '../../src/types';

const member: Member = { user_id: 'm', email: 'login@example.test', contact_email: 'contact@example.test', display_name: 'Karl Näidis', role: 'member', active: true };
const owner: Member = { ...member, user_id: 'o', email: 'owner@example.test', display_name: 'Omanik Näidis', role: 'owner' };
const admin: Member = { ...member, user_id: 'a', email: 'admin@example.test', display_name: 'Admin Näidis', role: 'admin' };
const paused: Member = { ...member, user_id: null, email: 'paused@example.test', display_name: 'Pausil Näidis', active: false };
function setup(actor = owner) {
  const onUpdate = vi.fn(async () => true), onSaveDetails = vi.fn(async () => true);
  render(<ClubMembers actor={actor} uid={actor.user_id!} members={[admin, member, owner, paused]} busy={false} onUpdate={onUpdate} onSaveDetails={onSaveDetails} onBack={vi.fn()} />);
  return { onUpdate, onSaveDetails };
}
afterEach(cleanup);

it('separates active members, guests and collapsed paused access; name search keeps its value on return', () => {
  setup();
  expect(screen.getByText('Aktiivne ligipääs: 3/30')).toBeTruthy();
  expect(screen.getByRole('region', { name: 'Külalised' }).textContent).toContain('Jahikood ei loo liikmekontot');
  const summary = screen.getByText('Peatatud ligipääs (1)');
  expect(summary.closest('details')?.open).toBe(false);
  expect(screen.queryByText(member.email)).toBeNull();
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'karl' } });
  expect(screen.queryByText(admin.display_name)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Karl Näidis/ }));
  expect(screen.getByText('Kontaktmeil: contact@example.test')).toBeTruthy();
  expect(screen.getByText('Sisselogimise e-post: login@example.test')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Tagasi liikmete juurde' }));
  expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('karl');
});

it('requires explicit role save and a second action before pausing access', () => {
  const { onUpdate } = setup();
  fireEvent.click(screen.getByRole('button', { name: /Karl Näidis/ }));
  fireEvent.change(screen.getByRole('combobox', { name: 'Konto roll' }), { target: { value: 'viewer' } });
  expect(onUpdate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Salvesta roll' }));
  expect(onUpdate).toHaveBeenLastCalledWith({ email: member.email, name: member.display_name, role: 'viewer' }, true);
  fireEvent.click(screen.getByRole('button', { name: 'Peata ligipääs…' }));
  expect(onUpdate).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Kinnita peatamine' }));
  expect(onUpdate).toHaveBeenLastCalledWith({ email: member.email, name: member.display_name, role: 'member' }, false);
});

it('leaves contact editing to the owner and protects the owner and admins from an admin', () => {
  setup(admin);
  fireEvent.click(screen.getByRole('button', { name: /Omanik Näidis/ }));
  expect(screen.queryByRole('button', { name: 'Muuda andmeid' })).toBeNull();
  expect(screen.queryByRole('combobox', { name: 'Konto roll' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Tagasi liikmete juurde' }));
  fireEvent.click(screen.getByRole('button', { name: /Karl Näidis/ }));
  expect(within(screen.getByRole('combobox', { name: 'Konto roll' })).getAllByRole('option').map((opt) => opt.textContent)).toEqual(['Liige', 'Vaataja']);
});

it('does not use the add form to overwrite an existing account', () => {
  const { onUpdate } = setup();
  fireEvent.click(screen.getByRole('button', { name: 'Lisa liige' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Nimi' }), { target: { value: 'Uus nimi' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Sisselogimise e-post' }), { target: { value: 'LOGIN@example.test' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lisa liige' }));
  expect(screen.getByRole('alert').textContent).toContain('juba nimekirjas');
  expect(onUpdate).not.toHaveBeenCalled();
});

it('includes persistent roster names without granting accounts and keeps classification separate from access', () => {
  const onUpdate = vi.fn(async () => true), onSaveCategory = vi.fn(async () => true);
  render(<ClubMembers actor={owner} uid={owner.user_id!} members={[owner,member]} busy={false}
    roster={[{id:'p',display_name:'Kontota Näidis',user_id:null,default_role:'hunter',hunt_category:'guest'},
     {id:'m',display_name:'Karl seotud',user_id:member.user_id,default_role:'hunter',hunt_category:null}]}
    onSaveCategory={onSaveCategory} onUpdate={onUpdate} onSaveDetails={vi.fn()} onBack={vi.fn()}/>);
  const guests=screen.getByRole('region',{name:'Külalisjahimehed'});
  expect(screen.queryByText('Karl seotud')).toBeNull();
  fireEvent.click(within(guests).getByRole('button',{name:/Kontota Näidis/}));
  expect(screen.queryByText(/Sisselogimise e-post/)).toBeNull();
  fireEvent.change(screen.getByLabelText('Seltsiliige või külalisjahimees'),{target:{value:'member'}});
  fireEvent.click(screen.getByRole('button',{name:'Salvesta kuuluvus'}));
  expect(onSaveCategory).toHaveBeenCalledWith({rosterId:'p'},'member');
  expect(onUpdate).not.toHaveBeenCalled();
});

it('distinguishes identical roster names and only removes the confirmed unlinked entry', async () => {
  const fixtures: RosterPerson[] = [
    { id: 'keep', user_id: null, display_name: 'Topelt Näidis', default_role: 'hunter', created_at: '2026-12-14T07:15:00Z' },
    { id: 'remove', user_id: null, display_name: 'Topelt Näidis', default_role: 'hunter', created_at: '2026-12-15T07:15:00Z' },
    { id: 'linked', user_id: 'linked-account', display_name: 'Seotud Näidis', default_role: 'hunter' },
  ];
  const remove = vi.fn(async (_id: string) => true);
  const rename = vi.fn(async (_id: string, _expected: string, _name: string) => true);
  function Fixture() {
    const [roster, setRoster] = useState(fixtures);
    return <ClubMembers actor={owner} uid={owner.user_id!} members={[owner,member]} busy={false} roster={roster}
      onSaveCategory={vi.fn()} onUpdate={vi.fn()} onSaveDetails={vi.fn()} onBack={vi.fn()}
      onRenameRoster={async (id, expectedName, name) => {
        if (!await rename(id, expectedName, name)) return false;
        setRoster(rows => rows.map(row => row.id === id ? { ...row, display_name: name } : row));
        return true;
      }}
      onRemoveRoster={async id => {
        if (!await remove(id)) return false;
        setRoster(rows => rows.filter(row => row.id !== id));
        return true;
      }}/>;
  }
  render(<Fixture />);
  fireEvent.click(screen.getByRole('button', { name: /Seotud Näidis/ }));
  expect(screen.queryByRole('button', { name: 'Eemalda jahinimekirjast…' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Tagasi nimekirja' }));
  const duplicates = screen.getAllByRole('button', { name: /Topelt Näidis/ });
  expect(duplicates).toHaveLength(2);
  expect(duplicates[0].textContent).not.toBe(duplicates[1].textContent);
  fireEvent.click(duplicates[1]);
  fireEvent.click(screen.getByRole('button', { name: 'Eemalda jahinimekirjast…' }));
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Tühista' }));
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Eemalda jahinimekirjast…' }));
  fireEvent.click(screen.getByRole('button', { name: 'Kinnita eemaldamine' }));
  await waitFor(() => expect(screen.getAllByRole('button', { name: /Topelt Näidis/ })).toHaveLength(1));
  expect(remove).toHaveBeenCalledExactlyOnceWith('remove');
  fireEvent.click(screen.getByRole('button', { name: /Topelt Näidis/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Muuda nime' }));
  const field = screen.getByRole('textbox', { name: 'Nimi jahinimekirjas' });
  fireEvent.change(field, { target: { value: '  Parandatud   Näidis  ' } });
  expect(rename).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Salvesta nimi' }));
  await screen.findByRole('heading', { name: 'Parandatud Näidis' });
  expect(rename).toHaveBeenCalledExactlyOnceWith('keep', 'Topelt Näidis', 'Parandatud Näidis');
  fireEvent.click(screen.getByRole('button', { name: 'Tagasi nimekirja' }));

  fireEvent.click(screen.getByRole('button', { name: /Karl Näidis/ }));
  expect(screen.queryByRole('button', { name: 'Eemalda jahinimekirjast…' })).toBeNull();
});
