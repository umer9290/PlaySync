import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import AuthShell from '../components/AuthShell';
import Field from '../components/Field';
import Icon from '../components/Icon';

function Register() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('owner');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    // quick checks before we bother the server
    if (!fullName || !email || !password) {
      setError('Please fill in all the fields');
      return;
    }
    if (password.length < 8 || !/\d/.test(password)) {
      setError('Password must be at least 8 characters and include a number');
      return;
    }

    // phone is optional: 03001234567 or +92 300 1234567
    if (phone.trim() !== '') {
      if (!/^[\d\s+-]+$/.test(phone.trim())) {
        setError('Phone number can only have digits, spaces, dashes and a leading +');
        return;
      }
      const cleaned = phone.replace(/[\s-]/g, '');
      if (!/^(03\d{9}|\+923\d{9})$/.test(cleaned)) {
        setError('Enter a phone number like 03001234567 or +92 300 1234567');
        return;
      }
    }

    setLoading(true);
    try {
      const data = await apiRequest('/api/auth/register', 'POST', {
        fullName,
        email,
        password,
        role,
        phone,
      });
      login(data.token, data.user);
      navigate(data.user.role === 'owner' ? '/my-facilities' : '/search');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // live hints while typing (the real checks run again when the form is sent)
  const phoneCleaned = phone.replace(/[\s-]/g, '');
  const phoneBad = phone.trim() !== '' && !/^(03\d{9}|\+923\d{9})$/.test(phoneCleaned);
  const rules = [
    { ok: password.length >= 8, text: 'At least 8 characters' },
    { ok: /\d/.test(password), text: 'At least one number' },
  ];

  const roles = [
    { value: 'player', title: 'Player', text: 'Book courts and find games', icon: 'whistle' },
    { value: 'owner', title: 'Facility owner', text: 'List and manage your venue', icon: 'building' },
  ];

  return (
    <AuthShell
      wide
      title="Create your account"
      subtitle="Join PlaySync in under a minute."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="link">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit}>
        {error && (
          <div className="alert alert-error" role="alert">
            <Icon name="alert" className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <p className="label">I am a</p>
        <div className="grid grid-cols-2 gap-3 mb-5">
          {roles.map((r) => (
            <button
              type="button"
              key={r.value}
              onClick={() => setRole(r.value)}
              aria-pressed={role === r.value}
              className={
                'text-left rounded-2xl p-4 border transition-all duration-200 ' +
                (role === r.value
                  ? 'border-brand-hot bg-brand/15 shadow-[0_0_0_3px_rgba(255,51,71,0.15)]'
                  : 'border-line bg-white/[0.03] hover:border-[#3a3a44] hover:bg-white/[0.06]')
              }
            >
              <Icon name={r.icon} className={'w-6 h-6 mb-2 ' + (role === r.value ? 'text-brand-hot' : 'text-muted')} />
              <span className="block font-semibold">{r.title}</span>
              <span className="block text-xs text-muted mt-0.5">{r.text}</span>
            </button>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 gap-x-4">
          <Field label="Full name" icon="user">
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your name"
              autoComplete="name"
              className="input pl-11"
            />
          </Field>

          <Field label="Email" icon="mail">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className="input pl-11"
            />
          </Field>
        </div>

        <Field
          label="Phone number (optional)"
          icon="phone"
          hint="Format: 03001234567 or +92 300 1234567"
          error={phoneBad ? 'This does not look like a valid number yet' : ''}
        >
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="e.g. 03001234567"
            autoComplete="tel"
            className="input pl-11"
          />
        </Field>

        <Field
          label="Password"
          icon="lock"
          right={
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="text-muted hover:text-white p-1"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              <Icon name={showPassword ? 'eye-off' : 'eye'} className="w-[18px] h-[18px]" />
            </button>
          }
        >
          <input
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Choose a password"
            autoComplete="new-password"
            className="input pl-11 pr-11"
          />
        </Field>
        <ul className="-mt-2 mb-5 flex flex-wrap gap-x-5 gap-y-1 text-xs">
          {rules.map((r) => (
            <li key={r.text} className={'flex items-center gap-1.5 ' + (r.ok ? 'text-ok' : 'text-muted')}>
              <Icon name={r.ok ? 'check-circle' : 'clock'} className="w-3.5 h-3.5" />
              {r.text}
            </li>
          ))}
        </ul>

        <button type="submit" disabled={loading} className="btn btn-primary btn-lg w-full">
          {loading ? (
            'Creating account...'
          ) : (
            <>
              Create account <Icon name="arrow-right" className="w-5 h-5" />
            </>
          )}
        </button>
      </form>
    </AuthShell>
  );
}

export default Register;
