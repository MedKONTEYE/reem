/**
 * Enveloppe une fonction de contrôleur asynchrone pour que toute promesse
 * rejetée soit transmise au middleware d'erreur d'Express 4.
 */
export const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};
