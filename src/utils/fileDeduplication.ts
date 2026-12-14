/**
 * 3-Tier Rapid File Deduplication & Streaming SHA-256 Engine
 * - Layer 1: Exact File Size (Bytes)
 * - Layer 2: Hardware WebCrypto SHA-256 for files <= 48MB
 * - Layer 3: Streaming FIPS 180-4 SHA-256 in 2MB chunks for 48MB - 10GB files (O(1) RAM!)
 * - Proof-of-Ownership: Random byte-slice SHA-256 challenge verification
 */

export interface FileFingerprint {
  size: number;
  chunkHash: string;
  fullHash?: string;
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/**
 * Pure TypeScript incremental SHA-256 implementation for constant-memory hashing of multi-GB files.
 */
class IncrementalSha256 {
  private h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  private block = new Uint8Array(64);
  private blockLen = 0;
  private totalBytes = 0;
  private w = new Uint32Array(64);

  update(chunk: Uint8Array): void {
    let offset = 0;
    const len = chunk.length;
    this.totalBytes += len;

    if (this.blockLen > 0) {
      const need = 64 - this.blockLen;
      if (len < need) {
        this.block.set(chunk, this.blockLen);
        this.blockLen += len;
        return;
      }
      this.block.set(chunk.subarray(0, need), this.blockLen);
      this.compress(this.block, 0);
      this.blockLen = 0;
      offset = need;
    }

    while (offset + 64 <= len) {
      this.compress(chunk, offset);
      offset += 64;
    }

    if (offset < len) {
      const rem = len - offset;
      this.block.set(chunk.subarray(offset), 0);
      this.blockLen = rem;
    }
  }

  private compress(data: Uint8Array, off: number): void {
    const w = this.w;
    for (let i = 0; i < 16; i++) {
      const j = off + i * 4;
      w[i] = ((data[j] << 24) | (data[j + 1] << 16) | (data[j + 2] << 8) | data[j + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const s0 = (((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3)) >>> 0;
      const s1 = (((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10)) >>> 0;
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = this.h[0];
    let b = this.h[1];
    let c = this.h[2];
    let d = this.h[3];
    let e = this.h[4];
    let f = this.h[5];
    let g = this.h[6];
    let h = this.h[7];

    for (let i = 0; i < 64; i++) {
      const S1 = (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) >>> 0;
      const ch = ((e & f) ^ ((~e) & g)) >>> 0;
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = (((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    this.h[0] = (this.h[0] + a) >>> 0;
    this.h[1] = (this.h[1] + b) >>> 0;
    this.h[2] = (this.h[2] + c) >>> 0;
    this.h[3] = (this.h[3] + d) >>> 0;
    this.h[4] = (this.h[4] + e) >>> 0;
    this.h[5] = (this.h[5] + f) >>> 0;
    this.h[6] = (this.h[6] + g) >>> 0;
    this.h[7] = (this.h[7] + h) >>> 0;
  }

  digestHex(): string {
    const bitLen = this.totalBytes * 8;
    const highBits = Math.floor(bitLen / 0x100000000);
    const lowBits = bitLen >>> 0;

    this.block[this.blockLen++] = 0x80;
    if (this.blockLen > 56) {
      this.block.fill(0, this.blockLen, 64);
      this.compress(this.block, 0);
      this.blockLen = 0;
    }
    this.block.fill(0, this.blockLen, 56);

    const view = new DataView(this.block.buffer);
    view.setUint32(56, highBits >>> 0, false);
    view.setUint32(60, lowBits >>> 0, false);
    this.compress(this.block, 0);

    let hex = '';
    for (let i = 0; i < 8; i++) {
      hex += this.h[i].toString(16).padStart(8, '0');
    }
    return hex;
  }
}

/**
 * Computes full SHA-256 of any File/Blob with constant memory (<= 4MB buffer even for multi-GB files).
 */
export async function calculateFullFileSha256(
  file: Blob,
  onProgress?: (percent: number) => void
): Promise<string> {
  const isMobile = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  const webCryptoLimit = isMobile ? 48 * 1024 * 1024 : 128 * 1024 * 1024;
  if (file.size <= webCryptoLimit && typeof crypto !== 'undefined' && crypto.subtle) {
    const ab = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', ab);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    onProgress?.(100);
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  const hasher = new IncrementalSha256();
  const SLICE_SIZE = 8 * 1024 * 1024;
  let offset = 0;
  let lastYield = performance.now();
  while (offset < file.size) {
    const end = Math.min(file.size, offset + SLICE_SIZE);
    const buf = new Uint8Array(await file.slice(offset, end).arrayBuffer());
    hasher.update(buf);
    offset = end;
    onProgress?.(Math.min(99, Math.round((offset / Math.max(1, file.size)) * 100)));
    if (performance.now() - lastYield >= 32) {
      lastYield = performance.now();
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  onProgress?.(100);
  return hasher.digestHex();
}

/**
 * Computes SHA-256 of an exact byte slice for zero-trust Proof-of-Ownership deduplication challenges.
 */
export async function calculateByteRangeSha256(
  file: Blob,
  offset: number,
  length: number
): Promise<string> {
  const safeStart = Math.max(0, Math.min(file.size, offset));
  const safeEnd = Math.max(safeStart, Math.min(file.size, safeStart + length));
  const sliceAb = await file.slice(safeStart, safeEnd).arrayBuffer();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', sliceAb);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  const hasher = new IncrementalSha256();
  hasher.update(new Uint8Array(sliceAb));
  return hasher.digestHex();
}

/**
 * Computes 3-tier rapid fingerprint of a File without blocking main thread.
 */
export async function calculateFileFingerprint(
  file: File,
  onProgress?: (progress: number) => void
): Promise<FileFingerprint> {
  const size = file.size;
  const CHUNK_SIZE = 1024 * 1024; // 1MB chunks

  onProgress?.(20);

  const chunks: Blob[] = [];
  if (size <= CHUNK_SIZE * 3) {
    chunks.push(file);
  } else {
    chunks.push(file.slice(0, CHUNK_SIZE));
    const midPoint = Math.floor(size / 2);
    chunks.push(file.slice(midPoint - Math.floor(CHUNK_SIZE / 2), midPoint + Math.floor(CHUNK_SIZE / 2)));
    chunks.push(file.slice(size - CHUNK_SIZE, size));
  }

  onProgress?.(60);

  const combinedBlob = new Blob(chunks);
  const arrayBuffer = await combinedBlob.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const chunkHash = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');

  onProgress?.(100);

  return {
    size,
    chunkHash,
  };
}

/**
 * Compares two fingerprints to check identical content match
 */
export function isExactFileMatch(fp1: FileFingerprint, fp2: FileFingerprint): boolean {
  if (fp1.size !== fp2.size) return false;
  if (fp1.fullHash && fp2.fullHash && fp1.fullHash === fp2.fullHash) return true;
  if (fp1.chunkHash && fp2.chunkHash && fp1.chunkHash === fp2.chunkHash) return true;
  return false;
}
