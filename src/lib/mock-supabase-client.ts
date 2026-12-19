import type { Session, User } from "@supabase/supabase-js";

const ADMIN_EMAILS = new Set(["csharpdersleribyisi@gmail.com"]);
const USERS_KEY = "sharp_co_mock_users_v1";
const SESSION_KEY = "sharp_co_mock_session_v1";

type StoredUser = {
  id: string;
  email: string;
  passwordHash: string;
};

type AuthListener = (event: string, session: Session | null) => void;

const memoryStorage = new Map<string, string>();
const listeners = new Set<AuthListener>();

let forceMockBackend = false;

export function isSupabaseConfigured(): boolean {
  const url =
    import.meta.env["VITE_SUPABASE_URL"] ||
    (typeof process !== "undefined" ? process.env["SUPABASE_URL"] : undefined);
  const key =
    import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
    (typeof process !== "undefined" ? process.env["SUPABASE_PUBLISHABLE_KEY"] : undefined);
  return Boolean(url && key);
}

export function isUsingMockBackend(): boolean {
  return forceMockBackend || !isSupabaseConfigured();
}

export function enableMockBackend() {
  forceMockBackend = true;
}

function readStorage(key: string): string | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Fallback to in-memory storage when localStorage is unavailable.
  }
  return memoryStorage.get(key) ?? null;
}

function writeStorage(key: string, value: string | null) {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
      return;
    }
  } catch {
    // Fallback to in-memory storage when localStorage is unavailable.
  }
  if (value === null) memoryStorage.delete(key);
  else memoryStorage.set(key, value);
}

function loadUsers(): StoredUser[] {
  const raw = readStorage(USERS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StoredUser[]) : [];
  } catch {
    return [];
  }
}

function saveUsers(users: StoredUser[]) {
  writeStorage(USERS_KEY, JSON.stringify(users));
}

function makeMockUser(id: string, email: string): User {
  return {
    id,
    email,
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    aud: "authenticated",
    created_at: new Date().toISOString(),
  };
}

function makeMockSession(user: User): Session {
  return {
    access_token: `mock.${btoa(user.id)}.sig`,
    refresh_token: "mock-refresh-token",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: "bearer",
    user,
  };
}

function loadSession(): Session | null {
  const raw = readStorage(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Session;
  } catch {
    return null;
  }
}

function saveSession(session: Session | null, event: string) {
  writeStorage(SESSION_KEY, session ? JSON.stringify(session) : null);
  for (const listener of listeners) {
    listener(event, session);
  }
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof globalThis.crypto?.subtle !== "undefined") {
    const buf = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function randomId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `mock-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

let warned = false;
function warnOnce() {
  if (!warned) {
    warned = true;
    console.warn("[AI Studio] Supabase env vars not configured — using local mock auth client.");
  }
}

export function createMockSupabaseClient() {
  warnOnce();
  return {
    auth: {
      async getSession() {
        return { data: { session: loadSession() }, error: null };
      },
      async getUser() {
        const session = loadSession();
        return { data: { user: session?.user ?? null }, error: null };
      },
      onAuthStateChange(callback: AuthListener) {
        listeners.add(callback);
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                listeners.delete(callback);
              },
            },
          },
        };
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const normalized = email.trim().toLowerCase();
        const users = loadUsers();
        const user = users.find((u) => u.email === normalized);
        if (!user) {
          return { data: { user: null, session: null }, error: new Error("Invalid login credentials") };
        }
        const hashed = await hashPassword(password, normalized);
        if (user.passwordHash !== hashed) {
          return { data: { user: null, session: null }, error: new Error("Invalid login credentials") };
        }
        const session = makeMockSession(makeMockUser(user.id, user.email));
        saveSession(session, "SIGNED_IN");
        return { data: { user: session.user, session }, error: null };
      },
      async signUp({ email, password }: { email: string; password: string }) {
        const normalized = email.trim().toLowerCase();
        const users = loadUsers();
        const existing = users.find((u) => u.email === normalized);
        if (existing) {
          return { data: { user: null, session: null }, error: new Error("User already registered") };
        }
        const passwordHash = await hashPassword(password, normalized);
        const stored: StoredUser = { id: randomId(), email: normalized, passwordHash };
        saveUsers([...users, stored]);
        const session = makeMockSession(makeMockUser(stored.id, stored.email));
        saveSession(session, "SIGNED_IN");
        return { data: { user: session.user, session }, error: null };
      },
      async signOut() {
        saveSession(null, "SIGNED_OUT");
        return { error: null };
      },
      async resetPasswordForEmail(_email: string) {
        return { data: {}, error: null };
      },
      async updateUser({ password }: { password?: string }) {
        const session = loadSession();
        if (!session?.user.email) {
          return { data: { user: null }, error: new Error("Not signed in") };
        }
        if (password) {
          const email = session.user.email.toLowerCase();
          const passwordHash = await hashPassword(password, email);
          const users = loadUsers().map((u) => (u.email === email ? { ...u, passwordHash } : u));
          saveUsers(users);
        }
        saveSession(session, "USER_UPDATED");
        return { data: { user: session.user }, error: null };
      },
      async setSession(tokens: { access_token: string; refresh_token: string }) {
        const session = loadSession();
        if (!session) {
          return { data: { user: null, session: null }, error: new Error("Invalid session") };
        }
        const next: Session = {
          ...session,
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token,
        };
        saveSession(next, "SIGNED_IN");
        return { data: { user: next.user, session: next }, error: null };
      },
    },
    async rpc(fn: string, args?: Record<string, unknown>) {
      if (fn === "has_role") {
        const userId = typeof args?.["_user_id"] === "string" ? args["_user_id"] : "";
        const role = typeof args?.["_role"] === "string" ? args["_role"] : "";
        if (role !== "admin" || !userId) return { data: false, error: null };
        const session = loadSession();
        const email = session?.user.id === userId ? session.user.email?.toLowerCase() : undefined;
        return { data: Boolean(email && ADMIN_EMAILS.has(email)), error: null };
      }
      return { data: null, error: null };
    },
    from(_table: string) {
      return {
        select: () => ({
          eq: () => ({
            gte: () => ({
              order: async () => ({ data: [], error: null }),
            }),
            order: async () => ({ data: [], error: null }),
          }),
          order: async () => ({ data: [], error: null }),
        }),
        update: () => ({
          eq: () => ({
            select: async () => ({ data: [], error: null }),
          }),
        }),
      };
    },
  };
}
