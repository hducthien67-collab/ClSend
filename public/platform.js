/**
 * ClSend Cross-Platform Bridge (dist/platform.js)
 *
 * Tự động nhận diện môi trường thực thi qua `window.__TAURI_INTERNALS__`:
 * - Nếu là ứng dụng Tauri 2.0 (Windows .exe / Android .apk):
 *   + Tự tạo thư mục cục bộ lưu tin nhắn & video thông qua tauri-plugin-fs / Rust commands
 *   + Gửi thông báo hệ thống native qua tauri-plugin-notification
 * - Nếu là trình duyệt Web / PWA độc lập:
 *   + Dùng IndexedDB & localStorage của trình duyệt để lưu trữ tin nhắn / video
 *   + Dùng Web Notification API / Service Worker để hiển thị thông báo
 */
(function (globalScope) {
  'use strict';

  var DB_NAME = 'clsend_platform_storage_v1';
  var DB_VERSION = 1;
  var MSG_STORE = 'messages';
  var VIDEO_STORE = 'videos';
  var LS_MSG_KEY = 'clsend_platform_messages_v1';

  function isTauriEnvironment() {
    try {
      return Boolean(
        globalScope &&
          globalScope.__TAURI_INTERNALS__ &&
          typeof globalScope.__TAURI_INTERNALS__.invoke === 'function'
      );
    } catch (_) {
      return false;
    }
  }

  function tauriInvoke(cmd, args) {
    if (!isTauriEnvironment()) {
      return Promise.reject(new Error('Tauri internals unavailable'));
    }
    return globalScope.__TAURI_INTERNALS__.invoke(cmd, args || {});
  }

  function openWebDatabase() {
    return new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (event) {
        var db = event.target.result;
        if (!db.objectStoreNames.contains(MSG_STORE)) {
          db.createObjectStore(MSG_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(VIDEO_STORE)) {
          db.createObjectStore(VIDEO_STORE, { keyPath: 'fileName' });
        }
      };
      req.onsuccess = function () {
        resolve(req.result);
      };
      req.onerror = function () {
        reject(req.error || new Error('IndexedDB open failed'));
      };
    });
  }

  function readLsMessagesFallback() {
    try {
      var raw = localStorage.getItem(LS_MSG_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function writeLsMessagesFallback(list) {
    try {
      localStorage.setItem(LS_MSG_KEY, JSON.stringify(list.slice(-200)));
    } catch (_) {}
  }

  var localDirsPromise = null;

  function ensureLocalStorage() {
    if (isTauriEnvironment()) {
      if (!localDirsPromise) {
        localDirsPromise = tauriInvoke('clsend_ensure_local_dirs').catch(function (err) {
          console.warn('[ClSendPlatform] Tauri local dir init notice:', err);
          return null;
        });
      }
      return localDirsPromise;
    }
    return openWebDatabase()
      .then(function () {
        return { mode: 'web', storage: 'indexeddb' };
      })
      .catch(function () {
        return { mode: 'web', storage: 'localstorage' };
      });
  }

  function saveMessage(messageObj) {
    var msg = messageObj && typeof messageObj === 'object' ? messageObj : { text: String(messageObj || '') };
    var id = String(msg.id || 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7));
    var record = Object.assign({ savedAt: new Date().toISOString() }, msg, { id: id });

    if (isTauriEnvironment()) {
      return ensureLocalStorage().then(function () {
        return tauriInvoke('clsend_save_local_message', {
          id: id,
          payload: JSON.stringify(record),
        });
      });
    }

    return openWebDatabase()
      .then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(MSG_STORE, 'readwrite');
          tx.objectStore(MSG_STORE).put(record);
          tx.oncomplete = function () {
            resolve('indexeddb://' + MSG_STORE + '/' + id);
          };
          tx.onerror = function () {
            reject(tx.error);
          };
        });
      })
      .catch(function () {
        var existing = readLsMessagesFallback().filter(function (m) {
          return m && m.id !== id;
        });
        existing.push(record);
        writeLsMessagesFallback(existing);
        return 'localstorage://' + id;
      });
  }

  function getMessages() {
    if (isTauriEnvironment()) {
      return ensureLocalStorage()
        .then(function () {
          return tauriInvoke('clsend_read_local_messages');
        })
        .then(function (rows) {
          return (rows || [])
            .map(function (r) {
              try {
                return JSON.parse(r.payload);
              } catch (_) {
                return { id: r.id, payload: r.payload };
              }
            })
            .filter(Boolean);
        })
        .catch(function () {
          return [];
        });
    }

    return openWebDatabase()
      .then(function (db) {
        return new Promise(function (resolve) {
          var tx = db.transaction(MSG_STORE, 'readonly');
          var req = tx.objectStore(MSG_STORE).getAll();
          req.onsuccess = function () {
            resolve(req.result || []);
          };
          req.onerror = function () {
            resolve(readLsMessagesFallback());
          };
        });
      })
      .catch(function () {
        return readLsMessagesFallback();
      });
  }

  function tauriInvokeWithOptions(cmd, payload, options) {
    if (!isTauriEnvironment()) {
      return Promise.reject(new Error('Tauri internals unavailable'));
    }
    return globalScope.__TAURI_INTERNALS__.invoke(cmd, payload, options);
  }

  function sanitizeVideoFileName(rawName) {
    var cleaned = String(rawName || '')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/^\.+|\.+$/g, '')
      .slice(0, 120);
    return cleaned || 'video_' + Date.now() + '.mp4';
  }

  // Matches Tauri 2 BaseDirectory.AppLocalData = 15
  var TAURI_BASE_DIR_APP_LOCAL_DATA = 15;
  var VIDEO_IPC_CHUNK_BYTES = 4 * 1024 * 1024;

  function writeTauriVideoChunkRaw(relPath, uint8Chunk, append) {
    return tauriInvokeWithOptions('plugin:fs|write_file', uint8Chunk, {
      headers: {
        path: encodeURIComponent(relPath),
        options: JSON.stringify({
          baseDir: TAURI_BASE_DIR_APP_LOCAL_DATA,
          append: Boolean(append),
          create: true,
        }),
      },
    });
  }

  function writeTauriVideoBytesRaw(relPath, uint8Full) {
    var total = uint8Full.byteLength;
    var offset = 0;
    function nextChunk() {
      var end = Math.min(total, offset + VIDEO_IPC_CHUNK_BYTES);
      var slice = uint8Full.subarray(offset, end);
      var append = offset > 0;
      offset = end;
      return writeTauriVideoChunkRaw(relPath, slice, append).then(function () {
        if (offset < total) {
          return nextChunk();
        }
      });
    }
    return nextChunk();
  }

  function writeTauriVideoBlobRaw(relPath, blob) {
    var total = blob.size || 0;
    var offset = 0;
    function nextSlice() {
      var end = Math.min(total, offset + VIDEO_IPC_CHUNK_BYTES);
      var append = offset > 0;
      var chunkBlob = blob.slice(offset, end);
      offset = end;
      return chunkBlob.arrayBuffer().then(function (buf) {
        return writeTauriVideoChunkRaw(relPath, new Uint8Array(buf), append);
      }).then(function () {
        if (offset < total) {
          return nextSlice();
        }
      });
    }
    return nextSlice();
  }

  function saveVideo(fileName, blobOrBytes) {
    var safeName = sanitizeVideoFileName(fileName);

    if (isTauriEnvironment()) {
      return ensureLocalStorage().then(function (dirs) {
        var relPath = 'ClSendStorage/videos/' + safeName;
        var resolvedPath =
          dirs && dirs.videosDir
            ? String(dirs.videosDir).replace(/[\\/]+$/, '') + '/' + safeName
            : relPath;

        var writePromise;
        if (typeof Blob !== 'undefined' && blobOrBytes instanceof Blob) {
          writePromise = writeTauriVideoBlobRaw(relPath, blobOrBytes);
        } else {
          var u8;
          if (blobOrBytes instanceof Uint8Array) {
            u8 = blobOrBytes;
          } else if (blobOrBytes instanceof ArrayBuffer) {
            u8 = new Uint8Array(blobOrBytes);
          } else if (blobOrBytes && ArrayBuffer.isView(blobOrBytes)) {
            u8 = new Uint8Array(blobOrBytes.buffer, blobOrBytes.byteOffset, blobOrBytes.byteLength);
          } else {
            u8 = new Uint8Array(blobOrBytes || []);
          }
          writePromise = writeTauriVideoBytesRaw(relPath, u8);
        }

        return writePromise.then(function () {
          return resolvedPath;
        });
      });
    }

    var blob =
      blobOrBytes instanceof Blob
        ? blobOrBytes
        : new Blob([blobOrBytes], { type: 'video/mp4' });

    return openWebDatabase().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(VIDEO_STORE, 'readwrite');
        tx.objectStore(VIDEO_STORE).put({
          fileName: safeName,
          blob: blob,
          savedAt: new Date().toISOString(),
        });
        tx.oncomplete = function () {
          resolve('indexeddb://' + VIDEO_STORE + '/' + safeName);
        };
        tx.onerror = function () {
          reject(tx.error);
        };
      });
    });
  }

  function notify(title, body) {
    var safeTitle = String(title || 'ClSend');
    var safeBody = String(body || '');

    if (isTauriEnvironment()) {
      return tauriInvoke('clsend_send_native_notification', {
        title: safeTitle,
        body: safeBody,
      }).catch(function (err) {
        console.warn('[ClSendPlatform] Tauri notification notice:', err);
        return false;
      });
    }

    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(safeTitle, {
          body: safeBody,
          icon: '/pwa-192x192.png',
        });
        return Promise.resolve(true);
      } catch (_) {}
    }

    return Promise.resolve(false);
  }

  var api = {
    get isTauri() {
      return isTauriEnvironment();
    },
    get environment() {
      return isTauriEnvironment() ? 'tauri' : 'web';
    },
    ensureLocalStorage: ensureLocalStorage,
    saveMessage: saveMessage,
    getMessages: getMessages,
    saveVideo: saveVideo,
    notify: notify,
  };

  globalScope.ClSendPlatform = api;

  // Tự động khởi tạo thư mục cục bộ (Tauri) hoặc IndexedDB (Web) khi ứng dụng mở
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        void ensureLocalStorage();
      });
    } else {
      void ensureLocalStorage();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
