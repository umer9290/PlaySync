import { Link } from 'react-router-dom';

function Home() {
  return (
    <div className="min-h-screen bg-gray-100 flex flex-col items-center justify-center">
      <h1 className="text-3xl font-bold text-green-700">PlaySync</h1>
      <p className="text-gray-600 mt-2">Facility search is coming soon.</p>
      <div className="mt-6 space-x-4">
        <Link to="/login" className="text-green-700 font-medium">Log in</Link>
        <Link to="/register" className="text-green-700 font-medium">Register</Link>
      </div>
    </div>
  );
}

export default Home;