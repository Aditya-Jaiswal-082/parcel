// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useData } from '../../lib/useData';
import { day } from '../../lib/format';
import { Button, Empty, LoadError, Notice, Page, Skeleton, Tabs } from '../../ui/bits';
import { useFeedback } from '../../ui/feedback';
import Search from '../../ui/Search';

const ROLE = { user: 'Customer', agent: 'Agent', admin: 'Admin' };

export default function People() {
  const { user: me } = useAuth();
  const { data, error, loading, reload } = useData('/admin/users');
  const { toast, confirm } = useFeedback();
  const [role, setRole] = useState('all');
  const [q, setQ] = useState('');
  const [link, setLink] = useState(null);
  const list = data || [];
  const shown = list.filter((u) => (role === 'all' || u.role === role) && `${u.name} ${u.email} ${u.phone || ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  const count = (r) => list.filter((u) => u.role === r).length;

  const run = async (action, message) => {
    try {
      const r = await action();
      if (r.link) setLink(r);
      toast(message || r.message);
    } catch (err) { toast(err.message, 'error'); }
    reload();
  };
  const invite = async () => {
    const v = await confirm({
      title: 'Add someone to the team',
      body: 'They get a link to choose their own password.',
      fields: [{ name: 'name', label: 'Name', required: true, maxLength: 80 }, { name: 'email', label: 'Email', type: 'email', required: true }, { name: 'role', label: 'Role', options: [['agent', 'Agent: collects and delivers'], ['admin', 'Admin: controls everything']] }],
      yes: 'Send invitation',
    });
    if (v) run(() => api.post('/admin/users', v), 'Invitation created');
  };
  const act = async (u, what) => {
    if (what === 'edit') {
      const v = await confirm({
        title: `Edit ${u.name}`, body: 'A new email address has to be confirmed again.',
        fields: [{ name: 'name', label: 'Name', defaultValue: u.name, required: true, maxLength: 80 }, { name: 'email', label: 'Email', type: 'email', defaultValue: u.email, required: true }],
        yes: 'Save',
      });
      if (v) run(() => api.patch(`/admin/user/${u._id}`, v));
    }
    if (what === 'role') {
      const v = await confirm({
        title: `Change role of ${u.name}`, body: 'They are logged out and see the new role next time. Admins can see and change everything.',
        fields: [{ name: 'role', label: 'Role', defaultValue: u.role, options: Object.entries(ROLE) }], yes: 'Change role',
      });
      if (v && v.role !== u.role) run(() => api.patch(`/admin/user/${u._id}`, v), 'Role changed');
    }
    if (what === 'confirm' && (await confirm({ title: `Confirm ${u.email}?`, body: 'Only do this if you know the address is theirs, for example after speaking to them.', yes: 'Confirm email' }))) run(() => api.patch(`/admin/user/${u._id}`, { emailVerified: true }), 'Email confirmed');
    if (what === 'reset' && (await confirm({ title: `Password link for ${u.name}?`, body: 'It works once, for one hour. Send it only to them.', yes: 'Create link' }))) run(() => api.post(`/admin/user/${u._id}/reset-link`), 'Link created');
    if (what === 'pause' && (await confirm({ title: `${u.suspended ? 'Restore' : 'Pause'} ${u.name}?`, body: u.suspended ? 'They can log in again.' : 'They are logged out now and cannot log in until you restore them.', yes: u.suspended ? 'Restore account' : 'Pause account', danger: !u.suspended }))) run(() => api.patch(`/admin/user/${u._id}`, { suspended: !u.suspended }), u.suspended ? 'Account restored' : 'Account paused');
    if (what === 'delete' && (await confirm({ title: `Delete ${u.name}?`, body: "Their account and messages are removed for good. You can't undo this.", yes: 'Delete account', no: 'Keep it', danger: true }))) run(() => api.delete(`/admin/user/${u._id}`));
  };
  const copy = async () => { try { await navigator.clipboard.writeText(link.link); toast('Link copied'); } catch { toast('Select the link and copy it', 'error'); } };

  return (
    <Page title="People" actions={<Button onClick={invite}>Add to the team</Button>}>
      {link && (
        <Notice kind="good" action={<div className="row"><Button kind="quiet" onClick={copy}>Copy link</Button><Button kind="quiet" onClick={() => setLink(null)}>Done</Button></div>}>
          {link.emailed ? 'Emailed to them. You can also send this link yourself:' : "Email isn't working, so send them this link yourself:"} <span className="link-text">{link.link}</span>
        </Notice>
      )}
      <div className="toolbar">
        <Tabs label="Show" value={role} onChange={setRole} options={[['all', 'Everyone', list.length], ['user', 'Customers', count('user')], ['agent', 'Agents', count('agent')], ['admin', 'Admins', count('admin')]]} />
        <Search value={q} onChange={setQ} placeholder="Search name, email or phone" />
      </div>
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading ? <Skeleton /> : data && (shown.length ? (
        <div className="table-card">
          <table>
            <thead><tr><th>Name</th><th>Contact</th><th>Role</th><th>Joined</th><th><span className="sr">Actions</span></th></tr></thead>
            <tbody>
              {shown.slice(0, 200).map((u) => (
                <tr key={u._id}>
                  <td className="grow"><strong>{u.name}</strong>{u._id === me.id && <small>You</small>}{u.suspended && <small className="bad">Paused</small>}</td>
                  <td className="wide">{u.email}{u.phone && <small>{u.phone}</small>}{u.emailVerified === false && <small className="bad">Email not confirmed</small>}</td>
                  <td>{ROLE[u.role]}{u.rating && <small>Agents rate them {u.rating.toFixed(1)} / 5</small>}{u.drops > 0 && <small>{u.drops} prepaid drops</small>}{u.role === 'admin' && !u.totpEnabled && <small className="bad">Two-step login not set up</small>}</td>
                  <td data-label="Joined">{day(u.createdAt)}</td>
                  <td>
                    <select aria-label={`Actions for ${u.name}`} value="" onChange={(e) => act(u, e.target.value)}>
                      <option value="">Actions</option>
                      <option value="edit">Edit name or email</option>
                      {u._id !== me.id && <option value="role">Change role</option>}
                      {u.emailVerified === false && <option value="confirm">Confirm their email</option>}
                      {u.role !== 'admin' && <option value="reset">Create password link</option>}
                      {u._id !== me.id && <option value="pause">{u.suspended ? 'Restore account' : 'Pause account'}</option>}
                      {u._id !== me.id && <option value="delete">Delete account</option>}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty title="No one here">Nobody fits this search.</Empty>)}
    </Page>
  );
}
