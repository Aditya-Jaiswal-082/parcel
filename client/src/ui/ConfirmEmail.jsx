// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Button, Notice } from './bits';
import { useFeedback } from './feedback';

export default function ConfirmEmail() {
  const { user } = useAuth();
  const { toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  if (user.emailVerified) return null;
  const resend = async () => {
    setBusy(true);
    try { toast((await api.post('/auth/resend-verification')).message); } catch (err) { toast(err.message, 'error'); }
    setBusy(false);
  };
  return (
    <Notice kind="warn" action={<Button kind="quiet" busy={busy} onClick={resend}>Send a new link</Button>}>
      Confirm your email to start booking. We sent a link to {user.email}.
    </Notice>
  );
}
