import { createContext, useContext, useEffect, useState } from 'react';
import { api } from './lib/api.js';

const AuthContext = createContext(null);

// Remembers who is logged in and shares it with every page.
// The token is kept in localStorage, so a refresh does not log you out.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // With a saved token we wait for the server to confirm it before showing pages
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('token')));

  useEffect(() => {
    if (!localStorage.getItem('token')) return;
    api('/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  // api.js sends this event when the server rejects our token
  useEffect(() => {
    const logOutHere = () => {
      localStorage.removeItem('token');
      setUser(null);
    };
    window.addEventListener('auth:expired', logOutHere);
    return () => window.removeEventListener('auth:expired', logOutHere);
  }, []);

  function saveSession({ token, user }) {
    localStorage.setItem('token', token);
    setUser(user);
  }

  const value = {
    user,
    loading,
    async login(email, password) {
      saveSession(await api('/auth/login', { method: 'POST', body: { email, password } }));
    },
    async register(name, email, password) {
      saveSession(await api('/auth/register', { method: 'POST', body: { name, email, password } }));
    },
    logout() {
      localStorage.removeItem('token');
      setUser(null);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
