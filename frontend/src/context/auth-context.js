"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AuthApiError, getCurrentUser, loginCustomer, logoutCustomer } from "@/lib/auth-api";
import { CustomerProfileApiError, updateCustomerProfile } from "@/lib/customer-profile-api";

const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [csrfToken, setCsrfToken] = useState(null);
  const [status, setStatus] = useState("loading");
  const [sessionError, setSessionError] = useState(null);
  const generation = useRef(0);

  const refresh = useCallback(async ({ preserveOnError = false } = {}) => {
    const currentGeneration = ++generation.current;
    setStatus("loading");
    setSessionError(null);
    try {
      const identity = await getCurrentUser();
      if (generation.current !== currentGeneration) return identity.user;
      setUser(identity.user);
      setCsrfToken(identity.csrfToken);
      setStatus("authenticated");
      return identity.user;
    } catch (error) {
      if (generation.current !== currentGeneration) throw error;
      if (error instanceof AuthApiError && error.status === 401) {
        setUser(null);
        setCsrfToken(null);
        setStatus("anonymous");
        setSessionError(null);
        return null;
      }
      if (error instanceof AuthApiError && error.status === 429) {
        setSessionError(error);
        setStatus(user ? "authenticated" : "indeterminate");
        throw error;
      }
      setSessionError(error);
      setStatus(preserveOnError && user ? "authenticated" : "indeterminate");
      throw error;
    }
  }, [user]);

  useEffect(() => {
    let mounted = true;
    const currentGeneration = ++generation.current;
    getCurrentUser()
      .then((identity) => {
        if (!mounted || generation.current !== currentGeneration) return;
        setUser(identity.user);
        setCsrfToken(identity.csrfToken);
        setStatus("authenticated");
      })
      .catch((error) => {
        if (!mounted || generation.current !== currentGeneration) return;
        if (error instanceof AuthApiError && error.status === 401) {
          setUser(null);
          setCsrfToken(null);
          setStatus("anonymous");
          setSessionError(null);
        } else {
          setStatus("indeterminate");
          setSessionError(error);
        }
      });
    return () => {
      mounted = false;
      if (generation.current === currentGeneration) generation.current += 1;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const currentGeneration = ++generation.current;
    setStatus("loading");
    setSessionError(null);
    try {
      const identity = await loginCustomer(credentials);
      if (generation.current !== currentGeneration) throw new Error("La solicitud de sesión fue reemplazada.");
      setUser(identity.user);
      setCsrfToken(identity.csrfToken);
      setStatus("authenticated");
      setSessionError(null);
      return identity.user;
    } catch (error) {
      if (generation.current === currentGeneration) {
        if (error instanceof AuthApiError && error.status === 401) {
          setUser(null);
          setCsrfToken(null);
          setStatus("anonymous");
          setSessionError(null);
        } else {
          setStatus("indeterminate");
          setSessionError(error);
        }
      }
      throw error;
    }
  }, []);

  const logout = useCallback(async ({ onSessionMissing } = {}) => {
    const logoutGeneration = ++generation.current;
    let token = csrfToken;
    if (!token) {
      try {
        const identity = await getCurrentUser();
        if (generation.current !== logoutGeneration) {
          throw new Error("La solicitud de cierre de sesión fue reemplazada.");
        }
        token = identity.csrfToken;
        setUser(identity.user);
        setCsrfToken(token);
        setStatus("authenticated");
      } catch (error) {
        if (generation.current === logoutGeneration) {
          const sessionMissing = error instanceof AuthApiError && error.status === 401;
          if (sessionMissing) {
            setUser(null);
            setCsrfToken(null);
            setStatus("anonymous");
            setSessionError(null);
          } else if (user) {
            setStatus("authenticated");
          } else {
            setStatus("indeterminate");
          }
          setSessionError(sessionMissing ? null : error);
          if (sessionMissing) onSessionMissing?.();
        }
        throw error;
      }
    }
    const currentGeneration = generation.current;
    try {
      await logoutCustomer(token);
    } catch (error) {
      if (
        generation.current === currentGeneration &&
        error instanceof AuthApiError &&
        error.status === 401
      ) {
        setUser(null);
        setCsrfToken(null);
        setSessionError(null);
        setStatus("anonymous");
        onSessionMissing?.();
        return null;
      }
      throw error;
    }
    if (generation.current !== currentGeneration) return;
    setUser(null);
    setCsrfToken(null);
    setSessionError(null);
    setStatus("anonymous");
  }, [csrfToken, user]);

  const saveCustomerPhone = useCallback(async (phone, expectedUserId) => {
    const operationGeneration = generation.current;
    if (!user || user.role.toUpperCase() !== "CUSTOMER" || user.id !== expectedUserId) {
      throw new Error("La cuenta cambió. Actualiza la página e inténtalo de nuevo.");
    }

    let identity;
    try {
      identity = await getCurrentUser();
    } catch (error) {
      if (generation.current === operationGeneration && error instanceof AuthApiError && error.status === 401) {
        setUser(null);
        setCsrfToken(null);
        setSessionError(null);
        setStatus("anonymous");
      }
      throw error;
    }
    if (generation.current !== operationGeneration) {
      throw new Error("La cuenta cambió durante la solicitud.");
    }
    if (identity.user.id !== expectedUserId || identity.user.role.toUpperCase() !== "CUSTOMER") {
      setUser(identity.user);
      setCsrfToken(identity.csrfToken);
      setStatus("authenticated");
      throw new Error("La cuenta cambió. Actualiza la página antes de guardar.");
    }

    if (generation.current !== operationGeneration) {
      throw new Error("La cuenta cambió durante la solicitud.");
    }
    setCsrfToken(identity.csrfToken);
    let profile;
    try {
      profile = await updateCustomerProfile(phone, identity.csrfToken);
    } catch (error) {
      if (
        generation.current === operationGeneration &&
        error instanceof CustomerProfileApiError &&
        error.status === 401
      ) {
        setUser(null);
        setCsrfToken(null);
        setSessionError(null);
        setStatus("anonymous");
      }
      throw error;
    }
    if (generation.current !== operationGeneration) {
      throw new Error("La cuenta cambió durante la solicitud.");
    }
    return profile;
  }, [user]);

  const value = useMemo(
    () => ({ user, csrfToken, status, sessionError, refresh, login, logout, saveCustomerPhone }),
    [user, csrfToken, status, sessionError, refresh, login, logout, saveCustomerPhone],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth debe usarse dentro de AuthProvider.");
  return context;
}
