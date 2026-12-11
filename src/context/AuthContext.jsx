import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

const AuthContext = createContext(null);
const ROLE_PERMISSIONS = {
  owner: ["*"],
  admin: ["products", "categories", "orders", "customers", "communications", "delivery", "promotions", "content", "reviews", "finance"],
  sales_staff: ["orders", "customers", "communications", "delivery"],
  inventory_staff: ["products", "categories", "inventory"],
  finance_staff: ["finance"],
};

async function fetchProfile(user) {
  if (!user) return null;
  const { data, error } = await supabase.from("profiles").select("id, full_name, email, phone, role, is_active").eq("id", user.id).maybeSingle();
  if (error) throw error;
  return data;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const loadSession = async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error) console.error("Unable to restore the session:", error.message);
      if (!mounted) return;
      setUser(data.session?.user ?? null);
      try { setProfile(await fetchProfile(data.session?.user)); }
      catch (profileError) { console.error("Unable to load the user profile:", profileError.message); setProfile(null); }
      finally { if (mounted) setLoading(false); }
    };
    loadSession();
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      setUser(session?.user ?? null);
      if (!session?.user) { setProfile(null); setLoading(false); }
      else setTimeout(async () => {
        try {
          const nextProfile = await fetchProfile(session.user);
          if (mounted) setProfile(nextProfile);

          if (event === "SIGNED_IN" && nextProfile?.role === "customer" && nextProfile.is_active !== false) {
            const { error: notificationError } = await supabase.rpc("record_customer_login_notification");
            if (notificationError) console.error("Unable to record customer sign-in notification:", notificationError.message);
          }
        } catch (profileError) {
          if (mounted) setProfile(null);
          console.error("Unable to load the user profile:", profileError.message);
        }
      }, 0);
    });
    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, []);

  const login = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    const nextProfile = await fetchProfile(data.user);
    setUser(data.user);
    setProfile(nextProfile);
    return { user: data.user, profile: nextProfile };
  };

  const logout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setUser(null); setProfile(null);
  };

  const permissions = ROLE_PERMISSIONS[profile?.role] || [];
  const value = { user, profile, loading, isAdmin: Boolean(profile && profile.is_active !== false && ROLE_PERMISSIONS[profile.role]), permissions, can: (permission) => permissions.includes("*") || permissions.includes(permission), login, logout };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
