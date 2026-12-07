/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import api from "../lib/api";

export interface AuthUser {
    _id: string;
    name: string;
    email: string;
    plan: "free" | "pro";
    analysisCount: number;
    lastAnalysisDate?: string | null;
}

interface AuthContextValue {
    user: AuthUser | null;
    token: string | null;
    loading: boolean;
    login: (email: string, password: string) => Promise<void>;
    register: (name: string, email: string, password: string) => Promise<void>;
    logout: () => void;
    refreshUser: () => Promise<void>;
    setUser: React.Dispatch<React.SetStateAction<AuthUser | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [token, setToken] = useState<string | null>(() => localStorage.getItem("rankpilot_token"));
    const [user, setUser] = useState<AuthUser | null>(null);
    const [loading, setLoading] = useState<boolean>(() => Boolean(localStorage.getItem("rankpilot_token")));

    const refreshUser = useCallback(async () => {
        const stored = localStorage.getItem("rankpilot_token");
        if (!stored) return;
        try {
            const { data } = await api.get("/auth/user");
            if (data.success && data.user) {
                setUser(data.user);
            } else {
                localStorage.removeItem("rankpilot_token");
                setToken(null);
                setUser(null);
            }
        } catch {
            localStorage.removeItem("rankpilot_token");
            setToken(null);
            setUser(null);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        const stored = localStorage.getItem("rankpilot_token");
        if (!stored) return;
        api.get("/auth/user")
            .then(({ data }) => {
                if (!active) return;
                if (data.success && data.user) {
                    setUser(data.user);
                } else {
                    localStorage.removeItem("rankpilot_token");
                    setToken(null);
                    setUser(null);
                }
            })
            .catch(() => {
                if (!active) return;
                localStorage.removeItem("rankpilot_token");
                setToken(null);
                setUser(null);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const login = async (email: string, password: string) => {
        const { data } = await api.post("/auth/login", { email, password });
        if (!data.success) throw new Error(data.message || "Login failed");
        localStorage.setItem("rankpilot_token", data.token);
        setToken(data.token);
        setUser(data.user);
    };

    const register = async (name: string, email: string, password: string) => {
        const { data } = await api.post("/auth/register", { name, email, password });
        if (!data.success) throw new Error(data.message || "Registration failed");
        localStorage.setItem("rankpilot_token", data.token);
        setToken(data.token);
        setUser(data.user);
    };

    const logout = () => {
        localStorage.removeItem("rankpilot_token");
        setToken(null);
        setUser(null);
    };

    return (
        <AuthContext.Provider value={{ user, token, loading, login, register, logout, refreshUser, setUser }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) {
        throw new Error("useAuth must be used within AuthProvider");
    }
    return ctx;
}
