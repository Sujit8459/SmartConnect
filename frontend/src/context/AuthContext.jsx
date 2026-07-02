import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { initSocket, disconnectSocket } from '../services/socket';
import { getOrCreateIdentityKeyPair, getIdentityKeyPair } from '../services/e2e';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const syncPublicKey = useCallback(async (userData) => {
    try {
      const keyPair = await getOrCreateIdentityKeyPair();
      if (keyPair?.publicKeyPem && userData?.publicKey !== keyPair.publicKeyPem) {
        await api.put('/users/profile', { publicKey: keyPair.publicKeyPem });
        setUser(prev => ({ ...prev, publicKey: keyPair.publicKeyPem }));
      }
    } catch (err) {
      console.warn('Public key sync failed:', err);
    }
  }, []);

  const loadUser = useCallback(async () => {
    const token = localStorage.getItem('accessToken');
    if (!token) { setLoading(false); return; }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      await syncPublicKey(data.user);
      initSocket(token);
    } catch {
      localStorage.removeItem('accessToken');
    } finally {
      setLoading(false);
    }
  }, [syncPublicKey]);

  useEffect(() => { loadUser(); }, [loadUser]);

  const signin = async (email, password) => {
    const { data } = await api.post('/auth/signin', { email, password });
    localStorage.setItem('accessToken', data.accessToken);
    setUser(data.user);
    await syncPublicKey(data.user);
    initSocket(data.accessToken);
    return data;
  };

  const signup = async (formData) => {
    const { data } = await api.post('/auth/signup', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    localStorage.setItem('accessToken', data.accessToken);
    setUser(data.user);
    await syncPublicKey(data.user);
    initSocket(data.accessToken);
    return data;
  };

  const signout = async () => {
    try { await api.post('/auth/signout'); } catch {}
    localStorage.removeItem('accessToken');
    setUser(null);
    disconnectSocket();
  };

  const updateUser = (updates) => setUser(prev => ({ ...prev, ...updates }));

  return (
    <AuthContext.Provider value={{ user, loading, signin, signup, signout, updateUser, loadUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
