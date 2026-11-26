import { useState } from 'react';
import { Compass } from 'lucide-react';
import { api } from './api';
import type { Student } from './types';

export default function SignIn({ onStudent }: { onStudent: (student: Student) => void }) {
  const [register, setRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const student = register ? await api.register(name.trim(), email.trim(), password)
        : await api.login(email.trim(), password);
      onStudent(student);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function openDemo() {
    setBusy(true);
    setError('');
    try {
      onStudent(await api.student(1));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <main className="account-screen">
    <section className="panel account-panel">
      <div className="account-brand"><Compass size={27} /> Campus Compass</div>
      <h1>{register ? 'Create your account' : 'Sign in'}</h1>
      <p>Build your BITS Goa timetable and plan walks to class.</p>
      <form onSubmit={submit}>
        {register && <label>Name<input required maxLength={100} autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></label>}
        <label>Email<input type="email" required maxLength={254} autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label>Password<input type="password" required minLength={register ? 8 : undefined} maxLength={128}
          autoComplete={register ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} /></label>
        {register && <p className="account-hint">Use at least 8 characters for this Campus Compass account.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
      </form>
      <div className="account-actions">
        <button className="text-button" disabled={busy} onClick={() => { setRegister(!register); setPassword(''); setError(''); }}>
          {register ? 'Back to sign in' : 'Create an account'}
        </button>
        <button className="text-button" disabled={busy} onClick={() => void openDemo()}>Explore demo</button>
      </div>
    </section>
  </main>;
}
