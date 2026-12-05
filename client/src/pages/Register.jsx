import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';

function Register() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('owner');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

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

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center px-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white w-full max-w-md p-8 rounded-lg shadow"
      >
        <h1 className="text-2xl font-bold text-green-700 mb-1">PlaySync</h1>
        <p className="text-gray-600 mb-6">Create your account</p>

        {error && (
          <div className="bg-red-100 text-red-700 text-sm p-3 rounded mb-4">
            {error}
          </div>
        )}

        <label className="block text-sm font-medium mb-1">Full name</label>
        <input
          type="text"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className="w-full border border-gray-300 rounded px-3 py-2 mb-4"
        />

        <label className="block text-sm font-medium mb-1">Email</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full border border-gray-300 rounded px-3 py-2 mb-4"
        />

        <label className="block text-sm font-medium mb-1">
          Phone number <span className="text-gray-500 font-normal">(optional)</span>
        </label>
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="e.g. 03001234567"
          className="w-full border border-gray-300 rounded px-3 py-2 mb-1"
        />

        <p className="text-xs text-gray-500 mb-4">
          Format: 03001234567 or +92 300 1234567
        </p>

        <label className="block text-sm font-medium mb-1">Password</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full border border-gray-300 rounded px-3 py-2 mb-1"
        />
        <p className="text-xs text-gray-500 mb-4">
          At least 8 characters, with at least one number
        </p>

        <label className="block text-sm font-medium mb-1">I am a</label>
        <select
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="w-full border border-gray-300 rounded px-3 py-2 mb-6"
        >
          <option value="owner">Facility owner</option>
          <option value="player">Player</option>
        </select>

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-green-600 text-white py-2 rounded font-medium hover:bg-green-700 disabled:opacity-50"
        >
          {loading ? 'Creating account...' : 'Register'}
        </button>

        <p className="text-sm text-gray-600 mt-4 text-center">
          Already have an account?{' '}
          <Link to="/login" className="text-green-700 font-medium">
            Log in
          </Link>
        </p>
      </form>
    </div>
  );
}

export default Register;