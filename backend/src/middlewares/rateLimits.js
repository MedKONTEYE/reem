import rateLimit from 'express-rate-limit';

const common = {
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Trop de requêtes. Merci de patienter avant de réessayer.',
      },
      requestId: req.id,
    });
  },
};

/** Plafond global : protège l'API d'un usage abusif automatisé. */
export const globalLimiter = rateLimit({
  ...common,
  windowMs: 60_000,
  limit: 300,
});

/**
 * Connexion / inscription : limite stricte par adresse IP.
 * Le compteur par compte est géré séparément en base (failedLoginCount,
 * lockedUntil) car l'IP seule n'est pas un critère suffisant.
 */
export const authLimiter = rateLimit({
  ...common,
  windowMs: 15 * 60_000,
  limit: 15,
  skipSuccessfulRequests: true,
});

/**
 * Dépôt de bulletin : plafond volontairement bas.
 * La véritable protection contre le double vote est la contrainte d'unicité
 * en base, pas le rate limiting.
 */
/**
 * Rafraîchissement / déconnexion : plafond plus large que la connexion,
 * car le renouvellement est légitime toutes les 15 minutes.
 */
export const refreshLimiter = rateLimit({
  ...common,
  windowMs: 15 * 60_000,
  limit: 120,
});

/**
 * Signal d'activité du client : borné par utilisateur (et non par IP, pour ne
 * pas pénaliser les membres derrière une même adresse partagée).
 */
export const activityLimiter = rateLimit({
  ...common,
  windowMs: 15 * 60_000,
  limit: 60,
  keyGenerator: (req) => req.auth?.userId ?? req.ip,
});

export const voteLimiter = rateLimit({
  ...common,
  windowMs: 10 * 60_000,
  limit: 30,
  keyGenerator: (req) => `${req.ip}:${req.auth?.userId ?? 'anon'}`,
});
