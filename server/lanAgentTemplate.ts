export function generateClSendLanAgentScript(defaultAppUrl: string): string {
  const safeAppUrl = String(defaultAppUrl || 'http://localhost:3000').replace(/[`$\\]/g, '');
  return `#!/usr/bin/env node
/**
 * ClSend Local LAN Agent (Zero-dependency Node.js >= 18)
 * - Direct machine-to-machine LAN TCP transfer on port 53317 (bypasses cloud servers & browser RAM limits)
 * - Automatic UDP LAN peer discovery on port 53318
 * - Auto-saves incoming files into ~/Downloads/ClSend
 * - Staging bridge for Windows Right-Click "Send to -> ClSend" & external software
 */
import http from 'http';
import dgram from 'dgram';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { exec } from 'child_process';

const AGENT_PORT = Number(process.env.CLSEND_AGENT_PORT || 53317);
const DISCOVERY_PORT = Number(process.env.CLSEND_DISCOVERY_PORT || 53318);
const DEFAULT_APP_URL = '${safeAppUrl}';
const AGENT_ID = os.hostname() + '-' + process.pid;
const SAVE_DIR = path.resolve(os.homedir(), 'Downloads', 'ClSend');

try {
  fs.mkdirSync(SAVE_DIR, { recursive: true });
} catch {}

function sanitizeName(name) {
  const base = path.basename(String(name || 'clsend-file')).replace(/[\\x00-\\x1f\\x7f<>:"/|?*]/g, '_').trim();
  return base || ('clsend-' + Date.now());
}

function getSafeSavePath(fileName) {
  const clean = sanitizeName(fileName);
  const ext = path.extname(clean);
  const stem = ext ? clean.slice(0, -ext.length) : clean;
  let candidate = path.resolve(SAVE_DIR, clean);
  let counter = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.resolve(SAVE_DIR, \`\${stem} (\${counter})\${ext}\`);
    counter += 1;
  }
  if (!candidate.startsWith(SAVE_DIR + path.sep)) {
    throw new Error('Invalid destination path');
  }
  return candidate;
}

function getLanIps() {
  const ips = [];
  const ifaces = os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    if (!Array.isArray(list)) continue;
    for (const iface of list) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }
  return ips;
}

function isAllowedOrigin(origin) {
  if (!origin) return false;
  return (
    /^https?:\\/\\/(localhost|127\\.0\\.0\\.1)(:\\d+)?$/i.test(origin) ||
    /^https:\\/\\/[a-z0-9-]+\\.(run\\.app|vercel\\.app|web\\.app|firebaseapp\\.com)$/i.test(origin)
  );
}

// CLI helper: node clsend-lan-agent.mjs --send <file1> <file2>...
const args = process.argv.slice(2);
if (args[0] === '--send') {
  const rawPaths = args.slice(1).filter(Boolean);
  const resolved = rawPaths.map((p) => path.resolve(p)).filter((p) => fs.existsSync(p));
  if (resolved.length > 0) {
    const body = JSON.stringify({ files: resolved });
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: AGENT_PORT,
        path: '/stage-files',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          'Origin': \`http://127.0.0.1:\${AGENT_PORT}\`,
        },
        timeout: 1500,
      },
      (res) => {
        res.resume();
        const url = \`\${DEFAULT_APP_URL}/?page=send&agent_staged=1\`;
        if (process.platform === 'win32') {
          exec(\`start "" "\${url}"\`);
        } else if (process.platform === 'darwin') {
          exec(\`open "\${url}"\`);
        } else {
          exec(\`xdg-open "\${url}"\`);
        }
        process.exit(0);
      }
    );
    req.on('error', () => {
      // Agent not running yet -> open web Send tab cleanly
      const url = \`\${DEFAULT_APP_URL}/?page=send\`;
      if (process.platform === 'win32') {
        exec(\`start "" "\${url}"\`);
      } else if (process.platform === 'darwin') {
        exec(\`open "\${url}"\`);
      } else {
        exec(\`xdg-open "\${url}"\`);
      }
      process.exit(0);
    });
    req.write(body);
    req.end();
  } else {
    process.exit(0);
  }
} else {
  const discoveredPeers = new Map();
  const stagedFiles = [];
  const receivedHistory = [];

  const server = http.createServer((req, res) => {
    const origin = req.headers.origin || '';
    if (isAllowedOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-File-Name, X-File-Size, X-Sender-Name, X-Sender-Device');
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url || '/', \`http://127.0.0.1:\${AGENT_PORT}\`);
    const pathname = url.pathname;

    if (req.method === 'GET' && pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: true,
          service: 'ClSend LAN Agent',
          version: '1.0.0',
          deviceName: os.hostname(),
          lanIps: getLanIps(),
          port: AGENT_PORT,
          saveDir: SAVE_DIR,
          stagedCount: stagedFiles.length,
          receivedCount: receivedHistory.length,
        })
      );
      return;
    }

    if (req.method === 'GET' && pathname === '/lan-peers') {
      const now = Date.now();
      const peers = [];
      for (const [key, peer] of discoveredPeers.entries()) {
        if (now - peer.lastSeenMs > 16000) {
          discoveredPeers.delete(key);
        } else {
          peers.push(peer);
        }
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, peers }));
      return;
    }

    if (req.method === 'POST' && pathname === '/stage-files') {
      let raw = '';
      req.on('data', (chunk) => {
        raw += chunk;
        if (raw.length > 1024 * 1024) req.destroy();
      });
      req.on('end', () => {
        try {
          const parsed = JSON.parse(raw || '{}');
          const files = Array.isArray(parsed.files) ? parsed.files : [];
          for (const p of files) {
            const abs = path.resolve(String(p));
            if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
              stagedFiles.push({
                id: 'stg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
                path: abs,
                name: path.basename(abs),
                size: fs.statSync(abs).size,
              });
            }
          }
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true, stagedCount: stagedFiles.length }));
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Invalid payload' }));
        }
      });
      return;
    }

    if (req.method === 'GET' && pathname === '/staged') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: true,
          files: stagedFiles.map((f) => ({ id: f.id, name: f.name, size: f.size })),
        })
      );
      return;
    }

    if (req.method === 'GET' && pathname.startsWith('/staged-file/')) {
      const id = decodeURIComponent(pathname.slice('/staged-file/'.length));
      const idx = stagedFiles.findIndex((f) => f.id === id);
      if (idx === -1) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const item = stagedFiles[idx];
      stagedFiles.splice(idx, 1);
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(item.size),
        'X-File-Name': encodeURIComponent(item.name),
      });
      fs.createReadStream(item.path).pipe(res);
      return;
    }

    // Direct LAN TCP HTTP file receiver -> streams straight to ~/Downloads/ClSend
    if ((req.method === 'POST' || req.method === 'PUT') && pathname === '/lan-receive') {
      const rawName = decodeURIComponent(String(req.headers['x-file-name'] || url.searchParams.get('name') || 'clsend-lan-file'));
      const senderName = decodeURIComponent(String(req.headers['x-sender-name'] || 'LAN Peer'));
      const destPath = getSafeSavePath(rawName);
      const out = fs.createWriteStream(destPath);
      let totalBytes = 0;

      req.on('data', (chunk) => {
        totalBytes += chunk.length;
      });

      req.pipe(out);

      out.on('finish', () => {
        const record = {
          id: 'lan_' + Date.now(),
          fileName: path.basename(destPath),
          size: totalBytes,
          savedPath: destPath,
          senderName,
          receivedAt: new Date().toISOString(),
        };
        receivedHistory.unshift(record);
        if (receivedHistory.length > 40) receivedHistory.length = 40;
        console.log(\`[ClSend LAN] Received \${record.fileName} (\${totalBytes} bytes) -> \${destPath}\`);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, ...record }));
      });

      out.on('error', () => {
        try { fs.unlinkSync(destPath); } catch {}
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Write failed' }));
      });
      return;
    }

    if (req.method === 'GET' && pathname === '/received') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, items: receivedHistory }));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Unknown endpoint' }));
  });

  server.listen(AGENT_PORT, '0.0.0.0', () => {
    console.log('====================================================');
    console.log(\`ClSend LAN Agent dang chay tai http://127.0.0.1:\${AGENT_PORT}\`);
    console.log(\`Thu muc tu dong luu tep: \${SAVE_DIR}\`);
    console.log('LAN IPs:', getLanIps().join(', ') || 'localhost');
    console.log('====================================================');
  });

  // UDP LAN peer discovery
  try {
    const udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    udp.on('message', (msg, rinfo) => {
      try {
        const data = JSON.parse(msg.toString('utf8'));
        if (data?.service !== 'clsend-lan-agent' || data.agentId === AGENT_ID) return;
        discoveredPeers.set(data.agentId, {
          agentId: data.agentId,
          deviceName: String(data.deviceName || rinfo.address),
          ip: rinfo.address,
          port: Number(data.port || AGENT_PORT),
          lastSeenMs: Date.now(),
        });
      } catch {}
    });

    udp.bind(DISCOVERY_PORT, () => {
      try {
        udp.setBroadcast(true);
      } catch {}
      const announce = () => {
        const payload = Buffer.from(
          JSON.stringify({
            service: 'clsend-lan-agent',
            agentId: AGENT_ID,
            deviceName: os.hostname(),
            port: AGENT_PORT,
          })
        );
        try {
          udp.send(payload, 0, payload.length, DISCOVERY_PORT, '255.255.255.255');
        } catch {}
      };
      announce();
      setInterval(announce, 4000).unref();
    });
  } catch {}
}
`;
}
