import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

function MyFacilities() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <div className="max-w-3xl mx-auto bg-white p-6 rounded-lg shadow">
        <h1 className="text-2xl font-bold text-green-700">My Facilities</h1>
        <p className="text-gray-600 mt-2">Welcome, {user.full_name}!</p>
        <p className="text-gray-500 mt-4 text-sm">
          Your facilities will show up here (coming next).
        </p>
        <button
          onClick={handleLogout}
          className="mt-6 bg-gray-800 text-white px-4 py-2 rounded"
        >
          Log out
        </button>
      </div>
    </div>
  );
}

export default MyFacilities;