import { Router } from 'express';
import { getIntegrationsStatus } from '../config/env.js';
import { getDbDriver } from '../db/store.js';

const router = Router();

router.get('/', (_req, res) => {
  const integrations = getIntegrationsStatus();
  res.json({
    success: true,
    status: 'ok',
    service: 'CYBERSHIELD API',
    timestamp: new Date().toISOString(),
    database: {
      driver: getDbDriver(),
      connected: true,
    },
    integrations: {
      hibp: integrations.hibp.configured,
      virustotal: integrations.virustotal.configured,
      abuseipdb: integrations.abuseipdb.configured,
      ai: integrations.ai.configured,
      aiProvider: integrations.ai.provider,
      news: integrations.news.mode,
      googleOAuth: integrations.googleOAuth.configured,
      smtp: integrations.smtp.configured,
    },
  });
});

export default router;
