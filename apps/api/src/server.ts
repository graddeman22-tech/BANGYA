import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';

const app = createApp();

const server = app.listen(env.API_PORT, () => {
  console.log(`BANGYA API listening on http://localhost:${env.API_PORT}`);
  console.log(`API docs available at http://localhost:${env.API_PORT}/api/docs`);
});

async function shutdown(signal: string) {
  console.log(`Received ${signal}. Closing server gracefully...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
