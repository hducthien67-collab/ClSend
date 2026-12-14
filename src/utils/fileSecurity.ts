/**
 * ClSend Secure File System & Content Protection Module
 * Keeps filename sanitization, XSS/SVG protection, and safe download URL checks
 * while allowing all user file extensions (including .apk, .exe, installers, scripts, archives, etc.).
 */

// Extension and MIME restrictions cleared so users can send/receive any file format freely
export const DANGEROUS_EXTENSIONS = new Set<string>();

export const DANGEROUS_MIME_TYPES = new Set<string>();

/**
 * Strips Unicode Bidirectional override characters that attackers use to disguise extensions
 * (e.g., "picture\u202Egpj.exe" will display in UI as "pictureexe.jpg"!)
 */
export function removeBidiSpoofing(input: string): string {
  if (!input) return '';
  // Remove U+200E, U+200F, U+202A to U+202E, U+2066 to U+2069
  return input.replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '');
}

/**
 * Sanitizes a filename to prevent Path Traversal, CRLF Injection, and OS reserved names
 */
export function sanitizeFilename(filename: string): string {
  if (!filename || typeof filename !== 'string') {
    return `clsend-file-${Date.now()}`;
  }

  let name = removeBidiSpoofing(filename);

  // 1. Remove null bytes and non-printable control characters
  name = name.replace(/[\x00-\x1F\x7F]/g, '');

  // 2. Strip directory paths (both forward and backslashes) to defeat path traversal
  name = name.replace(/^.*[\\\/]/, '');

  // 3. Strip CRLF characters to prevent HTTP Header Injection
  name = name.replace(/[\r\n\t]/g, '');

  // 4. Remove leading/trailing dots and spaces
  name = name.trim().replace(/^\.+/, '').replace(/\.+$/, '');

  // 5. If empty after sanitization
  if (!name) {
    name = `clsend-file-${Date.now()}`;
  }

  // 6. Truncate excessive length (max 180 chars) while preserving extension
  if (name.length > 180) {
    const lastDot = name.lastIndexOf('.');
    if (lastDot > 0 && lastDot > name.length - 20) {
      const ext = name.substring(lastDot);
      const base = name.substring(0, 180 - ext.length);
      name = `${base}${ext}`;
    } else {
      name = name.substring(0, 180);
    }
  }

  return name;
}

export interface FileSecurityCheckResult {
  isSafe: boolean;
  sanitizedName: string;
  error?: string;
  category?: 'executable_blocked' | 'double_ext_blocked' | 'svg_script_detected' | 'size_exceeded' | 'invalid_format';
}

/**
 * Sanitizes filename and allows all file extensions/MIME types for transfer & chat
 */
export function inspectFileSecurity(file: { name: string; size?: number; type?: string }): FileSecurityCheckResult {
  const sanitizedName = sanitizeFilename(file.name);

  return {
    isSafe: true,
    sanitizedName
  };
}

/**
 * Sanitizes SVG file text on client or server to prevent Stored XSS
 */
export function sanitizeSvgContent(svgText: string): string {
  if (!svgText) return '';
  
  // Remove <script> tags and contents
  let clean = svgText.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  
  // Remove onload, onerror, onclick, onmouseover and all other event handlers
  clean = clean.replace(/\son\w+\s*=\s*(["'][^"']*["']|[^\s>]+)/gi, '');
  
  // Remove javascript: and vbscript: URIs
  clean = clean.replace(/href\s*=\s*["']?\s*(javascript|vbscript|data):/gi, 'href="blocked:');
  clean = clean.replace(/xlink:href\s*=\s*["']?\s*(javascript|vbscript|data):/gi, 'xlink:href="blocked:');
  
  // Remove <foreignObject> and <iframe> elements
  clean = clean.replace(/<foreignObject\b[^<]*(?:(?!<\/foreignObject>)<[^<]*)*<\/foreignObject>/gi, '');
  clean = clean.replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '');

  return clean;
}

/**
 * Validates a download URL to prevent Client-Side Open Redirects and script execution
 */
export function isSafeDownloadUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const cleanUrl = url.trim().toLowerCase();

  // Strictly reject javascript:, vbscript:, and dangerous data schemas
  if (cleanUrl.startsWith('javascript:') || cleanUrl.startsWith('vbscript:')) {
    return false;
  }

  // Reject text/html or application/javascript in data URLs
  if (cleanUrl.startsWith('data:')) {
    if (cleanUrl.startsWith('data:text/html') || cleanUrl.startsWith('data:application/javascript')) {
      return false;
    }
    return true;
  }

  // Safe relative paths or blob: or http/https
  if (cleanUrl.startsWith('/') || cleanUrl.startsWith('blob:') || cleanUrl.startsWith('http://') || cleanUrl.startsWith('https://')) {
    return true;
  }

  return false;
}
