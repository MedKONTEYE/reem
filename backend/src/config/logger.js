import pino from 'pino';
import { env, isProd, isTest } from './env.js';

const transport = !isProd && !isTest
  ? {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'HH:MM:ss',
        ignore: 'pid,hostname',
      },
    }
  : undefined;

export const logger = pino({
  level: isTest ? 'silent' : env.NODE_ENV === 'development' ? 'debug' : 'info',
  redact: {
    // Aucune donnée sensible ne doit jamais atterrir dans les journaux.
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'password',
      'passwordHash',
      'token',
      'refreshToken',
      'accessToken',
      'body.password',
      'body.currentPassword',
      'body.newPassword',
    ],
    censor: '[redacted]',
  },
  transport,
});
