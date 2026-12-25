// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Button, Field, Page } from '../ui/bits';
import { useFeedback } from '../ui/feedback';

function Section({ title, action, fields, build }) {
  const { user, setUser } = useAuth();
  const { toast } = useFeedback();
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const form = e.target;
    setBusy(true);
    setErrors({});
    try {
      const next = await api.patch('/user/me', build(Object.fromEntries(new FormData(form)), user));
      setUser(next);
      form.querySelectorAll('[type=password]').forEach((el) => { el.value = ''; });
      toast('Changes saved');
    } catch (err) {
      setErrors(err.fields);
      if (!Object.keys(err.fields).length) toast(err.message, 'error');
    }
    setBusy(false);
  };
  return (
    <form className="card stack" onSubmit={submit} noValidate>
      <h2>{title}</h2>
      {fields(user).map((f) => <Field key={f.name} {...f} error={errors[f.name]} />)}
      <div className="row"><Button type="submit" busy={busy}>{action}</Button></div>
    </form>
  );
}

export default function Profile() {
  const { logout } = useAuth();
  const { toast, confirm } = useFeedback();
  const navigate = useNavigate();
  const everywhere = async () => {
    if (!(await confirm({ title: 'Log out everywhere?', body: 'This ends your session on every device, including this one.', yes: 'Log out everywhere' }))) return;
    try { await logout(true); navigate('/login'); } catch (err) { toast(err.message, 'error'); }
  };
  return (
    <Page title="Your account" narrow>
      <Section title="Details" action="Save details"
        fields={(u) => [
          { label: 'Name', name: 'name', defaultValue: u.name, autoComplete: 'name', maxLength: 80 },
          { label: 'Phone', name: 'phone', type: 'tel', defaultValue: u.phone, autoComplete: 'tel', maxLength: 15, hint: u.role === 'user' ? 'Filled in for you when you book' : 'So the office can reach you' },
          { label: 'Email', name: 'email', type: 'email', defaultValue: u.email, autoComplete: 'email' },
          { label: 'Current password', name: 'currentPassword', type: 'password', autoComplete: 'current-password', hint: 'Only needed to change your email' },
        ]}
        build={(v) => v}
      />
      <Section title="Password" action="Change password"
        fields={() => [
          { label: 'Current password', name: 'currentPassword', type: 'password', autoComplete: 'current-password' },
          { label: 'New password', name: 'password', type: 'password', autoComplete: 'new-password', hint: 'At least 10 characters. Your other devices will be logged out.' },
        ]}
        build={(v) => v}
      />
      <div className="card row row-between">
        <div><h2>Lost a device?</h2><p className="muted">End your session everywhere you are logged in.</p></div>
        <Button kind="danger-quiet" onClick={everywhere}>Log out everywhere</Button>
      </div>
    </Page>
  );
}
