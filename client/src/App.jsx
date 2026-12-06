import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import MyFacilities from './pages/MyFacilities';
import FacilityForm from './pages/FacilityForm';
import ManageSlots from './pages/ManageSlots';
import AdminFacilities from './pages/AdminFacilities';
import AdminUsers from './pages/AdminUsers';
import SearchFacilities from './pages/SearchFacilities';
import FacilityDetails from './pages/FacilityDetails';
import MyBookings from './pages/MyBookings';
import OwnerBookings from './pages/OwnerBookings';
import Notifications from './pages/Notifications';
import CreateGame from './pages/CreateGame';
import FindGames from './pages/FindGames';
import MyGames from './pages/MyGames';
import Layout from './components/Layout';

// the page each role starts on
function homeFor(role) {
  if (role === 'admin') return '/admin/facilities';
  if (role === 'owner') return '/my-facilities';
  return '/search';
}

// only lets a logged-in owner see the page
function OwnerRoute({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  if (user.role !== 'owner') return <Navigate to={homeFor(user.role)} />;
  return children;
}

// only lets a logged-in admin see the page
function AdminRoute({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  if (user.role !== 'admin') return <Navigate to={homeFor(user.role)} />;
  return children;
}

// only lets a logged-in player see the page
function PlayerRoute({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  if (user.role !== 'player') return <Navigate to={homeFor(user.role)} />;
  return children;
}

// lets any logged-in user see the page
function AnyUserRoute({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  return children;
}

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      {/* every other page shares the header, footer and toasts */}
      <Route element={<Layout />}>
      <Route path="/" element={<Home />} />
      <Route
        path="/search"
        element={
          <PlayerRoute>
            <SearchFacilities />
          </PlayerRoute>
        }
      />
      <Route
        path="/facilities/:id/view"
        element={
          <PlayerRoute>
            <FacilityDetails />
          </PlayerRoute>
        }
      />
      <Route
        path="/my-bookings"
        element={
          <PlayerRoute>
            <MyBookings />
          </PlayerRoute>
        }
      />
      <Route
        path="/games/new"
        element={
          <PlayerRoute>
            <CreateGame />
          </PlayerRoute>
        }
      />
      <Route
        path="/games"
        element={
          <PlayerRoute>
            <FindGames />
          </PlayerRoute>
        }
      />
      <Route
        path="/my-games"
        element={
          <PlayerRoute>
            <MyGames />
          </PlayerRoute>
        }
      />
      <Route
        path="/my-facilities"
        element={
          <OwnerRoute>
            <MyFacilities />
          </OwnerRoute>
        }
      />
      <Route
        path="/facilities/new"
        element={
          <OwnerRoute>
            <FacilityForm />
          </OwnerRoute>
        }
      />
      <Route
        path="/facilities/:id/edit"
        element={
          <OwnerRoute>
            <FacilityForm />
          </OwnerRoute>
        }
      />
      <Route
        path="/facilities/:id/slots"
        element={
          <OwnerRoute>
            <ManageSlots />
          </OwnerRoute>
        }
      />
      <Route
        path="/owner-bookings"
        element={
          <OwnerRoute>
            <OwnerBookings />
          </OwnerRoute>
        }
      />

      <Route
        path="/notifications"
        element={
          <AnyUserRoute>
            <Notifications />
          </AnyUserRoute>
        }
      />

      <Route
        path="/admin/facilities"
        element={
          <AdminRoute>
            <AdminFacilities />
          </AdminRoute>
        }
      />

      <Route
        path="/admin/users"
        element={
          <AdminRoute>
            <AdminUsers />
          </AdminRoute>
        }
      />
      </Route>
    </Routes>
  );
}

export default App;