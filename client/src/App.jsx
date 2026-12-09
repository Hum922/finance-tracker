import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import SetPassword from './pages/SetPassword.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Income from './pages/Income.jsx';
import Expenses from './pages/Expenses.jsx';
import InvestmentsSavings from './pages/InvestmentsSavings.jsx';
import Loans from './pages/Loans.jsx';
import Settings from './pages/Settings.jsx';
import Users from './pages/Users.jsx';

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <p className="center-note">Loading…</p>;

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" /> : <Login />} />
      <Route path="/set-password" element={<SetPassword />} />
      <Route path="/forgot-password" element={user ? <Navigate to="/" /> : <ForgotPassword />} />
      <Route element={user ? <Layout /> : <Navigate to="/login" />}>
        <Route index element={<Dashboard />} />
        <Route path="income" element={<Income />} />
        <Route path="expenses" element={<Expenses />} />
        <Route path="investments" element={<InvestmentsSavings />} />
        <Route path="loans" element={<Loans />} />
        <Route path="settings" element={<Settings />} />
        <Route path="users" element={user?.role === 'admin' ? <Users /> : <Navigate to="/" />} />
      </Route>
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );
}
