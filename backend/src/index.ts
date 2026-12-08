import { env } from './config/env.js';
import { createApp } from './app.js';
import { pool } from './db/client.js';
import { operatorConfirmUpi, operatorRejectUpi, resumeInFlight } from './services/payment/orchestrator.js';
import { telegramService } from './services/messaging/telegramService.js';
import { solana } from './services/solana/solanaService.js';
import { log } from './utils/logger.js';

const server = createApp().listen(env.PORT, () => {
  log.info('SERVER', `SolUPI API on :${env.PORT}`, {
    network: env.SOLANA_NETWORK,
    messaging: env.MESSAGING_PROVIDER,
    demo: env.DEMO_MODE,
    settlementMode: env.upiSettlementMode,
    treasury: env.SOLANA_TREASURY_ADDRESS ?? 'NOT SET',
  });
  solana.assertNetwork().catch((err) => log.error('SOLANA', err.message));
  resumeInFlight().catch((err) => log.error('PAYMENT', `Resume failed: ${err.message}`));
  if (env.MESSAGING_PROVIDER === 'telegram' || env.TELEGRAM_BOT_TOKEN) {
    telegramService.startPolling({
      confirm: (paymentId, data) => operatorConfirmUpi(paymentId, data),
      reject: (paymentId, reason, chatId) => operatorRejectUpi(paymentId, reason, chatId),
    });
  }
});

async function shutdown(signal: string) {
  log.info('SERVER', `${signal} received, shutting down`);
  telegramService.stopPolling();
  server.close();
  await pool.end();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
