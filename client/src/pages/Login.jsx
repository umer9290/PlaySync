import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import AuthShell from '../components/AuthShell';
import Field from '../components/Field';
import Icon from '../components/Icon';

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Please enter your email and password');
      return;
    }

    setLoading(true);
    try {
      const data = await apiRequest('/api/auth/login', 'POST', {
        email,
        password,
      });
      login(data.token, data.user);
      // each role goes to its own page after logging in
      if (data.user.role === 'admin') {
        navigate('/admin/facilities');
      } else if (data.user.role === 'owner') {
        navigate('/my-facilities');
      } else {
        navigate('/search');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to book courts and find players."
      footer={
        <>
          New to PlaySync?{' '}
          <Link to="/register" className="link">
            Create an account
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
            placeholder="Your password"
            autoComplete="current-password"
            className="input pl-11 pr-11"
          />
        </Field>

        <button type="submit" disabled={loading} className="btn btn-primary btn-lg w-full mt-2">
          {loading ? (
            'Logging in...'
          ) : (
            <>
              Log in <Icon name="arrow-right" className="w-5 h-5" />
            </>
          )}
        </button>
      </form>
    </AuthShell>
  );
}

export default Login;
