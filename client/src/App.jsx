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

// only lets a logged-in owner see the page
function OwnerRoute({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  if (user.role !== 'owner') return <Navigate to="/" />;
  return children;
}

// only lets a logged-in admin see the page
function AdminRoute({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  if (user.role !== 'admin') return <Navigate to="/" />;
  return children;
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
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
    </Routes>
  );
}

export default App;