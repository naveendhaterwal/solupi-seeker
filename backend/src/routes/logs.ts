import { Router } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// Vercel's file system is read-only except the temp dir.
const LOG_DIR = process.env.VERCEL ? path.join(os.tmpdir(), 'solupi-logs') : path.resolve(__dirname, '../../logs');
const LOG_FILE = path.join(LOG_DIR, 'mobile.log');

// Ensure log directory exists
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

export const logsRouter = Router();

type LogEntry = {
  id?: string;
  level?: 'info' | 'warn' | 'error' | 'action';
  category?: string;
  message: string;
  data?: any;
  timestamp?: string;
  platform?: string;
};

// In-memory ring buffer of last 200 logs for instant querying
const logBuffer: Array<LogEntry & { receivedAt: string }> = [];
const MAX_BUFFER = 200;

function formatTerminalLog(entry: LogEntry): string {
  const ts = new Date().toLocaleTimeString();
  const level = (entry.level || 'info').toUpperCase();
  const cat = entry.category ? `[${entry.category}]` : '';
  const dataStr = entry.data ? ` | ${typeof entry.data === 'object' ? JSON.stringify(entry.data) : entry.data}` : '';
  
  // Terminal color codes
  let color = '\x1b[36m'; // cyan for info
  if (level === 'ACTION') color = '\x1b[32m'; // green for action
  if (level === 'WARN') color = '\x1b[33m'; // yellow for warn
  if (level === 'ERROR') color = '\x1b[31m'; // red for error
  const reset = '\x1b[0m';

  return `\x1b[90m${ts}\x1b[0m ${color}📱 [MOBILE:${level}]${reset} \x1b[1m${cat}\x1b[0m ${entry.message}${dataStr}`;
}

logsRouter.post('/', (req, res) => {
  const entries: LogEntry[] = Array.isArray(req.body) ? req.body : [req.body];
  const now = new Date().toISOString();

  for (const entry of entries) {
    if (!entry || !entry.message) continue;
    const enriched = {
      ...entry,
      level: entry.level || 'info',
      category: entry.category || 'App',
      receivedAt: now,
    };

    // 1. Output to server console for real-time visibility
    console.log(formatTerminalLog(enriched));

    // 2. Add to ring buffer
    logBuffer.push(enriched);
    if (logBuffer.length > MAX_BUFFER) {
      logBuffer.shift();
    }

    // 3. Append to mobile.log file
    try {
      const fileLine = `[${now}] [${enriched.level.toUpperCase()}] [${enriched.category}] ${enriched.message} ${enriched.data ? JSON.stringify(enriched.data) : ''}\n`;
      fs.appendFileSync(LOG_FILE, fileLine, 'utf8');
    } catch (err) {
      // ignore file write errors
    }
  }

  res.status(200).json({ ok: true, count: entries.length });
});

// GET /api/logs: view recent logs as JSON
logsRouter.get('/', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, MAX_BUFFER);
  const filterLevel = req.query.level as string | undefined;
  
  let result = logBuffer;
  if (filterLevel) {
    result = result.filter(l => l.level === filterLevel);
  }
  
  res.json({
    total: result.length,
    logs: result.slice(-limit),
  });
});

// GET /api/logs/raw: return the last N lines of mobile.log
logsRouter.get('/raw', (req, res) => {
  if (!fs.existsSync(LOG_FILE)) {
    return res.type('text/plain').send('No mobile logs yet.');
  }
  try {
    const content = fs.readFileSync(LOG_FILE, 'utf8');
    const lines = content.split('\n').filter(Boolean);
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    res.type('text/plain').send(lines.slice(-limit).join('\n'));
  } catch (err) {
    res.status(500).type('text/plain').send(`Error reading log: ${(err as Error).message}`);
  }
});

// DELETE /api/logs: clear log history
logsRouter.delete('/', (_req, res) => {
  logBuffer.length = 0;
  if (fs.existsSync(LOG_FILE)) {
    fs.writeFileSync(LOG_FILE, '', 'utf8');
  }
  res.json({ ok: true, message: 'Logs cleared' });
});
