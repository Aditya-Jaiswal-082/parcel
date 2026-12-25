// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { homeFor, useAuth } from '../lib/auth';
import { Button, Field, Loading, Notice } from '../ui/bits';
import Scene3D from '../ui/Scene3D';

const Shell = ({ title, children, foot }) => (
  <main className="auth" id="main">
    <div className="auth-form">
      <h1>{title}</h1>
      {children}
      {foot && <p className="auth-foot">{foot}</p>}
    </div>
    {/* Decoration for wide screens only, so phones don't download it to log in */}
    {window.matchMedia('(min-width: 900px)').matches && (
      <div className="auth-scene"><Scene3D kind="city" options={{ tour: true }} label="A cargo auto driving through a painted neighbourhood" /></div>
    )}
  </main>
);

function useSubmit(action) {
  const [state, setState] = useState({ busy: false, error: null });
  const submit = async (e) => {
    e.preventDefault();
    setState({ busy: true, error: null });
    try {
      await action(Object.fromEntries(new FormData(e.target)));
      setState({ busy: false, error: null });
    } catch (error) {
      setState({ busy: false, error });
    }
  };
  // A message that already sits under a field doesn't need repeating at the top
  const banner = state.error && !Object.keys(state.error.fields).length ? state.error.message : null;
  return { ...state, submit, banner, fields: state.error?.fields || {} };
}

function useAlreadyIn() {
  const { user } = useAuth();
  const { state } = useLocation();
  if (user?.step) return <Navigate to="/two-step" replace state={state} />;
  // Only paths inside this site, never a full address
  const from = /^\/(?![/\\])/.test(state?.from || '') ? state.from : null;
  return user ? <Navigate to={from || homeFor(user.role)} replace /> : null;
}

export function Login() {
  const { setUser } = useAuth();
  const { state } = useLocation();
  const form = useSubmit(async (values) => setUser((await api.post('/auth/login', values)).user));
  const away = useAlreadyIn();
  if (away) return away;
  return (
    <Shell title="Log in" foot={<>New here? <Link to="/signup" state={state}>Create an account</Link></>}>
      <form className="stack" onSubmit={form.submit} noValidate>
        {state?.changed && !form.banner && <Notice kind="good">Password changed. Log in with the new one.</Notice>}
        {form.banner && <Notice>{form.banner}</Notice>}
        <Field label="Email" name="email" type="email" autoComplete="email" error={form.fields.email} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" error={form.fields.password} />
        <Button type="submit" busy={form.busy}>Log in</Button>
        <Link to="/forgot-password">Forgot your password?</Link>
      </form>
    </Shell>
  );
}

export function Signup() {
  const { setUser } = useAuth();
  const { state } = useLocation();
  const form = useSubmit(async (values) => setUser((await api.post('/auth/register', values)).user));
  const away = useAlreadyIn();
  if (away) return away;
  return (
    <Shell title="Create your account" foot={<>Already have one? <Link to="/login" state={state}>Log in</Link></>}>
      <form className="stack" onSubmit={form.submit} noValidate>
        {form.banner && <Notice>{form.banner}</Notice>}
        <Field label="Name" name="name" autoComplete="name" maxLength={80} error={form.fields.name} />
        <Field label="Email" name="email" type="email" autoComplete="email" error={form.fields.email} />
        <Field label="Password" name="password" type="password" autoComplete="new-password" hint="At least 10 characters" error={form.fields.password} />
        <Button type="submit" busy={form.busy}>Create account</Button>
      </form>
    </Shell>
  );
}

export function ForgotPassword() {
  const [sent, setSent] = useState(null);
  const form = useSubmit(async (values) => { await api.post('/auth/forgot-password', values); setSent(values.email); });
  return (
    <Shell title="Reset your password" foot={<Link to="/login">Back to log in</Link>}>
      {sent ? (
        <Notice kind="good">If {sent} has an account, a reset link is on its way. It works for 30 minutes.</Notice>
      ) : (
        <form className="stack" onSubmit={form.submit} noValidate>
          {form.banner && <Notice>{form.banner}</Notice>}
          <Field label="Email" name="email" type="email" autoComplete="email" error={form.fields.email} />
          <Button type="submit" busy={form.busy}>Email me a link</Button>
        </form>
      )}
    </Shell>
  );
}

export function ResetPassword() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const form = useSubmit(async (values) => {
    await api.post(`/auth/reset-password/${encodeURIComponent(token)}`, values);
    setUser(null);
    navigate('/login', { replace: true, state: { changed: true } });
  });
  return (
    <Shell title="Choose a new password" foot={<Link to="/forgot-password">Request a new link</Link>}>
      <form className="stack" onSubmit={form.submit} noValidate>
        {form.banner && <Notice>{form.banner}</Notice>}
        <Field label="New password" name="password" type="password" autoComplete="new-password" hint="At least 10 characters" error={form.fields.password} />
        <Button type="submit" busy={form.busy}>Change password</Button>
      </form>
    </Shell>
  );
}

// Admins confirm each login with a code from their phone.
export function TwoStep() {
  const { user, setUser } = useAuth();
  const { state } = useLocation();
  const [setup, setSetup] = useState(null);
  const [failed, setFailed] = useState(null);
  const asked = useRef(false);
  const needsSetup = user?.step === 'setup';
  useEffect(() => {
    if (!needsSetup || asked.current) return;
    asked.current = true;
    api.post('/auth/two-step/setup').then(setSetup, (e) => setFailed(e.message));
  }, [needsSetup]);
  const form = useSubmit(async (values) => setUser((await api.post('/auth/two-step/verify', values)).user));
  if (user === undefined) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.step) return <Navigate to={/^\/(?![/\\])/.test(state?.from || '') ? state.from : homeFor(user.role)} replace />;
  return (
    <Shell title={needsSetup ? 'Set up two-step login' : 'Enter your code'}>
      <form className="stack" onSubmit={form.submit} noValidate>
        {needsSetup ? (
          <>
            <p>Admin accounts need a code from an authenticator app, such as Google Authenticator. Scan this with the app, then enter the code it shows.</p>
            {failed && <Notice>{failed}</Notice>}
            {setup && <img className="qr" src={setup.qr} alt="QR code for your authenticator app" width="190" height="190" />}
            {setup && <p className="muted">Can't scan it? Enter this key instead: <span className="key">{setup.key.match(/.{4}/g).join(' ')}</span></p>}
          </>
        ) : <p>Open your authenticator app and enter the code for Parcel Swift.</p>}
        {form.banner && <Notice>{form.banner}</Notice>}
        <Field label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus={!needsSetup} className="code" error={form.fields.code} />
        <Button type="submit" busy={form.busy}>{needsSetup ? 'Turn on and continue' : 'Continue'}</Button>
      </form>
    </Shell>
  );
}

export function VerifyEmail() {
  const { token } = useParams();
  const { user, setUser } = useAuth();
  const [state, setState] = useState({ busy: true });
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    api.post(`/auth/verify-email/${encodeURIComponent(token)}`).then(
      () => {
        setState({ done: true });
        setUser((u) => (u ? { ...u, emailVerified: true } : u));
      },
      (e) => setState({ error: e.message })
    );
  }, [token, setUser]);
  return (
    <Shell title={state.done ? 'Email confirmed' : state.error ? 'That link no longer works' : 'Confirming your email'}>
      <div className="stack">
        {state.error && <p>{state.error} Log in to send yourself a new one.</p>}
        {state.done && <p>You can book your first delivery now.</p>}
        {!state.busy && <Link className="btn btn-primary" to={user ? '/addtocart' : '/login'}>{user ? 'Send a parcel' : 'Log in'}</Link>}
      </div>
    </Shell>
  );
}
