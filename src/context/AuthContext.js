import React, { createContext, useState, useContext, useEffect } from 'react';
import { Platform } from 'react-native';
import { setAuthToken, setUnauthorizedHandler } from '../services/api';
import { unregisterPush } from '../services/notifications';
import { authAPI } from '../services/api';
import { clearBrand, syncBrand } from '../services/brand';

const AuthContext = createContext({});

// Platform-safe storage (SecureStore doesn't work on web)
const storage = {
  getItem: async (key) => {
    if (Platform.OS === 'web') {
      return localStorage.getItem(key);
    }
    const SecureStore = require('expo-secure-store');
    return SecureStore.getItemAsync(key);
  },
  setItem: async (key, value) => {
    if (Platform.OS === 'web') {
      localStorage.setItem(key, value);
      return;
    }
    const SecureStore = require('expo-secure-store');
    return SecureStore.setItemAsync(key, value);
  },
  removeItem: async (key) => {
    if (Platform.OS === 'web') {
      localStorage.removeItem(key);
      return;
    }
    const SecureStore = require('expo-secure-store');
    return SecureStore.deleteItemAsync(key);
  },
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadUser();
  }, []);

  const loadUser = async () => {
    try {
      const userData = await storage.getItem('user');
      const token = await storage.getItem('token');
      if (userData && token) {
        setUser(JSON.parse(userData));
        setAuthToken(token);
        refreshProfile(); // in the background: rights, branding and details may have changed since last time
      }
    } catch (e) {
      console.error('Failed to load user:', e);
    } finally {
      setIsLoading(false);
    }
  };

  // Fetches the signed-in person again (role, manager rights, no-attendance, company branding) and keeps it.
  const refreshProfile = async () => {
    try {
      const fresh = await authAPI.getProfile();
      setUser(fresh);
      await storage.setItem('user', JSON.stringify(fresh));
      syncBrand(fresh.company?.brand ?? null);
    } catch { /* offline or signed out: keep what we have */ }
  };

  const login = async (userData, token) => {
    syncBrand(userData?.company?.brand ?? null);
    try {
      await storage.setItem('user', JSON.stringify(userData));
      await storage.setItem('token', token);
      setAuthToken(token);
      setUser(userData);
    } catch (e) {
      // Fallback: just set state even if storage fails
      setAuthToken(token);
      setUser(userData);
    }
  };

  const logout = async () => {
    await unregisterPush(); // while still signed in, so the server can drop this phone
    try {
      await storage.removeItem('user');
      await storage.removeItem('token');
    } catch (e) {
      // ignore storage errors
    }
    setAuthToken(null);
    setUser(null);
    clearBrand();
  };

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
