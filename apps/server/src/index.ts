import { createApp } from './app.js';
import { env } from './config/env.js';
import { ensurePersonalIdentitySeeded } from './services/identity-seed.service.js';
import { getRuntimeConfig } from './services/runtime-config.service.js';

async function bootstrap() {
  await getRuntimeConfig();
  await ensurePersonalIdentitySeeded();
  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`[JD-AI Server] Listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });
}

void bootstrap();
