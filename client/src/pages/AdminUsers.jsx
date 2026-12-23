import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/useData';
import { day } from '../lib/format';
import { Button, Empty, LoadError, Page, Skeleton, Tabs } from '../ui/bits';
import { useFeedback } from '../ui/feedback';
import Search from '../ui/Search';

const ROLE = { user: 'Customer', agent: 'Agent', admin: 'Admin' };

export default function AdminUsers() {
  const { user: me } = useAuth();
  const { data, error, loading, reload } = useData('/admin/users');
  const { toast, confirm } = useFeedback();
  const [role, setRole] = useState('all');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const list = data || [];
  const shown = list.filter((u) => (role === 'all' || u.role === role) && `${u.name} ${u.email}`.toLowerCase().includes(q.trim().toLowerCase()));

  const save = async (u) => {
    if (edit.role !== u.role) {
      const yes = await confirm({
        title: `Make ${u.name} ${edit.role === 'user' ? 'a customer' : `an ${edit.role}`}?`,
        body: edit.role === 'admin' ? 'Admins can see every customer, change roles and delete deliveries.' : 'They will be logged out and see the new role next time.',
        yes: 'Change role',
        danger: edit.role === 'admin',
      });
      if (!yes) return;
    }
    setBusy(true);
    try {
      const { name, email, role: r } = edit;
      await api.patch(`/admin/user/${u._id}`, { name, email, role: r });
      toast('Changes saved');
      setEdit(null);
      await reload();
    } catch (err) {
      toast(err.message, 'error');
    }
    setBusy(false);
  };
  const remove = async (u) => {
    if (!(await confirm({ title: `Delete ${u.name}?`, body: "Their account is removed for good. You can't undo this.", yes: 'Delete account', no: 'Keep it', danger: true }))) return;
    try { await api.delete(`/admin/user/${u._id}`); toast('Account deleted'); await reload(); } catch (err) { toast(err.message, 'error'); }
  };
  const count = (r) => list.filter((u) => u.role === r).length;

  return (
    <Page title="People">
      <div className="toolbar">
        <Tabs label="Show" value={role} onChange={setRole} options={[['all', 'Everyone', list.length], ['user', 'Customers', count('user')], ['agent', 'Agents', count('agent')], ['admin', 'Admins', count('admin')]]} />
        <Search value={q} onChange={setQ} placeholder="Search by name or email" />
      </div>
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading ? <Skeleton /> : data && (shown.length ? (
        <div className="table-card">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th><th><span className="sr">Actions</span></th></tr></thead>
            <tbody>
              {shown.map((u) => edit?.id === u._id ? (
                <tr key={u._id} className="is-editing">
                  <td><input aria-label="Name" value={edit.name} maxLength={80} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></td>
                  <td><input aria-label="Email" type="email" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></td>
                  <td>
                    <select aria-label="Role" value={edit.role} disabled={u._id === me.id} onChange={(e) => setEdit({ ...edit, role: e.target.value })}>
                      {Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </td>
                  <td>{day(u.createdAt)}</td>
                  <td><div className="row row-end"><Button busy={busy} onClick={() => save(u)}>Save</Button><Button kind="quiet" onClick={() => setEdit(null)}>Discard</Button></div></td>
                </tr>
              ) : (
                <tr key={u._id}>
                  <td><strong>{u.name}</strong></td>
                  <td>{u.email}{u.emailVerified === false && <small>Not confirmed</small>}</td>
                  <td>{ROLE[u.role]}</td>
                  <td>{day(u.createdAt)}</td>
                  <td>
                    <div className="row row-end">
                      <button type="button" className="icon-btn" aria-label={`Edit ${u.name}`} onClick={() => setEdit({ id: u._id, name: u.name, email: u.email, role: u.role })}><Pencil size={17} /></button>
                      {u._id !== me.id && <button type="button" className="icon-btn danger" aria-label={`Delete ${u.name}`} onClick={() => remove(u)}><Trash2 size={17} /></button>}
                    </div>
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
