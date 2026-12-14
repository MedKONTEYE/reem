import request from 'supertest';
import { createApp } from './src/app.js';
import { prisma } from './src/config/prisma.js';
import { hashPassword } from './src/services/auth.service.js';

const app = createApp();
const email = `diag-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@reem.test`;
const password = 'MotDePasseTest!2026';
let userId;
try {
  const user = await prisma.user.create({
    data: { email, passwordHash: await hashPassword(password), status: 'ACTIVE' },
  });
  userId = user.id;
  const agent = request.agent(app);
  const login = await agent.post('/api/auth/login').send({ email, password });
  console.log('login', login.status);
  const session = await prisma.session.findFirst({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
  const now = new Date();
  console.log('session', JSON.stringify({
    createdAt: session.createdAt.toISOString(),
    lastUsedAt: session.lastUsedAt?.toISOString() ?? null,
    expiresAt: session.expiresAt.toISOString(),
    now: now.toISOString(),
    ageCreatedMin: Math.round((now - session.createdAt) / 60000),
    ageLastUsedMin: session.lastUsedAt ? Math.round((now - session.lastUsedAt) / 60000) : null,
  }));
  const me1 = await agent.get('/api/auth/me');
  console.log('me1', me1.status, me1.body?.error?.code ?? '');
  const me2 = await agent.get('/api/auth/me');
  console.log('me2', me2.status, me2.body?.error?.code ?? '');
} finally {
  if (userId) {
    await prisma.auditLog.deleteMany({ where: { actorId: userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
  }
  await prisma.$disconnect();
}
