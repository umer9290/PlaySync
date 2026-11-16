import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import MyFacilities from './pages/MyFacilities';
import FacilityForm from './pages/FacilityForm';
import ManageSlots from './pages/ManageSlots';

// only lets a logged-in owner see the page
function OwnerRoute({ children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  if (user.role !== 'owner') return <Navigate to="/" />;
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
    </Routes>
  );
}

export default App;