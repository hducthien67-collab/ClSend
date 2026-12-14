import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';

export interface SqliteBlobRow {
  sha256: string;
  size: number;
  mimeType: string;
  storageType: 'b2_s3' | 'local_disk';
  objectKey: string;
  refCount: number;
  owners: string[];
  createdAt: string;
}

export interface SqliteStorageObjectRow {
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

export interface SqliteUserQuotaRow {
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

export interface SqliteTelegramBlobRow {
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

export interface StorageRegistrySnapshot {
  blobs: Record<string, SqliteBlobRow>;
  objects: Record<string, SqliteStorageObjectRow>;
  quotas: Record<string, SqliteUserQuotaRow>;
  telegramBlobs: Record<string, SqliteTelegramBlobRow>;
}

export interface SqliteStorageEngine {
  dbPath: string;
  loadRegistryIntoMemory: (target: StorageRegistrySnapshot) => boolean;
  syncSnapshot: (snapshot: StorageRegistrySnapshot) => void;
  upsertBlob: (blob: SqliteBlobRow) => void;
  deleteBlob: (sha256: string) => void;
  upsertObject: (obj: SqliteStorageObjectRow) => void;
  deleteObject: (objectId: string) => void;
  upsertQuota: (quota: SqliteUserQuotaRow) => void;
  upsertTelegramBlob: (tb: SqliteTelegramBlobRow) => void;
  getCachedB2SignedUrl: (cacheKey: string) => { signedUrl: string; expiresAt: number } | null;
  setCachedB2SignedUrl: (
    cacheKey: string,
    objectKey: string,
    disposition: string,
    signedUrl: string,
    expiresAt: number
  ) => void;
  invalidateB2SignedUrlsByObjectKey: (objectKey: string) => void;
  getTelegramResolvedUrl: (cacheKey: string) => { fileUrl: string; fileSize?: number; expiresAt: number } | null;
  setTelegramResolvedUrl: (
    cacheKey: string,
    fileId: string,
    fileUrl: string,
    fileSize: number | undefined,
    expiresAt: number
  ) => void;
  getTelegramManifest: (fileId: string) => any | null;
  setTelegramManifest: (fileId: string, manifest: any) => void;
  queryUserFastIndex: (userId: string) => {
    objects: Array<SqliteStorageObjectRow & { cachedViewUrl?: string | null; cachedDownloadUrl?: string | null }>;
    telegramBlobs: Array<SqliteTelegramBlobRow & { cachedDirectUrl?: string | null; isManifestCached?: boolean }>;
  };
  pruneExpiredCaches: () => void;
}

const sqliteInstances = new Map<string, SqliteStorageEngine>();

export function getSqliteStorageEngine(uploadsDir: string): SqliteStorageEngine {
  const resolvedDir = path.resolve(uploadsDir);
  const existing = sqliteInstances.get(resolvedDir);
  if (existing) return existing;

  let dbPath = path.join(resolvedDir, '_clsend_storage.sqlite');
  let db: DatabaseSync;
  try {
    if (!fs.existsSync(resolvedDir)) {
      fs.mkdirSync(resolvedDir, { recursive: true });
    }
    db = new DatabaseSync(dbPath);
  } catch {
    dbPath = path.join('/tmp', 'clsend_storage.sqlite');
    db = new DatabaseSync(dbPath);
  }

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA temp_store = MEMORY;
    PRAGMA cache_size = -16000;

    CREATE TABLE IF NOT EXISTS blobs (
      sha256 TEXT PRIMARY KEY,
      size INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      storage_type TEXT NOT NULL,
      object_key TEXT NOT NULL,
      ref_count INTEGER NOT NULL DEFAULT 1,
      owners_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_blobs_storage_key ON blobs (storage_type, object_key);

    CREATE TABLE IF NOT EXISTS storage_objects (
      object_id TEXT PRIMARY KEY,
      sha256 TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size INTEGER NOT NULL,
      storage_type TEXT NOT NULL,
      object_key TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT,
      is_temporary INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_objects_owner_created ON storage_objects (owner_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_objects_sha256 ON storage_objects (sha256);
    CREATE INDEX IF NOT EXISTS idx_objects_storage_type ON storage_objects (storage_type);

    CREATE TABLE IF NOT EXISTS user_quotas (
      user_id TEXT PRIMARY KEY,
      used_bytes INTEGER NOT NULL DEFAULT 0,
      max_quota_bytes INTEGER NOT NULL,
      daily_bandwidth_date TEXT NOT NULL,
      daily_upload_bytes INTEGER NOT NULL DEFAULT 0,
      daily_download_bytes INTEGER NOT NULL DEFAULT 0,
      daily_bandwidth_limit_bytes INTEGER NOT NULL,
      file_count INTEGER NOT NULL DEFAULT 0,
      dedup_saved_bytes INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS telegram_blobs (
      sha256 TEXT PRIMARY KEY,
      size INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      file_id TEXT NOT NULL,
      bot_token TEXT NOT NULL,
      url TEXT NOT NULL,
      view_url TEXT NOT NULL,
      is_sharded INTEGER NOT NULL DEFAULT 0,
      owners_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tg_blobs_file_id ON telegram_blobs (file_id);
    CREATE INDEX IF NOT EXISTS idx_tg_blobs_created ON telegram_blobs (created_at DESC);

    CREATE TABLE IF NOT EXISTS telegram_resolved_cache (
      cache_key TEXT PRIMARY KEY,
      file_id TEXT NOT NULL,
      file_url TEXT NOT NULL,
      file_size INTEGER,
      expires_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tg_resolved_file_id ON telegram_resolved_cache (file_id);

    CREATE TABLE IF NOT EXISTS telegram_manifests (
      file_id TEXT PRIMARY KEY,
      manifest_json TEXT NOT NULL,
      total_size INTEGER NOT NULL DEFAULT 0,
      total_parts INTEGER NOT NULL DEFAULT 1,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS b2_signed_url_cache (
      cache_key TEXT PRIMARY KEY,
      object_key TEXT NOT NULL,
      disposition TEXT NOT NULL,
      signed_url TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_b2_signed_key ON b2_signed_url_cache (object_key);
  `);

  const stmtUpsertBlob = db.prepare(`
    INSERT INTO blobs (sha256, size, mime_type, storage_type, object_key, ref_count, owners_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(sha256) DO UPDATE SET
      size = excluded.size,
      mime_type = excluded.mime_type,
      storage_type = excluded.storage_type,
      object_key = excluded.object_key,
      ref_count = excluded.ref_count,
      owners_json = excluded.owners_json
  `);

  const stmtDeleteBlob = db.prepare(`DELETE FROM blobs WHERE sha256 = ?`);

  const stmtUpsertObject = db.prepare(`
    INSERT INTO storage_objects (object_id, sha256, owner_id, original_name, mime_type, size, storage_type, object_key, created_at, expires_at, is_temporary)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(object_id) DO UPDATE SET
      sha256 = excluded.sha256,
      owner_id = excluded.owner_id,
      original_name = excluded.original_name,
      mime_type = excluded.mime_type,
      size = excluded.size,
      storage_type = excluded.storage_type,
      object_key = excluded.object_key,
      expires_at = excluded.expires_at,
      is_temporary = excluded.is_temporary
  `);

  const stmtDeleteObject = db.prepare(`DELETE FROM storage_objects WHERE object_id = ?`);

  const stmtUpsertQuota = db.prepare(`
    INSERT INTO user_quotas (user_id, used_bytes, max_quota_bytes, daily_bandwidth_date, daily_upload_bytes, daily_download_bytes, daily_bandwidth_limit_bytes, file_count, dedup_saved_bytes, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      used_bytes = excluded.used_bytes,
      max_quota_bytes = excluded.max_quota_bytes,
      daily_bandwidth_date = excluded.daily_bandwidth_date,
      daily_upload_bytes = excluded.daily_upload_bytes,
      daily_download_bytes = excluded.daily_download_bytes,
      daily_bandwidth_limit_bytes = excluded.daily_bandwidth_limit_bytes,
      file_count = excluded.file_count,
      dedup_saved_bytes = excluded.dedup_saved_bytes,
      updated_at = excluded.updated_at
  `);

  const stmtUpsertTgBlob = db.prepare(`
    INSERT INTO telegram_blobs (sha256, size, mime_type, file_id, bot_token, url, view_url, is_sharded, owners_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(sha256) DO UPDATE SET
      size = excluded.size,
      mime_type = excluded.mime_type,
      file_id = excluded.file_id,
      bot_token = excluded.bot_token,
      url = excluded.url,
      view_url = excluded.view_url,
      is_sharded = excluded.is_sharded,
      owners_json = excluded.owners_json
  `);

  const stmtGetB2Signed = db.prepare(`
    SELECT signed_url, expires_at FROM b2_signed_url_cache WHERE cache_key = ? AND expires_at > ?
  `);
  const stmtSetB2Signed = db.prepare(`
    INSERT INTO b2_signed_url_cache (cache_key, object_key, disposition, signed_url, expires_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(cache_key) DO UPDATE SET
      object_key = excluded.object_key,
      disposition = excluded.disposition,
      signed_url = excluded.signed_url,
      expires_at = excluded.expires_at,
      updated_at = excluded.updated_at
  `);
  const stmtDeleteB2SignedByKey = db.prepare(`DELETE FROM b2_signed_url_cache WHERE object_key = ?`);

  const stmtGetTgResolved = db.prepare(`
    SELECT file_url, file_size, expires_at FROM telegram_resolved_cache WHERE cache_key = ? AND expires_at > ?
  `);
  const stmtSetTgResolved = db.prepare(`
    INSERT INTO telegram_resolved_cache (cache_key, file_id, file_url, file_size, expires_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(cache_key) DO UPDATE SET
      file_id = excluded.file_id,
      file_url = excluded.file_url,
      file_size = excluded.file_size,
      expires_at = excluded.expires_at,
      updated_at = excluded.updated_at
  `);

  const stmtGetTgManifest = db.prepare(`SELECT manifest_json FROM telegram_manifests WHERE file_id = ?`);
  const stmtSetTgManifest = db.prepare(`
    INSERT INTO telegram_manifests (file_id, manifest_json, total_size, total_parts, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(file_id) DO UPDATE SET
      manifest_json = excluded.manifest_json,
      total_size = excluded.total_size,
      total_parts = excluded.total_parts,
      updated_at = excluded.updated_at
  `);

  const stmtQueryUserObjects = db.prepare(`
    SELECT
      o.object_id,
      o.sha256,
      o.owner_id,
      o.original_name,
      o.mime_type,
      o.size,
      o.storage_type,
      o.object_key,
      o.created_at,
      o.expires_at,
      o.is_temporary,
      (
        SELECT b.signed_url
        FROM b2_signed_url_cache b
        WHERE b.object_key = o.object_key AND b.disposition = 'inline' AND b.expires_at > ?
        ORDER BY b.updated_at DESC
        LIMIT 1
      ) AS cached_view_url,
      (
        SELECT b.signed_url
        FROM b2_signed_url_cache b
        WHERE b.object_key = o.object_key AND b.disposition = 'attachment' AND b.expires_at > ?
        ORDER BY b.updated_at DESC
        LIMIT 1
      ) AS cached_download_url
    FROM storage_objects o
    WHERE o.owner_id = ?
      AND (o.expires_at IS NULL OR o.expires_at > ?)
    ORDER BY o.created_at DESC
    LIMIT 250
  `);

  const stmtQueryAllTgBlobs = db.prepare(`
    SELECT
      tb.sha256,
      tb.size,
      tb.mime_type,
      tb.file_id,
      tb.bot_token,
      tb.url,
      tb.view_url,
      tb.is_sharded,
      tb.owners_json,
      tb.created_at,
      (
        SELECT tr.file_url
        FROM telegram_resolved_cache tr
        WHERE tr.file_id = tb.file_id AND tr.expires_at > ?
        ORDER BY tr.updated_at DESC
        LIMIT 1
      ) AS cached_direct_url,
      EXISTS(SELECT 1 FROM telegram_manifests tm WHERE tm.file_id = tb.file_id) AS is_manifest_cached
    FROM telegram_blobs tb
    ORDER BY tb.created_at DESC
    LIMIT 300
  `);

  const parseJsonArray = (raw: unknown): string[] => {
    try {
      const parsed = JSON.parse(String(raw || '[]'));
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  };

  const engine: SqliteStorageEngine = {
    dbPath,

    loadRegistryIntoMemory(target: StorageRegistrySnapshot): boolean {
      try {
        const blobRows = db.prepare(`SELECT * FROM blobs`).all() as any[];
        const objRows = db.prepare(`SELECT * FROM storage_objects`).all() as any[];
        const quotaRows = db.prepare(`SELECT * FROM user_quotas`).all() as any[];
        const tgRows = db.prepare(`SELECT * FROM telegram_blobs`).all() as any[];

        const total = blobRows.length + objRows.length + quotaRows.length + tgRows.length;
        if (total === 0) return false;

        for (const r of blobRows) {
          target.blobs[String(r.sha256)] = {
            sha256: String(r.sha256),
            size: Number(r.size || 0),
            mimeType: String(r.mime_type || 'application/octet-stream'),
            storageType: r.storage_type === 'b2_s3' ? 'b2_s3' : 'local_disk',
            objectKey: String(r.object_key || ''),
            refCount: Number(r.ref_count || 1),
            owners: parseJsonArray(r.owners_json),
            createdAt: String(r.created_at || new Date().toISOString()),
          };
        }

        for (const r of objRows) {
          target.objects[String(r.object_id)] = {
            objectId: String(r.object_id),
            sha256: String(r.sha256),
            ownerId: String(r.owner_id),
            originalName: String(r.original_name),
            mimeType: String(r.mime_type || 'application/octet-stream'),
            size: Number(r.size || 0),
            storageType: r.storage_type === 'b2_s3' ? 'b2_s3' : 'local_disk',
            objectKey: String(r.object_key || ''),
            createdAt: String(r.created_at || new Date().toISOString()),
            expiresAt: r.expires_at ? String(r.expires_at) : null,
            isTemporary: Boolean(r.is_temporary),
          };
        }

        for (const r of quotaRows) {
          target.quotas[String(r.user_id)] = {
            userId: String(r.user_id),
            usedBytes: Number(r.used_bytes || 0),
            maxQuotaBytes: Number(r.max_quota_bytes || 0),
            dailyBandwidthDate: String(r.daily_bandwidth_date || ''),
            dailyUploadBytes: Number(r.daily_upload_bytes || 0),
            dailyDownloadBytes: Number(r.daily_download_bytes || 0),
            dailyBandwidthLimitBytes: Number(r.daily_bandwidth_limit_bytes || 0),
            fileCount: Number(r.file_count || 0),
            dedupSavedBytes: Number(r.dedup_saved_bytes || 0),
            updatedAt: String(r.updated_at || new Date().toISOString()),
          };
        }

        for (const r of tgRows) {
          target.telegramBlobs[String(r.sha256)] = {
            sha256: String(r.sha256),
            size: Number(r.size || 0),
            mimeType: String(r.mime_type || 'application/octet-stream'),
            fileId: String(r.file_id),
            botToken: String(r.bot_token),
            url: String(r.url),
            viewUrl: String(r.view_url || r.url),
            isSharded: Boolean(r.is_sharded),
            owners: parseJsonArray(r.owners_json),
            createdAt: String(r.created_at || new Date().toISOString()),
          };
        }

        return true;
      } catch (err) {
        console.warn('[SQLiteStorage] Load warning:', err);
        return false;
      }
    },

    syncSnapshot(snapshot: StorageRegistrySnapshot) {
      try {
        db.exec('BEGIN IMMEDIATE');
        try {
          db.exec('DELETE FROM blobs; DELETE FROM storage_objects; DELETE FROM user_quotas; DELETE FROM telegram_blobs;');

          for (const blob of Object.values(snapshot.blobs)) {
            stmtUpsertBlob.run(
              blob.sha256,
              blob.size,
              blob.mimeType,
              blob.storageType,
              blob.objectKey,
              blob.refCount,
              JSON.stringify(blob.owners || []),
              blob.createdAt
            );
          }

          for (const obj of Object.values(snapshot.objects)) {
            stmtUpsertObject.run(
              obj.objectId,
              obj.sha256,
              obj.ownerId,
              obj.originalName,
              obj.mimeType,
              obj.size,
              obj.storageType,
              obj.objectKey,
              obj.createdAt,
              obj.expiresAt || null,
              obj.isTemporary ? 1 : 0
            );
          }

          for (const q of Object.values(snapshot.quotas)) {
            stmtUpsertQuota.run(
              q.userId,
              q.usedBytes,
              q.maxQuotaBytes,
              q.dailyBandwidthDate,
              q.dailyUploadBytes,
              q.dailyDownloadBytes,
              q.dailyBandwidthLimitBytes,
              q.fileCount,
              q.dedupSavedBytes,
              q.updatedAt
            );
          }

          for (const tb of Object.values(snapshot.telegramBlobs)) {
            stmtUpsertTgBlob.run(
              tb.sha256,
              tb.size,
              tb.mimeType,
              tb.fileId,
              tb.botToken,
              tb.url,
              tb.viewUrl,
              tb.isSharded ? 1 : 0,
              JSON.stringify(tb.owners || []),
              tb.createdAt
            );
          }

          db.exec('COMMIT');
        } catch (innerErr) {
          try { db.exec('ROLLBACK'); } catch {}
          throw innerErr;
        }
      } catch (err) {
        console.warn('[SQLiteStorage] Sync snapshot warning:', err);
      }
    },

    upsertBlob(blob: SqliteBlobRow) {
      try {
        stmtUpsertBlob.run(
          blob.sha256,
          blob.size,
          blob.mimeType,
          blob.storageType,
          blob.objectKey,
          blob.refCount,
          JSON.stringify(blob.owners || []),
          blob.createdAt
        );
      } catch {}
    },

    deleteBlob(sha256: string) {
      try {
        stmtDeleteBlob.run(sha256);
      } catch {}
    },

    upsertObject(obj: SqliteStorageObjectRow) {
      try {
        stmtUpsertObject.run(
          obj.objectId,
          obj.sha256,
          obj.ownerId,
          obj.originalName,
          obj.mimeType,
          obj.size,
          obj.storageType,
          obj.objectKey,
          obj.createdAt,
          obj.expiresAt || null,
          obj.isTemporary ? 1 : 0
        );
      } catch {}
    },

    deleteObject(objectId: string) {
      try {
        stmtDeleteObject.run(objectId);
      } catch {}
    },

    upsertQuota(q: SqliteUserQuotaRow) {
      try {
        stmtUpsertQuota.run(
          q.userId,
          q.usedBytes,
          q.maxQuotaBytes,
          q.dailyBandwidthDate,
          q.dailyUploadBytes,
          q.dailyDownloadBytes,
          q.dailyBandwidthLimitBytes,
          q.fileCount,
          q.dedupSavedBytes,
          q.updatedAt
        );
      } catch {}
    },

    upsertTelegramBlob(tb: SqliteTelegramBlobRow) {
      try {
        stmtUpsertTgBlob.run(
          tb.sha256,
          tb.size,
          tb.mimeType,
          tb.fileId,
          tb.botToken,
          tb.url,
          tb.viewUrl,
          tb.isSharded ? 1 : 0,
          JSON.stringify(tb.owners || []),
          tb.createdAt
        );
      } catch {}
    },

    getCachedB2SignedUrl(cacheKey: string) {
      try {
        const row = stmtGetB2Signed.get(cacheKey, Date.now() + 15000) as any;
        if (row && typeof row.signed_url === 'string') {
          return { signedUrl: row.signed_url, expiresAt: Number(row.expires_at) };
        }
      } catch {}
      return null;
    },

    setCachedB2SignedUrl(cacheKey: string, objectKey: string, disposition: string, signedUrl: string, expiresAt: number) {
      try {
        stmtSetB2Signed.run(cacheKey, objectKey, disposition, signedUrl, expiresAt, Date.now());
      } catch {}
    },

    invalidateB2SignedUrlsByObjectKey(objectKey: string) {
      try {
        stmtDeleteB2SignedByKey.run(objectKey);
      } catch {}
    },

    getTelegramResolvedUrl(cacheKey: string) {
      try {
        const row = stmtGetTgResolved.get(cacheKey, Date.now() + 10000) as any;
        if (row && typeof row.file_url === 'string') {
          return {
            fileUrl: row.file_url,
            fileSize: typeof row.file_size === 'number' ? row.file_size : undefined,
            expiresAt: Number(row.expires_at),
          };
        }
      } catch {}
      return null;
    },

    setTelegramResolvedUrl(cacheKey: string, fileId: string, fileUrl: string, fileSize: number | undefined, expiresAt: number) {
      try {
        stmtSetTgResolved.run(cacheKey, fileId, fileUrl, typeof fileSize === 'number' ? fileSize : null, expiresAt, Date.now());
      } catch {}
    },

    getTelegramManifest(fileId: string) {
      try {
        const row = stmtGetTgManifest.get(fileId) as any;
        if (row && typeof row.manifest_json === 'string') {
          return JSON.parse(row.manifest_json);
        }
      } catch {}
      return null;
    },

    setTelegramManifest(fileId: string, manifest: any) {
      try {
        const json = JSON.stringify(manifest);
        const totalSize = Number(manifest?.size || 0);
        const totalParts = Number(manifest?.totalParts || manifest?.shards?.length || manifest?.parts?.length || 1);
        stmtSetTgManifest.run(fileId, json, totalSize, totalParts, Date.now());
      } catch {}
    },

    queryUserFastIndex(userId: string) {
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const objects: Array<SqliteStorageObjectRow & { cachedViewUrl?: string | null; cachedDownloadUrl?: string | null }> = [];
      const telegramBlobs: Array<SqliteTelegramBlobRow & { cachedDirectUrl?: string | null; isManifestCached?: boolean }> = [];

      try {
        const rows = stmtQueryUserObjects.all(nowMs + 15000, nowMs + 15000, userId, nowIso) as any[];
        for (const r of rows) {
          objects.push({
            objectId: String(r.object_id),
            sha256: String(r.sha256),
            ownerId: String(r.owner_id),
            originalName: String(r.original_name),
            mimeType: String(r.mime_type),
            size: Number(r.size || 0),
            storageType: r.storage_type === 'b2_s3' ? 'b2_s3' : 'local_disk',
            objectKey: String(r.object_key),
            createdAt: String(r.created_at),
            expiresAt: r.expires_at ? String(r.expires_at) : null,
            isTemporary: Boolean(r.is_temporary),
            cachedViewUrl: r.cached_view_url ? String(r.cached_view_url) : null,
            cachedDownloadUrl: r.cached_download_url ? String(r.cached_download_url) : null,
          });
        }
      } catch {}

      try {
        const tgRows = stmtQueryAllTgBlobs.all(nowMs + 10000) as any[];
        for (const r of tgRows) {
          const owners = parseJsonArray(r.owners_json);
          if (!owners.includes(userId)) continue;
          telegramBlobs.push({
            sha256: String(r.sha256),
            size: Number(r.size || 0),
            mimeType: String(r.mime_type),
            fileId: String(r.file_id),
            botToken: String(r.bot_token),
            url: String(r.url),
            viewUrl: String(r.view_url),
            isSharded: Boolean(r.is_sharded),
            owners,
            createdAt: String(r.created_at),
            cachedDirectUrl: r.cached_direct_url ? String(r.cached_direct_url) : null,
            isManifestCached: Boolean(r.is_manifest_cached),
          });
        }
      } catch {}

      return { objects, telegramBlobs };
    },

    pruneExpiredCaches() {
      try {
        const now = Date.now();
        db.prepare(`DELETE FROM b2_signed_url_cache WHERE expires_at <= ?`).run(now);
        db.prepare(`DELETE FROM telegram_resolved_cache WHERE expires_at <= ?`).run(now);
      } catch {}
    },
  };

  sqliteInstances.set(resolvedDir, engine);
  return engine;
}
