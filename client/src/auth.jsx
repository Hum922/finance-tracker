import { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    localStorage.removeItem('token');
    api.get('/auth/me')
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const finish = ({ user: signedInUser }) => setUser(signedInUser);
  const login = async (email, password) => finish(await api.post('/auth/login', { email, password }));
  const register = async (name, email, password, confirmPassword) =>
    finish(await api.post('/auth/register', { name, email, password, confirmPassword }));
  const logout = () => {
    setUser(null);
    void api.post('/auth/logout').catch(() => {});
  };

  return <Ctx.Provider value={{ user, setUser, loading, login, register, logout }}>{children}</Ctx.Provider>;
}
