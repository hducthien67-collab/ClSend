import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Readable } from 'stream';
import { promisify } from 'util';
import { execFile } from 'child_process';
import sharp from 'sharp';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
  PutBucketCorsCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getSqliteStorageEngine } from './sqliteRegistry.ts';

const execFileAsync = promisify(execFile);

export interface BlobRecord {
  sha256: string;
  size: number;
  mimeType: string;
  storageType: 'b2_s3' | 'local_disk';
  objectKey: string;
  refCount: number;
  owners: string[];
  createdAt: string;
}

export interface StorageObjectRecord {
  objectId: string;
  sha256: string;
  ownerId: string;
  originalName: string;
  mimeType: string;
  size: number;
  storageType: 'b2_s3' | 'local_disk';
  objectKey: string;
  createdAt: string;
  expiresAt?: string | null;
  isTemporary?: boolean;
}

export interface UserQuotaRecord {
  userId: string;
  usedBytes: number;
  maxQuotaBytes: number;
  dailyBandwidthDate: string;
  dailyUploadBytes: number;
  dailyDownloadBytes: number;
  dailyBandwidthLimitBytes: number;
  fileCount: number;
  dedupSavedBytes: number;
  updatedAt: string;
}

interface UploadSessionRecord {
  sessionId: string;
  userId: string;
  sha256: string;
  fileName: string;
  mimeType: string;
  size: number;
  storageType: 'b2_s3' | 'local_disk';
  objectKey: string;
  s3UploadId?: string;
  partSize?: number;
  totalParts?: number;
  isTemporary?: boolean;
  expiresAt?: string | null;
  createdAtMs: number;
}

interface DedupChallengeRecord {
  challengeId: string;
  userId: string;
  sha256: string;
  fileName: string;
  mimeType: string;
  size: number;
  offset: number;
  length: number;
  isTemporary?: boolean;
  expiresAt?: string | null;
  createdAtMs: number;
}

interface TelegramBlobRecord {
  sha256: string;
  size: number;
  mimeType: string;
  fileId: string;
  botToken: string;
  url: string;
  viewUrl: string;
  isSharded?: boolean;
  owners: string[];
  createdAt: string;
}

interface StorageRegistryFile {
  version: number;
  blobs: Record<string, BlobRecord>;
  objects: Record<string, StorageObjectRecord>;
  quotas: Record<string, UserQuotaRecord>;
  telegramBlobs: Record<string, TelegramBlobRecord>;
}

export interface StorageEngineOptions {
  uploadsDir: string;
  sanitizeFilename: (name: string) => string;
  checkDangerousExtension: (name: string) => { blocked: boolean; reason?: string };
}

function getTodayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function sanitizeSafeId(raw: unknown, maxLen = 128): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  return s.replace(/[^a-zA-Z0-9_.\-@]/g, '').slice(0, maxLen);
}

function isValidSha256(raw: unknown): raw is string {
  return typeof raw === 'string' && /^[a-f0-9]{64}$/i.test(raw.trim());
}

function encodeContentDisposition(disposition: 'inline' | 'attachment', filename: string): string {
  const clean = filename.replace(/[\r\n"]/g, '_');
  const ascii = clean.replace(/[^\x20-\x7E]/g, '_') || 'file';
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(clean)}`;
}

export function registerStorageEngineRoutes(app: express.Express, opts: StorageEngineOptions) {
  const { uploadsDir, sanitizeFilename, checkDangerousExtension } = opts;

  const DEFAULT_QUOTA_BYTES = Math.max(
    100 * 1024 * 1024,
    Number(process.env.CLSEND_DEFAULT_QUOTA_BYTES) || 1024 * 1024 * 1024 // 1 GB default
  );
  const DEFAULT_DAILY_BANDWIDTH_BYTES = Math.max(
    256 * 1024 * 1024,
    Number(process.env.CLSEND_DAILY_BANDWIDTH_LIMIT_BYTES) || 10 * 1024 * 1024 * 1024 // 10 GB/day default
  );

  const B2_ENDPOINT = (process.env.B2_ENDPOINT || 'https://s3.us-east-005.backblazeb2.com').trim();
  const B2_REGION = (process.env.B2_REGION || 'us-east-005').trim();
  const B2_BUCKET = (process.env.B2_BUCKET || 'clsend-datastore').trim();
  const B2_KEY_ID = (process.env.B2_KEY_ID || '').trim();
  const B2_APP_KEY = (process.env.B2_APP_KEY || '').trim();

  const isB2Configured = (): boolean => Boolean(B2_KEY_ID && B2_APP_KEY && B2_BUCKET && B2_ENDPOINT);

  let s3Client: S3Client | null = null;
  let b2CorsAttempted = false;

  const getS3Client = (): S3Client | null => {
    if (!isB2Configured()) return null;
    if (!s3Client) {
      s3Client = new S3Client({
        endpoint: B2_ENDPOINT,
        region: B2_REGION,
        credentials: {
          accessKeyId: B2_KEY_ID,
          secretAccessKey: B2_APP_KEY,
        },
        forcePathStyle: true,
      });
    }
    return s3Client;
  };

  const ensureB2CorsOnce = async () => {
    if (b2CorsAttempted) return;
    b2CorsAttempted = true;
    const client = getS3Client();
    if (!client) return;
    try {
      await client.send(
        new PutBucketCorsCommand({
          Bucket: B2_BUCKET,
          CORSConfiguration: {
            CORSRules: [
              {
                AllowedHeaders: ['*'],
                AllowedMethods: ['GET', 'HEAD', 'PUT', 'POST'],
                AllowedOrigins: ['*'],
                ExposeHeaders: ['ETag', 'Content-Range', 'Content-Length', 'Accept-Ranges', 'Content-Type'],
                MaxAgeSeconds: 3600,
              },
            ],
          },
        })
      );
      console.log(`[StorageEngine] Verified S3 CORS policy on Backblaze B2 bucket "${B2_BUCKET}".`);
    } catch (err: any) {
      console.warn('[StorageEngine] B2 PutBucketCors notice (configure manually in Backblaze UI if key lacks writeBucketCors):', err?.message || err);
    }
  };

  if (isB2Configured()) {
    void ensureB2CorsOnce();
  }

  const REGISTRY_PATH = path.join(uploadsDir, '_storage_registry.json');
  const sqliteEngine = getSqliteStorageEngine(uploadsDir);
  let registry: StorageRegistryFile = {
    version: 1,
    blobs: {},
    objects: {},
    quotas: {},
    telegramBlobs: {},
  };

  const loadedFromSqlite = sqliteEngine.loadRegistryIntoMemory(registry);

  try {
    if (fs.existsSync(REGISTRY_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        registry = {
          version: 1,
          blobs: { ...(parsed.blobs || {}), ...registry.blobs },
          objects: { ...(parsed.objects || {}), ...registry.objects },
          quotas: { ...(parsed.quotas || {}), ...registry.quotas },
          telegramBlobs: { ...(parsed.telegramBlobs || {}), ...registry.telegramBlobs },
        };
        if (!loadedFromSqlite) {
          sqliteEngine.syncSnapshot(registry);
        }
      }
    }
  } catch (err) {
    console.warn('[StorageEngine] Could not load storage registry, initializing fresh:', err);
  }

  let savePending = false;
  const persistRegistry = () => {
    sqliteEngine.syncSnapshot(registry);
    if (savePending) return;
    savePending = true;
    setTimeout(() => {
      savePending = false;
      try {
        const tmpPath = `${REGISTRY_PATH}.tmp`;
        fs.writeFileSync(tmpPath, JSON.stringify(registry, null, 2), 'utf-8');
        fs.renameSync(tmpPath, REGISTRY_PATH);
      } catch (err) {
        console.warn('[StorageEngine] Persist registry warning:', err);
      }
    }, 150);
  };

  const activeSessions = new Map<string, UploadSessionRecord>();
  const dedupChallenges = new Map<string, DedupChallengeRecord>();

  const getOrInitQuota = (userId: string): UserQuotaRecord => {
    const today = getTodayUtcDate();
    let q = registry.quotas[userId];
    if (!q) {
      q = {
        userId,
        usedBytes: 0,
        maxQuotaBytes: DEFAULT_QUOTA_BYTES,
        dailyBandwidthDate: today,
        dailyUploadBytes: 0,
        dailyDownloadBytes: 0,
        dailyBandwidthLimitBytes: DEFAULT_DAILY_BANDWIDTH_BYTES,
        fileCount: 0,
        dedupSavedBytes: 0,
        updatedAt: new Date().toISOString(),
      };
      registry.quotas[userId] = q;
    } else {
      if ((q.dailyBandwidthLimitBytes || 0) < DEFAULT_DAILY_BANDWIDTH_BYTES) {
        q.dailyBandwidthLimitBytes = DEFAULT_DAILY_BANDWIDTH_BYTES;
      }
      if (q.dailyBandwidthDate !== today) {
        q.dailyBandwidthDate = today;
        q.dailyUploadBytes = 0;
        q.dailyDownloadBytes = 0;
      }
    }
    return q;
  };

  const getPendingReservedBytes = (userId: string): number => {
    const now = Date.now();
    let total = 0;
    for (const [sid, sess] of activeSessions.entries()) {
      if (now - sess.createdAtMs > 2 * 60 * 60 * 1000) {
        activeSessions.delete(sid);
        continue;
      }
      if (sess.userId === userId && !sess.isTemporary) {
        total += sess.size;
      }
    }
    return total;
  };

  const verifyBlobPhysicallyExists = async (blob: BlobRecord): Promise<boolean> => {
    if (blob.storageType === 'b2_s3') {
      const client = getS3Client();
      if (!client) return false;
      try {
        const head = await client.send(new HeadObjectCommand({ Bucket: B2_BUCKET, Key: blob.objectKey }));
        return Number(head.ContentLength || 0) === blob.size;
      } catch {
        return false;
      }
    }
    const resolved = path.resolve(uploadsDir, path.basename(blob.objectKey));
    if (!resolved.startsWith(path.resolve(uploadsDir) + path.sep)) return false;
    try {
      return fs.existsSync(resolved) && fs.statSync(resolved).size === blob.size;
    } catch {
      return false;
    }
  };

  const readBlobSliceSha256 = async (blob: BlobRecord, offset: number, length: number): Promise<string | null> => {
    const endByte = offset + length - 1;
    if (blob.storageType === 'b2_s3') {
      const client = getS3Client();
      if (!client) return null;
      try {
        const out = await client.send(
          new GetObjectCommand({
            Bucket: B2_BUCKET,
            Key: blob.objectKey,
            Range: `bytes=${offset}-${endByte}`,
          })
        );
        if (!out.Body) return null;
        const hash = crypto.createHash('sha256');
        for await (const chunk of out.Body as AsyncIterable<Uint8Array>) {
          hash.update(chunk);
        }
        return hash.digest('hex');
      } catch {
        return null;
      }
    }

    const resolved = path.resolve(uploadsDir, path.basename(blob.objectKey));
    if (!resolved.startsWith(path.resolve(uploadsDir) + path.sep) || !fs.existsSync(resolved)) {
      return null;
    }
    try {
      const fd = fs.openSync(resolved, 'r');
      try {
        const buf = Buffer.alloc(length);
        const bytesRead = fs.readSync(fd, buf, 0, length, offset);
        return crypto.createHash('sha256').update(buf.subarray(0, bytesRead)).digest('hex');
      } finally {
        fs.closeSync(fd);
      }
    } catch {
      return null;
    }
  };

  const cleanupPhysicalBlobIfUnreferenced = async (sha256: string) => {
    const blob = registry.blobs[sha256];
    if (!blob || blob.refCount > 0) return;
    if (blob.storageType === 'b2_s3') {
      const client = getS3Client();
      if (client) {
        await client.send(new DeleteObjectCommand({ Bucket: B2_BUCKET, Key: blob.objectKey })).catch(() => {});
      }
    } else {
      const resolved = path.resolve(uploadsDir, path.basename(blob.objectKey));
      if (resolved.startsWith(path.resolve(uploadsDir) + path.sep) && fs.existsSync(resolved)) {
        try {
          fs.unlinkSync(resolved);
        } catch {}
      }
    }
    delete registry.blobs[sha256];
    persistRegistry();
  };

  // Periodic garbage collection for expired temporary TTL relays & stale sessions
  setInterval(() => {
    const now = Date.now();
    for (const [sid, sess] of activeSessions.entries()) {
      if (now - sess.createdAtMs > 2 * 60 * 60 * 1000) {
        if (sess.storageType === 'b2_s3' && sess.s3UploadId) {
          const client = getS3Client();
          if (client) {
            void client.send(
              new AbortMultipartUploadCommand({
                Bucket: B2_BUCKET,
                Key: sess.objectKey,
                UploadId: sess.s3UploadId,
              })
            ).catch(() => {});
          }
        }
        activeSessions.delete(sid);
      }
    }
    for (const [cid, ch] of dedupChallenges.entries()) {
      if (now - ch.createdAtMs > 10 * 60 * 1000) {
        dedupChallenges.delete(cid);
      }
    }
    for (const [objId, obj] of Object.entries(registry.objects)) {
      if (obj.expiresAt && new Date(obj.expiresAt).getTime() <= now) {
        const blob = registry.blobs[obj.sha256];
        if (blob) {
          blob.refCount = Math.max(0, blob.refCount - 1);
          if (blob.refCount <= 0) {
            void cleanupPhysicalBlobIfUnreferenced(obj.sha256);
          }
        }
        delete registry.objects[objId];
        persistRegistry();
      }
    }
    sqliteEngine.pruneExpiredCaches();
  }, 15 * 60 * 1000);

  // 1. Storage status endpoint (never reveals secret keys)
  app.get('/api/storage/status', (_req, res) => {
    res.json({
      success: true,
      primaryStorage: 'telegram',
      secondaryStorage: isB2Configured() ? 'b2_s3' : 'local_disk',
      b2Configured: isB2Configured(),
      b2Bucket: isB2Configured() ? B2_BUCKET : null,
      b2Region: isB2Configured() ? B2_REGION : null,
      sqliteAccelerated: true,
      defaultQuotaBytes: DEFAULT_QUOTA_BYTES,
      dailyBandwidthLimitBytes: DEFAULT_DAILY_BANDWIDTH_BYTES,
    });
  });

  // 1a. Fast SQLite Index & Batch URL Resolver for BOTH Backblaze B2 & Telegram Storage
  app.get('/api/storage/sqlite-index', (req, res) => {
    try {
      const userId = sanitizeSafeId(req.query.userId || '');
      if (!userId) {
        return res.json({ success: true, objects: [], telegramBlobs: [] });
      }
      const fastIndex = sqliteEngine.queryUserFastIndex(userId);
      return res.json({
        success: true,
        engine: 'sqlite-wal',
        ...fastIndex,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'SQLite index query failed' });
    }
  });

  app.post('/api/storage/sqlite-resolve-batch', async (req, res) => {
    try {
      const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 60) : [];
      const client = getS3Client();
      const now = Date.now();
      const resolved: Record<string, {
        storageType: 'b2_s3' | 'telegram' | 'local_disk';
        viewUrl?: string;
        downloadUrl?: string;
        directUrl?: string;
        manifest?: any;
        expiresAt?: number;
      }> = {};

      await Promise.all(
        items.map(async (item: any) => {
          const itemId = String(item?.id || '').trim();
          const objectId = sanitizeSafeId(item?.objectId || '');
          const tgFileId = String(item?.fileId || '').trim();
          const tgBotToken = String(item?.botToken || '').trim();
          if (!itemId) return;

          if (objectId && registry.objects[objectId]) {
            const obj = registry.objects[objectId];
            if (obj.expiresAt && new Date(obj.expiresAt).getTime() <= now) return;
            const displayName = sanitizeFilename(String(item?.fileName || obj.originalName || 'file'));
            if (obj.storageType === 'b2_s3' && client) {
              const viewKey = `${obj.objectKey}:inline:${displayName}`;
              const dlKey = `${obj.objectKey}:attachment:${displayName}`;
              let viewCached = sqliteEngine.getCachedB2SignedUrl(viewKey);
              let dlCached = sqliteEngine.getCachedB2SignedUrl(dlKey);

              if (!viewCached) {
                const signedView = await getSignedUrl(
                  client,
                  new GetObjectCommand({
                    Bucket: B2_BUCKET,
                    Key: obj.objectKey,
                    ResponseContentDisposition: encodeContentDisposition('inline', displayName),
                    ResponseContentType: obj.mimeType || 'application/octet-stream',
                  }),
                  { expiresIn: 1800 }
                );
                viewCached = { signedUrl: signedView, expiresAt: now + 1500 * 1000 };
                sqliteEngine.setCachedB2SignedUrl(viewKey, obj.objectKey, 'inline', signedView, viewCached.expiresAt);
              }

              if (!dlCached) {
                const signedDl = await getSignedUrl(
                  client,
                  new GetObjectCommand({
                    Bucket: B2_BUCKET,
                    Key: obj.objectKey,
                    ResponseContentDisposition: encodeContentDisposition('attachment', displayName),
                    ResponseContentType: obj.mimeType || 'application/octet-stream',
                  }),
                  { expiresIn: 1800 }
                );
                dlCached = { signedUrl: signedDl, expiresAt: now + 1500 * 1000 };
                sqliteEngine.setCachedB2SignedUrl(dlKey, obj.objectKey, 'attachment', signedDl, dlCached.expiresAt);
              }

              resolved[itemId] = {
                storageType: 'b2_s3',
                viewUrl: viewCached.signedUrl,
                downloadUrl: dlCached.signedUrl,
                expiresAt: Math.min(viewCached.expiresAt, dlCached.expiresAt),
              };
              return;
            }
          }

          if (tgFileId && tgBotToken) {
            const tgCacheKey = `${tgBotToken}:${tgFileId}`;
            const tgCached = sqliteEngine.getTelegramResolvedUrl(tgCacheKey);
            const manifest = sqliteEngine.getTelegramManifest(tgFileId);
            if (tgCached || manifest) {
              resolved[itemId] = {
                storageType: 'telegram',
                directUrl: tgCached?.fileUrl,
                manifest: manifest || undefined,
                expiresAt: tgCached?.expiresAt,
              };
            }
          }
        })
      );

      return res.json({ success: true, resolved });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Batch resolve failed' });
    }
  });

  // 1b. Check per-user SHA-256 deduplication for Telegram primary uploads (0-second instant save)
  app.post('/api/storage/check-telegram-dedup', (req, res) => {
    try {
      const userId = sanitizeSafeId(req.body?.userId || '');
      const sha256 = isValidSha256(req.body?.sha256) ? req.body.sha256.toLowerCase().trim() : '';
      const size = Number(req.body?.size || 0);
      const fileName = sanitizeFilename(typeof req.body?.fileName === 'string' ? req.body.fileName : 'file.bin');
      const mimeType = typeof req.body?.mimeType === 'string' && req.body.mimeType.trim()
        ? req.body.mimeType.trim().slice(0, 128)
        : 'application/octet-stream';

      if (!userId || !sha256 || !Number.isFinite(size) || size <= 0) {
        return res.json({ success: true, matched: false });
      }

      const existing = registry.telegramBlobs[sha256];
      if (existing && existing.size === size && existing.owners.includes(userId) && existing.fileId && existing.botToken) {
        const baseProxy = `/api/telegram/download?fileId=${encodeURIComponent(existing.fileId)}&botToken=${encodeURIComponent(existing.botToken)}&name=${encodeURIComponent(fileName)}`;
        const q = getOrInitQuota(userId);
        q.dedupSavedBytes += size;
        q.updatedAt = new Date().toISOString();
        persistRegistry();
        return res.json({
          success: true,
          matched: true,
          file: {
            id: existing.fileId,
            name: fileName,
            originalName: fileName,
            size,
            type: mimeType,
            url: baseProxy,
            viewUrl: `${baseProxy}&inline=true`,
            storageType: 'telegram',
            telegramFileId: existing.fileId,
            telegramBotToken: existing.botToken,
            sha256,
            dedupSaved: true,
          },
        });
      }

      return res.json({ success: true, matched: false });
    } catch {
      return res.json({ success: true, matched: false });
    }
  });

  // 1c. Register completed Telegram primary upload in deduplication index (doesn't count toward B2 1GB quota)
  app.post('/api/storage/register-telegram', (req, res) => {
    try {
      const userId = sanitizeSafeId(req.body?.userId || 'anonymous') || 'anonymous';
      const sha256 = isValidSha256(req.body?.sha256) ? req.body.sha256.toLowerCase().trim() : '';
      const size = Number(req.body?.size || 0);
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().slice(0, 128) : 'application/octet-stream';
      const fileId = typeof req.body?.fileId === 'string' ? req.body.fileId.trim() : '';
      const botToken = typeof req.body?.botToken === 'string' ? req.body.botToken.trim() : '';
      const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      const viewUrl = typeof req.body?.viewUrl === 'string' ? req.body.viewUrl.trim() : url;
      const isSharded = Boolean(req.body?.isSharded);

      if (!sha256 || !Number.isFinite(size) || size <= 0 || !fileId || !botToken || !url) {
        return res.status(400).json({ success: false, error: 'Missing required Telegram metadata.' });
      }

      const existing = registry.telegramBlobs[sha256];
      if (existing) {
        if (!existing.owners.includes(userId)) {
          existing.owners.push(userId);
        }
        existing.fileId = fileId;
        existing.botToken = botToken;
        existing.url = url;
        existing.viewUrl = viewUrl;
      } else {
        registry.telegramBlobs[sha256] = {
          sha256,
          size,
          mimeType,
          fileId,
          botToken,
          url,
          viewUrl,
          isSharded,
          owners: [userId],
          createdAt: new Date().toISOString(),
        };
      }
      persistRegistry();
      return res.json({ success: true });
    } catch {
      return res.status(500).json({ success: false });
    }
  });

  // 2. Get authoritative user quota & bandwidth stats (Backblaze B2 / Local backup quota)
  app.get('/api/storage/quota', (req, res) => {
    const userId = sanitizeSafeId(req.query.userId || 'guest');
    if (!userId) {
      return res.status(400).json({ success: false, error: 'Missing userId' });
    }
    const q = getOrInitQuota(userId);
    const pendingBytes = getPendingReservedBytes(userId);
    const remainingBytes = Math.max(0, q.maxQuotaBytes - q.usedBytes - pendingBytes);
    persistRegistry();
    return res.json({
      success: true,
      quota: {
        ...q,
        pendingBytes,
        remainingBytes,
        primaryStorage: 'telegram',
        secondaryStorage: isB2Configured() ? 'b2_s3' : 'local_disk',
        b2Configured: isB2Configured(),
      },
    });
  });

  // 3. Preflight: Enforce Quota + Daily Bandwidth + Check SHA-256 Deduplication + Issue Presigned S3 URLs
  app.post('/api/storage/preflight', async (req, res) => {
    try {
      const userId = sanitizeSafeId(req.body?.userId || 'anonymous') || 'anonymous';
      const rawName = typeof req.body?.fileName === 'string' ? req.body.fileName : 'file.bin';
      const fileName = sanitizeFilename(rawName);
      const size = Number(req.body?.size || 0);
      const mimeType = typeof req.body?.mimeType === 'string' && req.body.mimeType.trim()
        ? req.body.mimeType.trim().slice(0, 128)
        : 'application/octet-stream';
      const sha256 = isValidSha256(req.body?.sha256) ? req.body.sha256.toLowerCase().trim() : '';
      const isTemporary = Boolean(req.body?.isTemporary);

      if (!Number.isFinite(size) || size <= 0) {
        return res.status(400).json({ success: false, error: 'Kích thước tệp không hợp lệ.' });
      }
      if (!sha256) {
        return res.status(400).json({ success: false, error: 'Thiếu mã băm SHA-256 hợp lệ.' });
      }

      const secCheck = checkDangerousExtension(fileName);
      if (secCheck.blocked) {
        return res.status(403).json({ success: false, error: secCheck.reason || 'Tệp không đáp ứng tiêu chuẩn an toàn.' });
      }

      const quota = getOrInitQuota(userId);
      const pendingBytes = getPendingReservedBytes(userId);

      // Permanent Cloud Drive uploads count strictly against user quota (default 1 GB); temporary P2P fallback relays allow short-lived TTL if under daily bandwidth
      if (!isTemporary && quota.usedBytes + pendingBytes + size > quota.maxQuotaBytes) {
        const remaining = Math.max(0, quota.maxQuotaBytes - quota.usedBytes - pendingBytes);
        return res.status(413).json({
          success: false,
          code: 'QUOTA_EXCEEDED',
          error: `Vượt quá giới hạn dung lượng lưu trữ (${Math.round(quota.maxQuotaBytes / (1024 * 1024))} MB). Dung lượng trống còn lại: ${(remaining / (1024 * 1024)).toFixed(1)} MB.`,
          usedBytes: quota.usedBytes,
          maxQuotaBytes: quota.maxQuotaBytes,
          remainingBytes: remaining,
        });
      }

      if (quota.dailyUploadBytes + size > quota.dailyBandwidthLimitBytes) {
        return res.status(429).json({
          success: false,
          code: 'DAILY_BANDWIDTH_EXCEEDED',
          error: 'Đã chạm giới hạn băng thông tải lên trong ngày. Vui lòng thử lại vào ngày mai hoặc dùng gửi trực tiếp P2P.',
          dailyUploadBytes: quota.dailyUploadBytes,
          dailyBandwidthLimitBytes: quota.dailyBandwidthLimitBytes,
        });
      }

      // Deduplication check
      const existingBlob = registry.blobs[sha256];
      if (existingBlob && existingBlob.size === size) {
        const existsPhysically = await verifyBlobPhysicallyExists(existingBlob);
        if (existsPhysically) {
          const length = Math.min(65536, size);
          const maxOffset = Math.max(0, size - length);
          const offset = maxOffset > 0 ? crypto.randomInt(0, maxOffset + 1) : 0;
          const challengeId = `ch_${crypto.randomBytes(12).toString('hex')}`;
          const expiresAt = isTemporary ? new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString() : null;

          dedupChallenges.set(challengeId, {
            challengeId,
            userId,
            sha256,
            fileName,
            mimeType,
            size,
            offset,
            length,
            isTemporary,
            expiresAt,
            createdAtMs: Date.now(),
          });

          return res.json({
            success: true,
            status: 'challenge_required',
            challengeId,
            offset,
            length,
          });
        } else {
          // Stale entry pointing to missing blob -> purge cleanly
          delete registry.blobs[sha256];
          persistRegistry();
        }
      }

      const sessionId = `up_${crypto.randomBytes(12).toString('hex')}`;
      const expiresAt = isTemporary ? new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString() : null;

      if (isB2Configured()) {
        const client = getS3Client()!;
        void ensureB2CorsOnce();
        const objectKey = `blobs/${sha256.slice(0, 2)}/${sha256}`;

        if (size <= 20 * 1024 * 1024) {
          const putUrl = await getSignedUrl(
            client,
            new PutObjectCommand({
              Bucket: B2_BUCKET,
              Key: objectKey,
              ContentType: mimeType,
            }),
            { expiresIn: 900 }
          );

          activeSessions.set(sessionId, {
            sessionId,
            userId,
            sha256,
            fileName,
            mimeType,
            size,
            storageType: 'b2_s3',
            objectKey,
            isTemporary,
            expiresAt,
            createdAtMs: Date.now(),
          });

          return res.json({
            success: true,
            status: 'presigned_single',
            sessionId,
            putUrl,
            headers: {
              'Content-Type': mimeType,
            },
          });
        }

        // Multipart Upload directly to Backblaze B2 (>= 5MB parts required by S3 spec except last part)
        const minPartSize = 8 * 1024 * 1024;
        const partSize = Math.max(minPartSize, Math.ceil(size / 250 / (1024 * 1024)) * 1024 * 1024);
        const totalParts = Math.ceil(size / partSize);

        const mp = await client.send(
          new CreateMultipartUploadCommand({
            Bucket: B2_BUCKET,
            Key: objectKey,
            ContentType: mimeType,
          })
        );

        if (!mp.UploadId) {
          throw new Error('Không thể khởi tạo phiên Multipart Upload trên Backblaze B2.');
        }

        activeSessions.set(sessionId, {
          sessionId,
          userId,
          sha256,
          fileName,
          mimeType,
          size,
          storageType: 'b2_s3',
          objectKey,
          s3UploadId: mp.UploadId,
          partSize,
          totalParts,
          isTemporary,
          expiresAt,
          createdAtMs: Date.now(),
        });

        const initialBatchCount = Math.min(totalParts, 40);
        const initialPartUrls: Array<{ partNumber: number; url: string }> = [];
        for (let p = 1; p <= initialBatchCount; p++) {
          const url = await getSignedUrl(
            client,
            new UploadPartCommand({
              Bucket: B2_BUCKET,
              Key: objectKey,
              UploadId: mp.UploadId,
              PartNumber: p,
            }),
            { expiresIn: 3600 }
          );
          initialPartUrls.push({ partNumber: p, url });
        }

        return res.json({
          success: true,
          status: 'presigned_multipart',
          sessionId,
          partSize,
          totalParts,
          partUrls: initialPartUrls,
        });
      }

      // Fallback when B2 credentials are not configured yet: issue local session so quota & dedup still work via Express
      const localKey = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${path.extname(fileName)}`;
      activeSessions.set(sessionId, {
        sessionId,
        userId,
        sha256,
        fileName,
        mimeType,
        size,
        storageType: 'local_disk',
        objectKey: localKey,
        isTemporary,
        expiresAt,
        createdAtMs: Date.now(),
      });

      return res.json({
        success: true,
        status: 'upload_local_fallback',
        sessionId,
      });
    } catch (err: any) {
      console.error('[StorageEngine] Preflight error:', err);
      return res.status(500).json({ success: false, error: err?.message || 'Lỗi khởi tạo phiên lưu trữ.' });
    }
  });

  // 4. Sign additional multipart upload part URLs on demand for huge files
  app.post('/api/storage/multipart-urls', async (req, res) => {
    try {
      const sessionId = sanitizeSafeId(req.body?.sessionId);
      const startPart = Math.max(1, Number(req.body?.startPart || 1));
      const count = Math.min(50, Math.max(1, Number(req.body?.count || 40)));

      const sess = activeSessions.get(sessionId);
      if (!sess || sess.storageType !== 'b2_s3' || !sess.s3UploadId || !sess.totalParts) {
        return res.status(404).json({ success: false, error: 'Phiên multipart upload không tồn tại hoặc đã hết hạn.' });
      }
      const client = getS3Client();
      if (!client) {
        return res.status(503).json({ success: false, error: 'Backblaze B2 chưa được cấu hình.' });
      }

      const endPart = Math.min(sess.totalParts, startPart + count - 1);
      const partUrls: Array<{ partNumber: number; url: string }> = [];
      for (let p = startPart; p <= endPart; p++) {
        const url = await getSignedUrl(
          client,
          new UploadPartCommand({
            Bucket: B2_BUCKET,
            Key: sess.objectKey,
            UploadId: sess.s3UploadId,
            PartNumber: p,
          }),
          { expiresIn: 3600 }
        );
        partUrls.push({ partNumber: p, url });
      }

      return res.json({ success: true, partUrls });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Lỗi cấp link tải mảnh.' });
    }
  });

  // 5. Proof-of-Ownership Deduplication Verification (Zero-Trust)
  app.post('/api/storage/verify-dedup', async (req, res) => {
    try {
      const challengeId = sanitizeSafeId(req.body?.challengeId);
      const proofHash = isValidSha256(req.body?.proofHash) ? req.body.proofHash.toLowerCase().trim() : '';
      if (!challengeId || !proofHash) {
        return res.status(400).json({ success: false, error: 'Thiếu thông tin xác minh Proof-of-Ownership.' });
      }

      const ch = dedupChallenges.get(challengeId);
      if (!ch) {
        return res.status(404).json({ success: false, error: 'Thử thách xác minh không tồn tại hoặc đã hết hạn.' });
      }
      dedupChallenges.delete(challengeId);

      const blob = registry.blobs[ch.sha256];
      if (!blob) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy dữ liệu gốc để khấu trừ trùng lặp.' });
      }

      const expectedSliceHash = await readBlobSliceSha256(blob, ch.offset, ch.length);
      if (!expectedSliceHash) {
        return res.status(404).json({ success: false, error: 'Không thể đọc mẫu đối chiếu từ kho lưu trữ.' });
      }

      const a = Buffer.from(proofHash, 'hex');
      const b = Buffer.from(expectedSliceHash, 'hex');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(403).json({ success: false, error: 'Xác minh quyền sở hữu tệp thất bại.' });
      }

      const quota = getOrInitQuota(ch.userId);
      if (!ch.isTemporary && quota.usedBytes + ch.size > quota.maxQuotaBytes) {
        return res.status(413).json({ success: false, code: 'QUOTA_EXCEEDED', error: 'Vượt quá giới hạn dung lượng tài khoản.' });
      }

      const objectId = `obj_${crypto.randomBytes(12).toString('hex')}`;
      registry.objects[objectId] = {
        objectId,
        sha256: blob.sha256,
        ownerId: ch.userId,
        originalName: ch.fileName,
        mimeType: ch.mimeType,
        size: ch.size,
        storageType: blob.storageType,
        objectKey: blob.objectKey,
        createdAt: new Date().toISOString(),
        expiresAt: ch.expiresAt || null,
        isTemporary: ch.isTemporary,
      };

      blob.refCount += 1;
      if (!blob.owners.includes(ch.userId)) {
        blob.owners.push(ch.userId);
      }

      if (!ch.isTemporary) {
        quota.usedBytes += ch.size;
        quota.fileCount += 1;
      }
      quota.dedupSavedBytes += ch.size;
      quota.updatedAt = new Date().toISOString();
      persistRegistry();

      return res.json({
        success: true,
        deduplicated: true,
        file: {
          id: objectId,
          objectId,
          name: ch.fileName,
          originalName: ch.fileName,
          size: ch.size,
          type: ch.mimeType,
          url: `/api/storage/download/${objectId}?name=${encodeURIComponent(ch.fileName)}`,
          viewUrl: `/api/storage/view/${objectId}?name=${encodeURIComponent(ch.fileName)}`,
          storageType: blob.storageType,
          sha256: blob.sha256,
          dedupSaved: true,
        },
      });
    } catch (err: any) {
      console.error('[StorageEngine] Verify dedup error:', err);
      return res.status(500).json({ success: false, error: err?.message || 'Lỗi xác minh trùng lặp.' });
    }
  });

  // 6. Complete S3 Upload (verifies true object size on B2 before committing quota)
  app.post('/api/storage/complete', async (req, res) => {
    try {
      const sessionId = sanitizeSafeId(req.body?.sessionId);
      const sess = activeSessions.get(sessionId);
      if (!sess) {
        return res.status(404).json({ success: false, error: 'Phiên tải lên không tồn tại hoặc đã hết hạn.' });
      }
      activeSessions.delete(sessionId);

      const client = getS3Client();
      if (sess.storageType !== 'b2_s3' || !client) {
        return res.status(400).json({ success: false, error: 'Phiên không sử dụng Backblaze B2 S3.' });
      }

      if (sess.s3UploadId) {
        const rawParts = Array.isArray(req.body?.parts) ? req.body.parts : [];
        const parts = rawParts
          .map((p: any) => ({
            PartNumber: Number(p.PartNumber || p.partNumber),
            ETag: String(p.ETag || p.etag || '').trim(),
          }))
          .filter((p: any) => Number.isFinite(p.PartNumber) && p.PartNumber >= 1 && p.ETag)
          .sort((a: any, b: any) => a.PartNumber - b.PartNumber);

        if (parts.length === 0) {
          return res.status(400).json({ success: false, error: 'Thiếu danh sách ETag để hoàn tất Multipart Upload.' });
        }

        await client.send(
          new CompleteMultipartUploadCommand({
            Bucket: B2_BUCKET,
            Key: sess.objectKey,
            UploadId: sess.s3UploadId,
            MultipartUpload: { Parts: parts },
          })
        );
      }

      const head = await client.send(
        new HeadObjectCommand({
          Bucket: B2_BUCKET,
          Key: sess.objectKey,
        })
      );
      const actualSize = Number(head.ContentLength || 0);
      if (actualSize <= 0) {
        return res.status(400).json({ success: false, error: 'Đối tượng trên Backblaze B2 rỗng hoặc chưa hoàn tất.' });
      }

      const quota = getOrInitQuota(sess.userId);
      if (!sess.isTemporary && quota.usedBytes + actualSize > quota.maxQuotaBytes) {
        await client.send(new DeleteObjectCommand({ Bucket: B2_BUCKET, Key: sess.objectKey })).catch(() => {});
        return res.status(413).json({ success: false, code: 'QUOTA_EXCEEDED', error: 'Vượt quá giới hạn dung lượng tài khoản.' });
      }

      const existingBlob = registry.blobs[sess.sha256];
      if (existingBlob) {
        existingBlob.refCount += 1;
        if (!existingBlob.owners.includes(sess.userId)) existingBlob.owners.push(sess.userId);
      } else {
        registry.blobs[sess.sha256] = {
          sha256: sess.sha256,
          size: actualSize,
          mimeType: sess.mimeType,
          storageType: 'b2_s3',
          objectKey: sess.objectKey,
          refCount: 1,
          owners: [sess.userId],
          createdAt: new Date().toISOString(),
        };
      }

      const objectId = `obj_${crypto.randomBytes(12).toString('hex')}`;
      registry.objects[objectId] = {
        objectId,
        sha256: sess.sha256,
        ownerId: sess.userId,
        originalName: sess.fileName,
        mimeType: sess.mimeType,
        size: actualSize,
        storageType: 'b2_s3',
        objectKey: sess.objectKey,
        createdAt: new Date().toISOString(),
        expiresAt: sess.expiresAt || null,
        isTemporary: sess.isTemporary,
      };

      if (!sess.isTemporary) {
        quota.usedBytes += actualSize;
        quota.fileCount += 1;
      }
      quota.dailyUploadBytes += actualSize;
      quota.updatedAt = new Date().toISOString();
      persistRegistry();

      return res.json({
        success: true,
        file: {
          id: objectId,
          objectId,
          name: sess.fileName,
          originalName: sess.fileName,
          size: actualSize,
          type: sess.mimeType,
          url: `/api/storage/download/${objectId}?name=${encodeURIComponent(sess.fileName)}`,
          viewUrl: `/api/storage/view/${objectId}?name=${encodeURIComponent(sess.fileName)}`,
          storageType: 'b2_s3',
          sha256: sess.sha256,
        },
      });
    } catch (err: any) {
      console.error('[StorageEngine] Complete upload error:', err);
      return res.status(500).json({ success: false, error: err?.message || 'Lỗi xác nhận hoàn tất tải lên.' });
    }
  });

  // 7. Abort failed/cancelled upload session cleanly
  app.post('/api/storage/abort', async (req, res) => {
    const sessionId = sanitizeSafeId(req.body?.sessionId);
    const sess = activeSessions.get(sessionId);
    if (sess) {
      activeSessions.delete(sessionId);
      if (sess.storageType === 'b2_s3' && sess.s3UploadId) {
        const client = getS3Client();
        if (client) {
          await client.send(
            new AbortMultipartUploadCommand({
              Bucket: B2_BUCKET,
              Key: sess.objectKey,
              UploadId: sess.s3UploadId,
            })
          ).catch(() => {});
        }
      }
    }
    return res.json({ success: true });
  });

  // 8. Register a local Express upload (or push to B2 from local server when browser S3 CORS isn't reachable)
  app.post('/api/storage/commit-local', async (req, res) => {
    try {
      const localId = path.basename(String(req.body?.localId || ''));
      const userId = sanitizeSafeId(req.body?.userId || 'anonymous') || 'anonymous';
      const fileName = sanitizeFilename(String(req.body?.fileName || 'file.bin'));
      const mimeType = String(req.body?.mimeType || 'application/octet-stream').slice(0, 128);
      const sha256 = isValidSha256(req.body?.sha256) ? req.body.sha256.toLowerCase().trim() : '';
      const isTemporary = Boolean(req.body?.isTemporary);
      const sessionId = sanitizeSafeId(req.body?.sessionId || '');
      if (sessionId) activeSessions.delete(sessionId);

      const resolvedLocal = path.resolve(uploadsDir, localId);
      if (!localId || !resolvedLocal.startsWith(path.resolve(uploadsDir) + path.sep) || !fs.existsSync(resolvedLocal)) {
        return res.status(404).json({ success: false, error: 'Tệp cục bộ không tồn tại trên máy chủ.' });
      }

      const stat = fs.statSync(resolvedLocal);
      const actualSize = stat.size;
      const computedSha256 = sha256 || await new Promise<string>((resolve, reject) => {
        const h = crypto.createHash('sha256');
        const rs = fs.createReadStream(resolvedLocal);
        rs.on('data', (chunk) => h.update(chunk));
        rs.on('end', () => resolve(h.digest('hex')));
        rs.on('error', reject);
      });

      const quota = getOrInitQuota(userId);
      if (!isTemporary && quota.usedBytes + actualSize > quota.maxQuotaBytes) {
        try { fs.unlinkSync(resolvedLocal); } catch {}
        return res.status(413).json({ success: false, code: 'QUOTA_EXCEEDED', error: 'Vượt quá giới hạn dung lượng lưu trữ tài khoản.' });
      }

      let storageType: 'b2_s3' | 'local_disk' = 'local_disk';
      let objectKey = localId;

      const existingBlob = registry.blobs[computedSha256];
      if (existingBlob) {
        existingBlob.refCount += 1;
        if (!existingBlob.owners.includes(userId)) existingBlob.owners.push(userId);
        // Remove duplicate local file if blob already exists
        if (resolvedLocal !== path.resolve(uploadsDir, path.basename(existingBlob.objectKey))) {
          try { fs.unlinkSync(resolvedLocal); } catch {}
        }
        storageType = existingBlob.storageType;
        objectKey = existingBlob.objectKey;
      } else {
        registry.blobs[computedSha256] = {
          sha256: computedSha256,
          size: actualSize,
          mimeType,
          storageType,
          objectKey,
          refCount: 1,
          owners: [userId],
          createdAt: new Date().toISOString(),
        };
      }

      const objectId = `obj_${crypto.randomBytes(12).toString('hex')}`;
      const expiresAt = isTemporary ? new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString() : null;
      registry.objects[objectId] = {
        objectId,
        sha256: computedSha256,
        ownerId: userId,
        originalName: fileName,
        mimeType,
        size: actualSize,
        storageType,
        objectKey,
        createdAt: new Date().toISOString(),
        expiresAt,
        isTemporary,
      };

      if (!isTemporary) {
        quota.usedBytes += actualSize;
        quota.fileCount += 1;
      }
      quota.dailyUploadBytes += actualSize;
      quota.updatedAt = new Date().toISOString();
      persistRegistry();

      // Replicate to Backblaze B2 asynchronously in background without stalling sender completion
      const client = getS3Client();
      if (client && !existingBlob && actualSize <= 250 * 1024 * 1024) {
        void (async () => {
          try {
            const b2Key = `blobs/${computedSha256.slice(0, 2)}/${computedSha256}`;
            await client.send(
              new PutObjectCommand({
                Bucket: B2_BUCKET,
                Key: b2Key,
                Body: fs.createReadStream(resolvedLocal),
                ContentLength: actualSize,
                ContentType: mimeType,
              })
            );
            const blobEntry = registry.blobs[computedSha256];
            if (blobEntry) {
              blobEntry.storageType = 'b2_s3';
              blobEntry.objectKey = b2Key;
            }
            for (const o of Object.values(registry.objects)) {
              if (o.sha256 === computedSha256 && o.storageType === 'local_disk') {
                o.storageType = 'b2_s3';
                o.objectKey = b2Key;
              }
            }
            persistRegistry();
            // Wait briefly so any immediate in-flight download finishes cleanly before deleting local copy
            setTimeout(() => {
              try { fs.unlinkSync(resolvedLocal); } catch {}
            }, 15000);
          } catch (b2Err) {
            console.warn('[StorageEngine] Background server-to-B2 replication notice, keeping local disk copy:', b2Err);
          }
        })();
      }

      return res.json({
        success: true,
        file: {
          id: objectId,
          objectId,
          name: fileName,
          originalName: fileName,
          size: actualSize,
          type: mimeType,
          url: `/api/storage/download/${objectId}?name=${encodeURIComponent(fileName)}`,
          viewUrl: `/api/storage/view/${objectId}?name=${encodeURIComponent(fileName)}`,
          storageType,
          sha256: computedSha256,
        },
      });
    } catch (err: any) {
      console.error('[StorageEngine] Commit local error:', err);
      return res.status(500).json({ success: false, error: err?.message || 'Lỗi lưu metadata tệp.' });
    }
  });

  // 9. Unified Download & Inline Range-206 Streaming Handler for B2 & Local Objects
  const handleStorageServe = async (req: express.Request, res: express.Response, disposition: 'inline' | 'attachment') => {
    try {
      const objectId = sanitizeSafeId(req.params.objectId);
      const obj = registry.objects[objectId];
      if (!obj) {
        return res.status(404).json({ success: false, error: 'Tệp không tồn tại hoặc đã bị xóa.' });
      }
      if (obj.expiresAt && new Date(obj.expiresAt).getTime() <= Date.now()) {
        return res.status(410).json({ success: false, error: 'Liên kết chuyển tệp tạm thời đã hết hạn.' });
      }

      const displayName = sanitizeFilename(String(req.query.name || obj.originalName || 'file'));
      const contentDisposition = encodeContentDisposition(disposition, displayName);

      if (req.method === 'HEAD') {
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Content-Length', String(obj.size));
        res.setHeader('Content-Type', obj.mimeType || 'application/octet-stream');
        res.setHeader('Content-Disposition', contentDisposition);
        res.setHeader('X-Storage-Backend', obj.storageType);
        res.setHeader('X-ClSend-Stream', 'express');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length, Content-Range, Accept-Ranges, Content-Type, X-ClSend-Stream');
        return res.status(200).end();
      }

      const quota = getOrInitQuota(obj.ownerId);
      const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range : '';
      let parsedRange: { start: number; end: number } | null = null;
      const MAX_OPEN_RANGE_CHUNK = 8 * 1024 * 1024;
      if (rangeHeader && obj.size > 0) {
        const m = rangeHeader.match(/bytes=(\d*)-(\d*)/i);
        if (m) {
          const isSuffixRange = !m[1] && Boolean(m[2]);
          const start = isSuffixRange
            ? Math.max(0, obj.size - parseInt(m[2], 10))
            : (m[1] ? parseInt(m[1], 10) : 0);
          const openEnd = Math.min(obj.size - 1, start + MAX_OPEN_RANGE_CHUNK - 1);
          const end = isSuffixRange
            ? obj.size - 1
            : (m[2] ? Math.min(obj.size - 1, parseInt(m[2], 10)) : openEnd);
          if (!isNaN(start) && !isNaN(end) && start >= 0 && start <= end && start < obj.size) {
            parsedRange = { start, end };
          } else {
            res.setHeader('Content-Range', `bytes */${obj.size}`);
            return res.status(416).end();
          }
        }
      }

      const transferLen = parsedRange ? (parsedRange.end - parsedRange.start + 1) : obj.size;
      if (quota.dailyDownloadBytes + transferLen > quota.dailyBandwidthLimitBytes * 2) {
        return res.status(429).json({
          success: false,
          code: 'BANDWIDTH_LIMIT',
          error: 'Tệp đã chạm giới hạn băng thông tải xuống trong ngày.',
        });
      }
      quota.dailyDownloadBytes += transferLen;
      persistRegistry();

      if (obj.storageType === 'b2_s3') {
        const client = getS3Client();
        if (!client) {
          return res.status(503).json({ success: false, error: 'Backblaze B2 chưa sẵn sàng.' });
        }

        // Fast direct Presigned Redirect unless caller explicitly requests ?proxy=1
        if (req.query.proxy !== '1') {
          const b2CacheKey = `${obj.objectKey}:${disposition}:${displayName}`;
          const cached = sqliteEngine.getCachedB2SignedUrl(b2CacheKey);
          let signedUrl = cached?.signedUrl || '';
          if (!signedUrl) {
            signedUrl = await getSignedUrl(
              client,
              new GetObjectCommand({
                Bucket: B2_BUCKET,
                Key: obj.objectKey,
                ResponseContentDisposition: contentDisposition,
                ResponseContentType: obj.mimeType || 'application/octet-stream',
              }),
              { expiresIn: 1800 }
            );
            sqliteEngine.setCachedB2SignedUrl(b2CacheKey, obj.objectKey, disposition, signedUrl, Date.now() + 1500 * 1000);
          }
          res.setHeader('Cache-Control', 'private, no-store');
          res.setHeader('Access-Control-Allow-Origin', '*');
          return res.redirect(302, signedUrl);
        }

        // Proxy fallback streaming directly from B2 S3 with Range 206
        const b2Range = parsedRange ? `bytes=${parsedRange.start}-${parsedRange.end}` : undefined;
        const out = await client.send(
          new GetObjectCommand({
            Bucket: B2_BUCKET,
            Key: obj.objectKey,
            Range: b2Range,
          })
        );
        if (!out.Body) {
          return res.status(404).end();
        }
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Content-Type', obj.mimeType || 'application/octet-stream');
        res.setHeader('Content-Disposition', contentDisposition);
        res.setHeader('X-ClSend-Stream', 'express');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length, Content-Range, Accept-Ranges, Content-Type, X-ClSend-Stream');
        if (parsedRange) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${parsedRange.start}-${parsedRange.end}/${obj.size}`);
          res.setHeader('Content-Length', String(parsedRange.end - parsedRange.start + 1));
        } else {
          res.status(200);
          res.setHeader('Content-Length', String(obj.size));
        }
        res.flushHeaders();
        const nodeStream = out.Body instanceof Readable ? out.Body : Readable.fromWeb(out.Body as any);
        req.on('close', () => {
          try { nodeStream.destroy(); } catch {}
        });
        nodeStream.on('error', () => {
          try { if (!res.headersSent) res.status(502).end(); else res.end(); } catch {}
        });
        nodeStream.pipe(res);
        return;
      }

      // Local disk serving
      const resolved = path.resolve(uploadsDir, path.basename(obj.objectKey));
      if (!resolved.startsWith(path.resolve(uploadsDir) + path.sep) || !fs.existsSync(resolved)) {
        return res.status(404).json({ success: false, error: 'Tệp vật lý không tồn tại trên đĩa.' });
      }

      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Type', obj.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', contentDisposition);
      res.setHeader('X-ClSend-Stream', 'express');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length, Content-Range, Accept-Ranges, Content-Type, X-ClSend-Stream');

      if (parsedRange) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${parsedRange.start}-${parsedRange.end}/${obj.size}`);
        res.setHeader('Content-Length', String(parsedRange.end - parsedRange.start + 1));
        res.flushHeaders();
        const fileStream = fs.createReadStream(resolved, { start: parsedRange.start, end: parsedRange.end, highWaterMark: 256 * 1024 });
        req.on('close', () => {
          try { fileStream.destroy(); } catch {}
        });
        fileStream.on('error', () => {
          try { if (!res.headersSent) res.status(500).end(); else res.end(); } catch {}
        });
        fileStream.pipe(res);
      } else {
        res.status(200);
        res.setHeader('Content-Length', String(obj.size));
        res.flushHeaders();
        const fileStream = fs.createReadStream(resolved, { highWaterMark: 256 * 1024 });
        req.on('close', () => {
          try { fileStream.destroy(); } catch {}
        });
        fileStream.on('error', () => {
          try { if (!res.headersSent) res.status(500).end(); else res.end(); } catch {}
        });
        fileStream.pipe(res);
      }
    } catch (err: any) {
      console.error('[StorageEngine] Serve error:', err);
      if (!res.headersSent) {
        return res.status(500).json({ success: false, error: err?.message || 'Lỗi phát/tải tệp.' });
      }
    }
  };

  const postersDir = path.join(uploadsDir, '_posters');
  try {
    if (!fs.existsSync(postersDir)) fs.mkdirSync(postersDir, { recursive: true });
  } catch {}
  const storagePosterInFlight = new Map<string, Promise<Buffer | null>>();

  app.get('/api/storage/poster/:objectId', async (req, res) => {
    try {
      const objectId = sanitizeSafeId(req.params.objectId);
      const obj = registry.objects[objectId];
      if (!obj) {
        return res.status(404).send('Not found');
      }

      const cachedPath = path.join(postersDir, `st_${objectId}.jpg`);
      if (fs.existsSync(cachedPath) && fs.statSync(cachedPath).size > 64) {
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('Access-Control-Allow-Origin', '*');
        return res.sendFile(cachedPath);
      }

      let task = storagePosterInFlight.get(objectId);
      if (!task) {
        task = (async (): Promise<Buffer | null> => {
          const ext = path.extname(obj.originalName || '').toLowerCase();
          const lowerMime = (obj.mimeType || '').toLowerCase();
          const isVid =
            lowerMime.startsWith('video/') ||
            /\.(mp4|m4v|webm|mov|qt|mkv|avi|wmv|flv|f4v|3gp|3g2|ts|mts|m2ts|ogv|mpe?g|vob)$/i.test(ext);
          const isImg =
            lowerMime.startsWith('image/') ||
            /\.(jpe?g|jpe|jfif|png|apng|gif|webp|avif|svgz?|bmp|dib|ico|heic|heif|tiff?)$/i.test(ext);

          if (!isVid && !isImg) return null;

          let inputSource: string | null = null;
          let rawBuffer: Buffer | null = null;

          if (obj.storageType === 'b2_s3') {
            const client = getS3Client();
            if (!client) return null;
            if (isVid) {
              inputSource = await getSignedUrl(
                client,
                new GetObjectCommand({ Bucket: B2_BUCKET, Key: obj.objectKey }),
                { expiresIn: 300 }
              );
            } else {
              const out = await client.send(
                new GetObjectCommand({ Bucket: B2_BUCKET, Key: obj.objectKey })
              );
              if (out.Body) {
                const chunks: Buffer[] = [];
                const stream = out.Body instanceof Readable ? out.Body : Readable.fromWeb(out.Body as any);
                for await (const c of stream) {
                  chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
                }
                rawBuffer = Buffer.concat(chunks);
              }
            }
          } else {
            const resolved = path.resolve(uploadsDir, path.basename(obj.objectKey));
            if (resolved.startsWith(path.resolve(uploadsDir) + path.sep) && fs.existsSync(resolved)) {
              inputSource = resolved;
            }
          }

          if (isVid && inputSource) {
            for (const seekSec of ['0.1', '0']) {
              try {
                const { stdout } = await execFileAsync(
                  'ffmpeg',
                  [
                    '-y',
                    '-ss',
                    seekSec,
                    '-i',
                    inputSource,
                    '-frames:v',
                    '1',
                    '-vf',
                    'scale=480:-2:force_original_aspect_ratio=decrease',
                    '-q:v',
                    '4',
                    '-f',
                    'image2',
                    'pipe:1',
                  ],
                  { encoding: 'buffer', timeout: 15000, maxBuffer: 6 * 1024 * 1024 } as any
                );
                if (stdout && Buffer.isBuffer(stdout) && stdout.length > 64) {
                  await fs.promises.writeFile(cachedPath, stdout).catch(() => {});
                  return stdout;
                }
              } catch {}
            }
          }

          if (isImg) {
            try {
              const sharpInput = rawBuffer || inputSource;
              if (sharpInput) {
                const buf = await sharp(sharpInput)
                  .rotate()
                  .resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true })
                  .jpeg({ quality: 82 })
                  .toBuffer();
                if (buf && buf.length > 64) {
                  await fs.promises.writeFile(cachedPath, buf).catch(() => {});
                  return buf;
                }
              }
            } catch {
              if (inputSource) {
                try {
                  const { stdout } = await execFileAsync(
                    'ffmpeg',
                    [
                      '-y',
                      '-i',
                      inputSource,
                      '-frames:v',
                      '1',
                      '-vf',
                      'scale=480:-2:force_original_aspect_ratio=decrease',
                      '-q:v',
                      '4',
                      '-f',
                      'image2',
                      'pipe:1',
                    ],
                    { encoding: 'buffer', timeout: 12000, maxBuffer: 6 * 1024 * 1024 } as any
                  );
                  if (stdout && Buffer.isBuffer(stdout) && stdout.length > 64) {
                    await fs.promises.writeFile(cachedPath, stdout).catch(() => {});
                    return stdout;
                  }
                } catch {}
              }
            }
          }

          return null;
        })().finally(() => {
          storagePosterInFlight.delete(objectId);
        });
        storagePosterInFlight.set(objectId, task);
      }

      const buf = await task;
      if (!buf) return res.status(404).send('Poster unavailable');
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.send(buf);
    } catch {
      return res.status(404).send('Poster error');
    }
  });

  app.get('/api/storage/download/:objectId', (req, res) => handleStorageServe(req, res, 'attachment'));
  app.head('/api/storage/download/:objectId', (req, res) => handleStorageServe(req, res, 'attachment'));
  app.get('/api/storage/view/:objectId', (req, res) => handleStorageServe(req, res, 'inline'));
  app.head('/api/storage/view/:objectId', (req, res) => handleStorageServe(req, res, 'inline'));

  // 10. Delete Object & Reclaim Quota (only deletes physical blob when refCount === 0)
  app.delete('/api/storage/object/:objectId', async (req, res) => {
    try {
      const objectId = sanitizeSafeId(req.params.objectId);
      const obj = registry.objects[objectId];
      if (!obj) {
        return res.json({ success: true, message: 'Đối tượng không tồn tại hoặc đã được xóa.' });
      }

      const quota = getOrInitQuota(obj.ownerId);
      if (!obj.isTemporary) {
        quota.usedBytes = Math.max(0, quota.usedBytes - obj.size);
        quota.fileCount = Math.max(0, quota.fileCount - 1);
      }
      quota.updatedAt = new Date().toISOString();

      const blob = registry.blobs[obj.sha256];
      delete registry.objects[objectId];
      sqliteEngine.deleteObject(objectId);

      if (blob) {
        blob.refCount = Math.max(0, blob.refCount - 1);
        if (blob.refCount <= 0) {
          sqliteEngine.invalidateB2SignedUrlsByObjectKey(blob.objectKey);
          await cleanupPhysicalBlobIfUnreferenced(obj.sha256);
        }
      }
      persistRegistry();

      return res.json({ success: true, reclaimedBytes: obj.isTemporary ? 0 : obj.size });
    } catch (err: any) {
      console.error('[StorageEngine] Delete object error:', err);
      return res.status(500).json({ success: false, error: err?.message || 'Lỗi khi xóa tệp lưu trữ.' });
    }
  });
}
