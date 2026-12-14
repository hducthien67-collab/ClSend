import type { Database, SqlJsStatic } from 'sql.js';
import type { CloudDriveFile } from '../types';
import { resolveApiUrl } from './apiOrigin';
import { getFileBlobLocally } from './idbStorage';

const SQLITE_IDB_NAME = 'clsend_sqlite_meta';
const SQLITE_IDB_STORE = 'sqlite_snapshots';
const SQLITE_IDB_KEY = 'clsend_sqlite_db_v1';

let sqlModulePromise: Promise<SqlJsStatic> | null = null;
let dbInstancePromise: Promise<Database | null> | null = null;
let activeDb: Database | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let isPersisting = false;
let needsFollowUpPersist = false;
let unloadListenerAttached = false;

export type FastStorageBackend = 'telegram' | 'b2_s3' | 'local_disk' | 'external_url';

export interface CachedResolvedUrlEntry {
  cacheKey: string;
  storageType: FastStorageBackend;
  resolvedUrl: string;
  downloadUrl?: string;
  filePath?: string;
  fileSize?: number;
  isManifest?: boolean;
  manifest?: any;
  expiresAt: number;
}

export function inferStorageTypeFromFile(file: Partial<CloudDriveFile>): FastStorageBackend {
  if (file.storageType === 'b2_s3') return 'b2_s3';
  if (file.storageType === 'local_disk') return 'local_disk';
  if (file.storageType === 'telegram' || file.storageType === 'legacy_telegram') return 'telegram';
  if (file.storageType === 'external_url') return 'external_url';

  const url = String(file.viewUrl || file.url || '');
  if (file.telegramFileId || url.includes('/api/telegram/download') || url.includes('api.telegram.org')) {
    return 'telegram';
  }
  if (file.objectId || url.includes('/api/storage/')) {
    return 'b2_s3';
  }
  if (url.includes('/api/files/')) {
    return 'local_disk';
  }
  return 'external_url';
}

export function extractObjectIdFromUrl(rawUrl?: string): string {
  if (!rawUrl) return '';
  try {
    const match = rawUrl.match(/\/api\/storage\/(?:view|download)\/([^/?#]+)/i);
    return match?.[1] ? decodeURIComponent(match[1]) : '';
  } catch {
    return '';
  }
}

export function extractTelegramParamsQuick(rawUrl?: string): { fileId: string; botToken: string } | null {
  if (!rawUrl || !rawUrl.includes('/api/telegram/download')) return null;
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://localhost';
    const u = new URL(rawUrl, base);
    const fileId = (u.searchParams.get('fileId') || u.searchParams.get('file_id') || '').trim();
    const botToken = (u.searchParams.get('botToken') || u.searchParams.get('token') || '').trim();
    if (!fileId) return null;
    return { fileId, botToken };
  } catch {
    return null;
  }
}

function openSqliteIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(SQLITE_IDB_NAME, 1);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SQLITE_IDB_STORE)) {
        db.createObjectStore(SQLITE_IDB_STORE);
      }
    };
  });
}

async function readSqliteBinaryFromIdb(): Promise<Uint8Array | null> {
  try {
    const idb = await openSqliteIdb();
    return await new Promise((resolve) => {
      const tx = idb.transaction(SQLITE_IDB_STORE, 'readonly');
      const store = tx.objectStore(SQLITE_IDB_STORE);
      const req = store.get(SQLITE_IDB_KEY);
      req.onsuccess = () => {
        const res = req.result;
        if (res instanceof Uint8Array) resolve(res);
        else if (res instanceof ArrayBuffer) resolve(new Uint8Array(res));
        else resolve(null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function writeSqliteBinaryToIdb(bytes: Uint8Array): Promise<void> {
  try {
    const idb = await openSqliteIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(SQLITE_IDB_STORE, 'readwrite');
      const store = tx.objectStore(SQLITE_IDB_STORE);
      const req = store.put(bytes, SQLITE_IDB_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {}
}

function schedulePersistSqlite() {
  if (typeof window === 'undefined' || !activeDb) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void flushSqlitePersistence();
  }, 350);
}

export async function flushSqlitePersistence(): Promise<void> {
  if (!activeDb) return;
  if (isPersisting) {
    needsFollowUpPersist = true;
    return;
  }
  isPersisting = true;
  try {
    const data = activeDb.export();
    await writeSqliteBinaryToIdb(data);
  } catch {
  } finally {
    isPersisting = false;
    if (needsFollowUpPersist) {
      needsFollowUpPersist = false;
      void flushSqlitePersistence();
    }
  }
}

function ensureSchema(db: Database) {
  db.run(`
    CREATE TABLE IF NOT EXISTS cloud_files_index (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_email TEXT,
      user_name TEXT,
      name TEXT NOT NULL,
      name_lower TEXT NOT NULL,
      size INTEGER NOT NULL DEFAULT 0,
      mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
      category TEXT NOT NULL DEFAULT 'other',
      storage_type TEXT NOT NULL DEFAULT 'telegram',
      object_id TEXT,
      sha256 TEXT,
      dedup_saved INTEGER NOT NULL DEFAULT 0,
      telegram_file_id TEXT,
      telegram_bot_token TEXT,
      url TEXT NOT NULL DEFAULT '',
      view_url TEXT NOT NULL DEFAULT '',
      thumbnail TEXT,
      is_favorite INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      last_opened_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_cf_user_created ON cloud_files_index (user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_cf_user_cat ON cloud_files_index (user_id, category, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_cf_user_name ON cloud_files_index (user_id, name_lower);
    CREATE INDEX IF NOT EXISTS idx_cf_storage ON cloud_files_index (storage_type);
    CREATE INDEX IF NOT EXISTS idx_cf_object ON cloud_files_index (object_id);
    CREATE INDEX IF NOT EXISTS idx_cf_tg ON cloud_files_index (telegram_file_id);

    CREATE TABLE IF NOT EXISTS resolved_urls_cache (
      cache_key TEXT PRIMARY KEY,
      storage_type TEXT NOT NULL,
      resolved_url TEXT NOT NULL DEFAULT '',
      download_url TEXT NOT NULL DEFAULT '',
      file_path TEXT NOT NULL DEFAULT '',
      file_size INTEGER,
      is_manifest INTEGER NOT NULL DEFAULT 0,
      manifest_json TEXT,
      expires_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ruc_exp ON resolved_urls_cache (expires_at);

    CREATE TABLE IF NOT EXISTS fast_preview_cache (
      cache_key TEXT PRIMARY KEY,
      storage_type TEXT NOT NULL,
      mime_type TEXT NOT NULL DEFAULT '',
      byte_size INTEGER NOT NULL DEFAULT 0,
      preview_data_url TEXT,
      idb_blob_key TEXT,
      hit_count INTEGER NOT NULL DEFAULT 1,
      last_accessed_at INTEGER NOT NULL
    );
  `);
}

async function getSqliteDb(): Promise<Database | null> {
  if (typeof window === 'undefined') return null;
  if (activeDb) return activeDb;
  if (dbInstancePromise) return dbInstancePromise;

  dbInstancePromise = (async () => {
    try {
      if (!sqlModulePromise) {
        sqlModulePromise = (async () => {
          const mod = await import('sql.js');
          const initSqlJs = (mod.default || mod) as unknown as (cfg?: { locateFile?: (file: string) => string }) => Promise<SqlJsStatic>;
          return initSqlJs({
            locateFile: () => '/sql-wasm.wasm',
          });
        })();
      }
      const SQL = await sqlModulePromise;
      const savedBytes = await readSqliteBinaryFromIdb();
      const db = savedBytes && savedBytes.byteLength > 0 ? new SQL.Database(savedBytes) : new SQL.Database();
      ensureSchema(db);
      activeDb = db;

      if (!unloadListenerAttached && typeof document !== 'undefined') {
        unloadListenerAttached = true;
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden') {
            void flushSqlitePersistence();
          }
        });
      }

      return db;
    } catch (err) {
      console.warn('[WebSQLite] Init fallback notice:', err);
      return null;
    }
  })();

  return dbInstancePromise;
}

function mapSqliteRowToCloudFile(row: Record<string, any>): CloudDriveFile {
  return {
    id: String(row.id),
    userId: String(row.user_id || ''),
    userEmail: row.user_email ? String(row.user_email) : undefined,
    userName: row.user_name ? String(row.user_name) : undefined,
    name: String(row.name || 'Untitled'),
    size: Number(row.size || 0),
    type: String(row.mime_type || 'application/octet-stream'),
    url: String(row.url || ''),
    viewUrl: String(row.view_url || row.url || ''),
    thumbnail: row.thumbnail ? String(row.thumbnail) : undefined,
    category: (row.category as CloudDriveFile['category']) || 'other',
    isFavorite: Boolean(row.is_favorite),
    createdAt: String(row.created_at || new Date().toISOString()),
    storageType: (row.storage_type as CloudDriveFile['storageType']) || undefined,
    objectId: row.object_id ? String(row.object_id) : undefined,
    sha256: row.sha256 ? String(row.sha256) : undefined,
    dedupSaved: Boolean(row.dedup_saved),
    telegramFileId: row.telegram_file_id ? String(row.telegram_file_id) : undefined,
    telegramBotToken: row.telegram_bot_token ? String(row.telegram_bot_token) : undefined,
  };
}

export async function syncCloudFilesToSqlite(ownerScopeId: string, files: CloudDriveFile[]): Promise<void> {
  if (!ownerScopeId) return;
  const db = await getSqliteDb();
  if (!db) return;

  try {
    db.run('BEGIN TRANSACTION');
    db.run('DELETE FROM cloud_files_index WHERE user_id = ?', [ownerScopeId]);
    const stmt = db.prepare(`
      INSERT INTO cloud_files_index (
        id, user_id, user_email, user_name, name, name_lower, size, mime_type,
        category, storage_type, object_id, sha256, dedup_saved,
        telegram_file_id, telegram_bot_token, url, view_url, thumbnail,
        is_favorite, created_at, last_opened_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      ON CONFLICT(id) DO UPDATE SET
        user_id = excluded.user_id,
        user_email = excluded.user_email,
        user_name = excluded.user_name,
        name = excluded.name,
        name_lower = excluded.name_lower,
        size = excluded.size,
        mime_type = excluded.mime_type,
        category = excluded.category,
        storage_type = excluded.storage_type,
        object_id = excluded.object_id,
        sha256 = excluded.sha256,
        dedup_saved = excluded.dedup_saved,
        telegram_file_id = excluded.telegram_file_id,
        telegram_bot_token = excluded.telegram_bot_token,
        url = excluded.url,
        view_url = excluded.view_url,
        thumbnail = excluded.thumbnail,
        is_favorite = excluded.is_favorite,
        created_at = excluded.created_at
    `);

    for (const f of files) {
      const inferredStorage = inferStorageTypeFromFile(f);
      const inferredObjectId = f.objectId || extractObjectIdFromUrl(f.viewUrl || f.url);
      const inferredTg = !f.telegramFileId ? extractTelegramParamsQuick(f.viewUrl || f.url) : null;
      const thumb = f.thumbnail && f.thumbnail.length < 300000 ? f.thumbnail : null;
      stmt.run([
        f.id,
        ownerScopeId,
        f.userEmail || null,
        f.userName || null,
        f.name,
        f.name.toLowerCase(),
        Number(f.size || 0),
        f.type || 'application/octet-stream',
        f.category || 'other',
        inferredStorage,
        inferredObjectId || null,
        f.sha256 || null,
        f.dedupSaved ? 1 : 0,
        f.telegramFileId || inferredTg?.fileId || null,
        f.telegramBotToken || inferredTg?.botToken || null,
        f.url || '',
        f.viewUrl || f.url || '',
        thumb,
        f.isFavorite ? 1 : 0,
        f.createdAt || new Date().toISOString(),
      ]);
    }
    stmt.free();
    db.run('COMMIT');
    schedulePersistSqlite();
  } catch (err) {
    try { db.run('ROLLBACK'); } catch {}
    console.warn('[WebSQLite] syncCloudFilesToSqlite notice:', err);
  }
}

export async function getCloudFilesFromSqlite(ownerScopeId: string): Promise<CloudDriveFile[]> {
  if (!ownerScopeId) return [];
  const db = await getSqliteDb();
  if (!db) return [];

  try {
    const stmt = db.prepare(`SELECT * FROM cloud_files_index WHERE user_id = ? ORDER BY created_at DESC LIMIT 300`);
    stmt.bind([ownerScopeId]);
    const list: CloudDriveFile[] = [];
    while (stmt.step()) {
      list.push(mapSqliteRowToCloudFile(stmt.getAsObject()));
    }
    stmt.free();
    return list;
  } catch {
    return [];
  }
}

export async function queryCloudFilesSqlite(
  ownerScopeId: string,
  opts?: { category?: string; searchQuery?: string }
): Promise<CloudDriveFile[]> {
  if (!ownerScopeId) return [];
  const db = await getSqliteDb();
  if (!db) return [];

  try {
    const conditions = ['user_id = ?'];
    const params: any[] = [ownerScopeId];

    if (opts?.category && opts.category !== 'all') {
      if (opts.category === 'favorite') {
        conditions.push('is_favorite = 1');
      } else {
        conditions.push('category = ?');
        params.push(opts.category);
      }
    }

    const q = (opts?.searchQuery || '').trim().toLowerCase();
    if (q) {
      conditions.push('name_lower LIKE ?');
      params.push(`%${q}%`);
    }

    const stmt = db.prepare(`SELECT * FROM cloud_files_index WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC LIMIT 300`);
    stmt.bind(params);
    const list: CloudDriveFile[] = [];
    while (stmt.step()) {
      list.push(mapSqliteRowToCloudFile(stmt.getAsObject()));
    }
    stmt.free();
    return list;
  } catch {
    return [];
  }
}

export async function getCachedResolvedUrlSqlite(cacheKey: string): Promise<CachedResolvedUrlEntry | null> {
  if (!cacheKey) return null;
  const db = await getSqliteDb();
  if (!db) return null;

  try {
    const now = Date.now();
    const stmt = db.prepare(`
      SELECT * FROM resolved_urls_cache
      WHERE cache_key = ? AND expires_at > ?
      LIMIT 1
    `);
    stmt.bind([cacheKey, now + 5000]);
    let entry: CachedResolvedUrlEntry | null = null;
    if (stmt.step()) {
      const r = stmt.getAsObject();
      let manifest: any = undefined;
      if (r.manifest_json) {
        try { manifest = JSON.parse(String(r.manifest_json)); } catch {}
      }
      entry = {
        cacheKey: String(r.cache_key),
        storageType: (String(r.storage_type) as FastStorageBackend) || 'telegram',
        resolvedUrl: String(r.resolved_url || ''),
        downloadUrl: r.download_url ? String(r.download_url) : undefined,
        filePath: r.file_path ? String(r.file_path) : undefined,
        fileSize: typeof r.file_size === 'number' ? r.file_size : undefined,
        isManifest: Boolean(r.is_manifest),
        manifest,
        expiresAt: Number(r.expires_at || 0),
      };
    }
    stmt.free();
    return entry;
  } catch {
    return null;
  }
}

export async function setCachedResolvedUrlSqlite(entry: CachedResolvedUrlEntry): Promise<void> {
  if (!entry?.cacheKey) return;
  const db = await getSqliteDb();
  if (!db) return;

  try {
    const manifestJson = entry.manifest ? JSON.stringify(entry.manifest) : null;
    db.run(
      `
      INSERT INTO resolved_urls_cache (
        cache_key, storage_type, resolved_url, download_url, file_path,
        file_size, is_manifest, manifest_json, expires_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(cache_key) DO UPDATE SET
        storage_type = excluded.storage_type,
        resolved_url = CASE WHEN excluded.resolved_url != '' THEN excluded.resolved_url ELSE resolved_urls_cache.resolved_url END,
        download_url = CASE WHEN excluded.download_url != '' THEN excluded.download_url ELSE resolved_urls_cache.download_url END,
        file_path = CASE WHEN excluded.file_path != '' THEN excluded.file_path ELSE resolved_urls_cache.file_path END,
        file_size = COALESCE(excluded.file_size, resolved_urls_cache.file_size),
        is_manifest = MAX(excluded.is_manifest, resolved_urls_cache.is_manifest),
        manifest_json = COALESCE(excluded.manifest_json, resolved_urls_cache.manifest_json),
        expires_at = excluded.expires_at,
        updated_at = excluded.updated_at
      `,
      [
        entry.cacheKey,
        entry.storageType,
        entry.resolvedUrl || '',
        entry.downloadUrl || '',
        entry.filePath || '',
        typeof entry.fileSize === 'number' ? entry.fileSize : null,
        entry.isManifest ? 1 : 0,
        manifestJson,
        entry.expiresAt,
        Date.now(),
      ]
    );
    schedulePersistSqlite();
  } catch {}
}

export async function recordFileOpenedSqlite(fileId: string): Promise<void> {
  if (!fileId) return;
  const db = await getSqliteDb();
  if (!db) return;
  try {
    db.run(`UPDATE cloud_files_index SET last_opened_at = ? WHERE id = ?`, [Date.now(), fileId]);
    schedulePersistSqlite();
  } catch {}
}

const warmedBatchCache = new Map<string, number>();

/**
 * Batch-warms resolved direct URLs for BOTH Backblaze B2 objects & Telegram files via /api/storage/sqlite-resolve-batch
 * and persists results in Web SQLite so previews open immediately on click.
 */
export async function warmBatchResolvedUrlsSqlite(files: CloudDriveFile[]): Promise<void> {
  if (typeof window === 'undefined' || files.length === 0) return;

  const now = Date.now();
  const candidates: Array<{
    id: string;
    objectId?: string;
    fileName?: string;
    fileId?: string;
    botToken?: string;
    storageType: FastStorageBackend;
  }> = [];

  for (const f of files.slice(0, 35)) {
    const lastWarmed = warmedBatchCache.get(f.id) || 0;
    if (now - lastWarmed < 12 * 60 * 1000) continue;

    const storageType = inferStorageTypeFromFile(f);
    if (storageType === 'b2_s3') {
      const objectId = f.objectId || extractObjectIdFromUrl(f.viewUrl || f.url);
      if (objectId) {
        candidates.push({ id: f.id, objectId, fileName: f.name, storageType });
        warmedBatchCache.set(f.id, now);
      }
    } else if (storageType === 'telegram') {
      const tgParams = f.telegramFileId && f.telegramBotToken
        ? { fileId: f.telegramFileId, botToken: f.telegramBotToken }
        : extractTelegramParamsQuick(f.viewUrl || f.url);
      if (tgParams?.fileId && tgParams?.botToken) {
        candidates.push({
          id: f.id,
          fileId: tgParams.fileId,
          botToken: tgParams.botToken,
          fileName: f.name,
          storageType,
        });
        warmedBatchCache.set(f.id, now);
      }
    }
  }

  if (candidates.length === 0) return;

  try {
    const res = await fetch(resolveApiUrl('/api/storage/sqlite-resolve-batch'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: candidates }),
    });
    if (!res.ok) return;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return;
    const data = await res.json();
    const resolvedMap = data?.resolved || {};

    await Promise.all(
      candidates.map(async (c) => {
        const hit = resolvedMap[c.id];
        if (!hit) return;

        if (c.storageType === 'b2_s3' && c.objectId && (hit.viewUrl || hit.downloadUrl)) {
          await setCachedResolvedUrlSqlite({
            cacheKey: `b2:${c.objectId}`,
            storageType: 'b2_s3',
            resolvedUrl: String(hit.viewUrl || ''),
            downloadUrl: String(hit.downloadUrl || ''),
            expiresAt: Number(hit.expiresAt || now + 20 * 60 * 1000),
          });
        } else if (c.storageType === 'telegram' && c.fileId && c.botToken && (hit.directUrl || hit.manifest)) {
          await setCachedResolvedUrlSqlite({
            cacheKey: `tg:${c.botToken}:${c.fileId}`,
            storageType: 'telegram',
            resolvedUrl: String(hit.directUrl || ''),
            isManifest: Boolean(hit.manifest),
            manifest: hit.manifest,
            expiresAt: Number(hit.expiresAt || now + 25 * 60 * 1000),
          });
        }
      })
    );
  } catch {
    // Graceful no-op on Vercel static hosting where Express batch endpoint isn't mounted
  }
}

/**
 * Looks up stored file metadata from Web SQLite index by id when caller only has id/url.
 */
export async function getCloudFileMetaFromSqlite(fileId: string): Promise<Partial<CloudDriveFile> | null> {
  if (!fileId) return null;
  const db = await getSqliteDb();
  if (!db) return null;
  try {
    const stmt = db.prepare(`SELECT * FROM cloud_files_index WHERE id = ? LIMIT 1`);
    stmt.bind([fileId]);
    let found: Partial<CloudDriveFile> | null = null;
    if (stmt.step()) {
      found = mapSqliteRowToCloudFile(stmt.getAsObject());
    }
    stmt.free();
    return found;
  } catch {
    return null;
  }
}

/**
 * Resolves the fastest possible playable/viewable URL for any CloudDriveFile (Telegram OR Backblaze B2):
 * 1. Local IndexedDB offline blob (instant zero-network)
 * 2. Web SQLite cached B2 presigned GET URL or Telegram CDN direct URL
 * 3. Server Express fallback/origin URL
 */
export async function resolveFastPreviewUrlForFile(
  file: Partial<CloudDriveFile>,
  options?: { mediaKind?: 'video' | 'audio' | 'image' | 'other' }
): Promise<{
  url: string;
  revoke?: boolean;
  source: 'idb' | 'sqlite_b2' | 'sqlite_tg' | 'origin';
  isManifest?: boolean;
  manifest?: any;
}> {
  let enrichedFile = file;
  if (file.id && (!file.objectId && !file.telegramFileId)) {
    const meta = await getCloudFileMetaFromSqlite(file.id);
    if (meta) {
      enrichedFile = { ...meta, ...file };
    }
  }

  const storageType = inferStorageTypeFromFile(enrichedFile);
  const objectId = enrichedFile.objectId || extractObjectIdFromUrl(enrichedFile.viewUrl || enrichedFile.url);
  const tgParams = enrichedFile.telegramFileId && enrichedFile.telegramBotToken
    ? { fileId: enrichedFile.telegramFileId, botToken: enrichedFile.telegramBotToken }
    : extractTelegramParamsQuick(enrichedFile.viewUrl || enrichedFile.url);

  const localKeys = Array.from(new Set([
    enrichedFile.id,
    objectId,
    tgParams?.fileId,
    enrichedFile.name,
  ].filter(Boolean) as string[]));

  if (localKeys.length > 0) {
    const idbResults = await Promise.all(
      localKeys.map((k) => getFileBlobLocally(k).catch(() => null))
    );
    const hitBlob = idbResults.find((b): b is Blob => Boolean(b && b.size > 0));
    if (hitBlob) {
      return { url: URL.createObjectURL(hitBlob), revoke: true, source: 'idb' };
    }
  }

  if (storageType === 'b2_s3' && objectId) {
    const cachedB2 = await getCachedResolvedUrlSqlite(`b2:${objectId}`);
    if (cachedB2?.resolvedUrl) {
      return { url: cachedB2.resolvedUrl, revoke: false, source: 'sqlite_b2' };
    }
  }

  if (storageType === 'telegram' && tgParams?.fileId && tgParams?.botToken) {
    const cachedTg = await getCachedResolvedUrlSqlite(`tg:${tgParams.botToken}:${tgParams.fileId}`);
    if (cachedTg?.isManifest && cachedTg.manifest) {
      return {
        url: resolveApiUrl(enrichedFile.viewUrl || enrichedFile.url || ''),
        revoke: false,
        source: 'origin',
        isManifest: true,
        manifest: cachedTg.manifest,
      };
    }
    // Note: raw api.telegram.org/file/bot... URLs serve application/octet-stream + attachment,
    // which causes HTML5 <video>/<audio> MEDIA_ERR_SRC_NOT_SUPPORTED on desktop browsers.
    // Keep video/audio streaming through /api/telegram/download so MIME & HTTP 206 Range work reliably.
    const allowDirectTg = options?.mediaKind !== 'video' && options?.mediaKind !== 'audio';
    if (allowDirectTg && cachedTg?.resolvedUrl && !cachedTg.isManifest) {
      return { url: cachedTg.resolvedUrl, revoke: false, source: 'sqlite_tg' };
    }
  }

  return {
    url: resolveApiUrl(enrichedFile.viewUrl || enrichedFile.url || ''),
    revoke: false,
    source: 'origin',
  };
}

const prewarmedTelegramMedia = new Map<string, number>();

/**
 * Quietly asks the server to pre-resolve Telegram getFile URLs, manifest, and Shard 0 cache
 * so clicking play on desktop starts almost instantaneously.
 */
export function prewarmTelegramMediaOnServer(file: Partial<CloudDriveFile>): void {
  if (typeof window === 'undefined') return;
  const tgParams = file.telegramFileId && file.telegramBotToken
    ? { fileId: file.telegramFileId, botToken: file.telegramBotToken }
    : extractTelegramParamsQuick(file.viewUrl || file.url);
  if (!tgParams?.fileId || !tgParams?.botToken) return;

  const key = `${tgParams.botToken}:${tgParams.fileId}`;
  const now = Date.now();
  const prev = prewarmedTelegramMedia.get(key) || 0;
  if (now - prev < 8 * 60 * 1000) return;

  prewarmedTelegramMedia.set(key, now);
  if (prewarmedTelegramMedia.size > 60) {
    const first = prewarmedTelegramMedia.keys().next().value;
    if (first) prewarmedTelegramMedia.delete(first);
  }

  void fetch(resolveApiUrl('/api/telegram/prewarm'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileId: tgParams.fileId,
      botToken: tgParams.botToken,
      name: file.name || '',
      type: file.type || '',
      size: typeof file.size === 'number' ? file.size : undefined,
    }),
  }).catch(() => {});
}

/**
 * Pre-warms WASM SQLite runtime quietly on idle so first file click / tab open is instantaneous.
 */
export function prewarmSqliteEngine(): void {
  if (typeof window === 'undefined') return;
  const run = () => {
    void getSqliteDb();
  };
  if ('requestIdleCallback' in window) {
    (window as any).requestIdleCallback(run, { timeout: 2000 });
  } else {
    setTimeout(run, 400);
  }
}
