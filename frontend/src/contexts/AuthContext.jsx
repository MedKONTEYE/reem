import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../services/api.js';

const AuthContext = createContext(null);

/** Délai d'inactivité par défaut (15 min) — remplacé par la valeur du serveur dès la connexion. */
const DEFAULT_IDLE_TIMEOUT_MS = 15 * 60_000;
/** Fréquence du contrôle d'inactivité côté client. */
const IDLE_CHECK_MS = 15_000;
/** Signal d'activité envoyé au serveur au plus toutes les minutes d'activité réelle. */
const HEARTBEAT_MS = 60_000;
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'wheel', 'scroll', 'input'];

/**
 * État d'authentification côté client.
 *
 * La session réelle repose sur deux cookies httpOnly posés par l'API
 * (reem_at : jeton d'accès 15 min, reem_rt : renouvellement 7 jours).
 * Aucun jeton n'est lisible par JavaScript ni stocké dans localStorage.
 *
 * Déconnexion pour inactivité : souris, clavier, tactile, molette ou
 * défilement remettent l'horloge à zéro. Après 15 minutes sans aucun de ces
 * signes (délai annoncé par le serveur), la session est fermée côté serveur
 * puis l'interface repasse en mode anonyme. Un signal périodique
 * POST /auth/activity avertit le serveur de la présence de l'utilisateur
 * lorsque celui-ci n'émet aucun appel API.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // loading : on vérifie la session au démarrage ; inconnu tant que /auth/me n'a pas répondu.
  const [status, setStatus] = useState('loading');
  // null | 'idle' (inactivité) | 'expired' (session close côté serveur)
  const [sessionExpiredReason, setSessionExpiredReason] = useState(null);
  const [idleTimeoutMs, setIdleTimeoutMs] = useState(DEFAULT_IDLE_TIMEOUT_MS);

  const idleTimeoutRef = useRef(DEFAULT_IDLE_TIMEOUT_MS);
  const lastActivityRef = useRef(Date.now());
  const lastHeartbeatRef = useRef(Date.now());

  /** Applique le délai d'inactivité annoncé par le serveur, sans toucher à l'horloge locale. */
  const applyIdleTimeout = useCallback((sessionInfo) => {
    const fromMs = Number(sessionInfo?.idleTimeoutMs);
    const fromMinutes = Number(sessionInfo?.idleTimeoutMinutes) * 60_000;
    const timeout = fromMs > 0 ? fromMs : fromMinutes > 0 ? fromMinutes : null;
    if (timeout) {
      idleTimeoutRef.current = timeout;
      setIdleTimeoutMs(timeout);
    }
  }, []);

  /** Connexion, inscription ou reprise de session : l'horloge repart de zéro. */
  const applySessionInfo = useCallback(
    (sessionInfo) => {
      applyIdleTimeout(sessionInfo);
      const now = Date.now();
      lastActivityRef.current = now;
      lastHeartbeatRef.current = now;
    },
    [applyIdleTimeout],
  );

  useEffect(() => {
    let active = true;

    api
      .get('/auth/me')
      .then(({ data }) => {
        if (!active) return;
        applySessionInfo(data.data.session);
        setUser(data.data.user);
        setStatus('authenticated');
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setStatus('anonymous');
      });

    return () => {
      active = false;
    };
  }, []);

  // Le renouvellement silencieux a échoué (ou le serveur a clos la session
  // pour inactivité) : la session est définitivement close.
  useEffect(() => {
    function handleExpired(event) {
      setSessionExpiredReason(event.detail?.reason ?? 'expired');
      setUser(null);
      setStatus('anonymous');
    }
    window.addEventListener('reem:session-expired', handleExpired);
    return () => window.removeEventListener('reem:session-expired', handleExpired);
  }, []);

  const login = useCallback(
    async ({ email, password }) => {
      const { data } = await api.post('/auth/login', { email, password });
      applySessionInfo(data.data.session);
      setSessionExpiredReason(null);
      setUser(data.data.user);
      setStatus('authenticated');
      return data.data.user;
    },
    [applySessionInfo],
  );

  const register = useCallback(
    async (payload) => {
      const { data } = await api.post('/auth/register', payload);
      applySessionInfo(data.data.session);
      setSessionExpiredReason(null);
      setUser(data.data.user);
      setStatus('authenticated');
      return data.data.user;
    },
    [applySessionInfo],
  );

  const logout = useCallback(async (reason = null) => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Même si l'appel échoue (réseau coupé), l'état local est réinitialisé.
    } finally {
      setSessionExpiredReason(reason);
      setUser(null);
      setStatus('anonymous');
    }
  }, []);

  // Horloge d'inactivité : écoute les signes de présence, referme la session
  // au-delà du délai imparti et signale périodiquement la présence au serveur.
  useEffect(() => {
    if (status !== 'authenticated') return undefined;

    function markActivity() {
      lastActivityRef.current = Date.now();
    }

    async function checkIdle() {
      const now = Date.now();

      if (now - lastActivityRef.current >= idleTimeoutRef.current) {
        await logout('idle');
        return;
      }

      // Activité réelle depuis le dernier signal : on prévient le serveur,
      // sinon son horloge (dernière requête authentifiée) expirerait la
      // session alors que l'utilisateur est bien présent devant l'écran.
      const hadActivitySinceHeartbeat = lastActivityRef.current > lastHeartbeatRef.current;
      if (now - lastHeartbeatRef.current >= HEARTBEAT_MS && hadActivitySinceHeartbeat) {
        lastHeartbeatRef.current = now;
        try {
          const { data } = await api.post('/auth/activity');
          // Ne pas remettre l'horloge locale à zéro : seul un geste réel de
          // l'utilisateur le fait, sinon le délai réel dépasserait 15 minutes.
          applyIdleTimeout(data.data?.session);
        } catch (error) {
          if (error.code === 'SESSION_IDLE_TIMEOUT') {
            await logout('idle');
          } else if (error.code === 'SESSION_EXPIRED') {
            await logout('expired');
          }
          // Erreur réseau transitoire : on retentera au prochain contrôle.
        }
      }
    }

    function handleVisibilityChange() {
      // Onglet revenu au premier plan après une longue suspension des
      // minuteurs : le contrôle tranche immédiatement, sans attendre le tick.
      if (document.visibilityState === 'visible') void checkIdle();
    }

    ACTIVITY_EVENTS.forEach((eventName) => window.addEventListener(eventName, markActivity, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const timer = setInterval(() => {
      void checkIdle();
    }, IDLE_CHECK_MS);
    void checkIdle();

    return () => {
      ACTIVITY_EVENTS.forEach((eventName) => window.removeEventListener(eventName, markActivity));
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(timer);
    };
  }, [status, logout, applyIdleTimeout]);

  const updateUser = useCallback((patch) => {
    setUser((previous) => (previous ? { ...previous, ...patch } : previous));
  }, []);

  const value = useMemo(
    () => ({
      user,
      status,
      isAuthenticated: status === 'authenticated',
      isLoading: status === 'loading',
      sessionExpiredReason,
      idleTimeoutMinutes: Math.round(idleTimeoutMs / 60_000),
      login,
      register,
      logout,
      updateUser,
    }),
    [user, status, sessionExpiredReason, idleTimeoutMs, login, register, logout, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth doit être utilisé dans un AuthProvider.');
  }
  return context;
}
