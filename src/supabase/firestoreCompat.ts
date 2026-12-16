import type { SupabaseClient } from '@supabase/supabase-js';
import type { Firestore } from './client';

export type { Firestore };
export type DocumentData = Record<string, any>;

const TABLE_NAME = 'clsend_documents';

export class Timestamp {
  readonly seconds: number;
  readonly nanoseconds: number;

  constructor(seconds: number, nanoseconds: number = 0) {
    this.seconds = seconds;
    this.nanoseconds = nanoseconds;
  }

  toMillis(): number {
    return this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6);
  }

  toDate(): Date {
    return new Date(this.toMillis());
  }

  toISOString(): string {
    return this.toDate().toISOString();
  }

  static now(): Timestamp {
    return Timestamp.fromMillis(Date.now());
  }

  static fromDate(date: Date): Timestamp {
    return Timestamp.fromMillis(date.getTime());
  }

  static fromMillis(ms: number): Timestamp {
    const seconds = Math.floor(ms / 1000);
    const nanoseconds = (ms % 1000) * 1e6;
    return new Timestamp(seconds, nanoseconds);
  }
}

export class FieldValue {
  readonly _methodName: string;

  constructor(methodName: string) {
    this._methodName = methodName;
  }

  isEqual(other: FieldValue): boolean {
    return other instanceof FieldValue && other._methodName === this._methodName;
  }
}

export function serverTimestamp(): FieldValue {
  return new FieldValue('serverTimestamp');
}

export type WhereFilterOp =
  | '=='
  | '!='
  | '<'
  | '<='
  | '>'
  | '>='
  | 'in'
  | 'not-in'
  | 'array-contains'
  | 'array-contains-any';

export type OrderByDirection = 'asc' | 'desc';

export type QueryConstraint =
  | { type: 'where'; field: string; op: WhereFilterOp; value: any }
  | { type: 'orderBy'; field: string; direction: OrderByDirection }
  | { type: 'limit'; count: number }
  | { type: 'limitToLast'; count: number }
  | { type: 'startAfter'; values: any[] };

export interface DocumentReference<T = DocumentData> {
  readonly type: 'document';
  readonly firestore: Firestore;
  readonly id: string;
  readonly path: string;
  readonly parent: CollectionReference<T>;
}

export interface CollectionReference<T = DocumentData> {
  readonly type: 'collection';
  readonly firestore: Firestore;
  readonly id: string;
  readonly path: string;
  readonly parent: DocumentReference<DocumentData> | null;
}

export interface Query<T = DocumentData> {
  readonly type: 'query';
  readonly firestore: Firestore;
  readonly path: string;
  readonly isCollectionGroup: boolean;
  readonly constraints: QueryConstraint[];
}

export interface DocumentSnapshot<T = DocumentData> {
  readonly id: string;
  readonly ref: DocumentReference<T>;
  exists(): boolean;
  data(options?: { serverTimestamps?: 'estimate' | 'previous' | 'none' }): T | undefined;
}

export interface QueryDocumentSnapshot<T = DocumentData> extends DocumentSnapshot<T> {
  data(options?: { serverTimestamps?: 'estimate' | 'previous' | 'none' }): T;
}

export type DocumentChangeType = 'added' | 'modified' | 'removed';

export interface DocumentChange<T = DocumentData> {
  readonly type: DocumentChangeType;
  readonly doc: QueryDocumentSnapshot<T>;
  readonly oldIndex: number;
  readonly newIndex: number;
}

export interface QuerySnapshot<T = DocumentData> {
  readonly docs: QueryDocumentSnapshot<T>[];
  readonly size: number;
  readonly empty: boolean;
  forEach(callback: (result: QueryDocumentSnapshot<T>) => void): void;
  docChanges(options?: { includeMetadataChanges?: boolean }): DocumentChange<T>[];
}

interface RawDocumentRow {
  path: string;
  collection_path: string;
  doc_id: string;
  data: Record<string, any> | null;
  created_at?: string;
  updated_at?: string;
}

function normalizePath(segments: string[]): string {
  return segments
    .flatMap((seg) => String(seg || '').split('/'))
    .map((s) => s.trim())
    .filter(Boolean)
    .join('/');
}

function splitPath(fullPath: string): { collectionPath: string; docId: string } {
  const parts = fullPath.split('/').filter(Boolean);
  const docId = parts[parts.length - 1] || '';
  const colParts = parts.slice(0, -1);
  const collectionPath = colParts.join('/');
  return { collectionPath, docId };
}

function generateAutoId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  const arr = typeof crypto !== 'undefined' && crypto.getRandomValues
    ? crypto.getRandomValues(new Uint8Array(20))
    : Array.from({ length: 20 }, () => Math.floor(Math.random() * 256));
  for (let i = 0; i < 20; i++) {
    result += chars[arr[i] % chars.length];
  }
  return result;
}

function serializeValue(val: any): any {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (val instanceof FieldValue && val._methodName === 'serverTimestamp') {
    const ts = Timestamp.now();
    return {
      __clsendTs: true,
      seconds: ts.seconds,
      nanoseconds: ts.nanoseconds,
    };
  }
  if (val instanceof Timestamp) {
    return {
      __clsendTs: true,
      seconds: val.seconds,
      nanoseconds: val.nanoseconds,
    };
  }
  if (val instanceof Date) {
    const ts = Timestamp.fromDate(val);
    return {
      __clsendTs: true,
      seconds: ts.seconds,
      nanoseconds: ts.nanoseconds,
    };
  }
  if (Array.isArray(val)) {
    return val
      .filter((item) => item !== undefined)
      .map((item) => serializeValue(item));
  }
  if (typeof val === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        out[k] = serializeValue(v);
      }
    }
    return out;
  }
  return val;
}

function hydrateValue(val: any): any {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) {
    return val.map(hydrateValue);
  }
  if (typeof val === 'object') {
    if ((val.__clsendTs === true || val.__clsend_type === 'timestamp') && typeof val.seconds === 'number') {
      return new Timestamp(val.seconds, Number(val.nanoseconds || 0));
    }
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = hydrateValue(v);
    }
    return out;
  }
  return val;
}

function getNestedField(obj: any, fieldPath: string, docId?: string): any {
  if (fieldPath === '__name__') return docId;
  if (!obj || typeof obj !== 'object') return undefined;
  if (fieldPath in obj) return obj[fieldPath];
  const parts = fieldPath.split('.');
  let cur = obj;
  for (const part of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[part];
  }
  return cur;
}

function setNestedField(target: Record<string, any>, fieldPath: string, value: any): void {
  const parts = fieldPath.split('.');
  let cur = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    if (!cur[key] || typeof cur[key] !== 'object' || Array.isArray(cur[key])) {
      cur[key] = {};
    }
    cur = cur[key];
  }
  const last = parts[parts.length - 1];
  if (value === undefined) {
    delete cur[last];
  } else {
    cur[last] = value;
  }
}

function toComparableValue(val: any): any {
  if (val instanceof Timestamp) return val.toMillis();
  if (val instanceof Date) return val.getTime();
  if (val && typeof val === 'object' && typeof val.toMillis === 'function') {
    return val.toMillis();
  }
  if (val && typeof val === 'object' && typeof val.seconds === 'number') {
    return val.seconds * 1000;
  }
  return val;
}

function compareValues(a: any, b: any): number {
  const va = toComparableValue(a);
  const vb = toComparableValue(b);
  if (va === vb) return 0;
  if (va === undefined || va === null) return -1;
  if (vb === undefined || vb === null) return 1;
  if (typeof va === 'number' && typeof vb === 'number') return va - vb;
  return String(va).localeCompare(String(vb));
}

function matchesWhere(row: RawDocumentRow, data: Record<string, any>, constraint: Extract<QueryConstraint, { type: 'where' }>): boolean {
  const fieldVal = getNestedField(data, constraint.field, row.doc_id);
  const targetVal = constraint.value;
  switch (constraint.op) {
    case '==':
      return toComparableValue(fieldVal) === toComparableValue(targetVal);
    case '!=':
      return toComparableValue(fieldVal) !== toComparableValue(targetVal);
    case '<':
      return fieldVal !== undefined && fieldVal !== null && compareValues(fieldVal, targetVal) < 0;
    case '<=':
      return fieldVal !== undefined && fieldVal !== null && compareValues(fieldVal, targetVal) <= 0;
    case '>':
      return fieldVal !== undefined && fieldVal !== null && compareValues(fieldVal, targetVal) > 0;
    case '>=':
      return fieldVal !== undefined && fieldVal !== null && compareValues(fieldVal, targetVal) >= 0;
    case 'in':
      return Array.isArray(targetVal) && targetVal.some((v) => toComparableValue(v) === toComparableValue(fieldVal));
    case 'not-in':
      return Array.isArray(targetVal) && !targetVal.some((v) => toComparableValue(v) === toComparableValue(fieldVal));
    case 'array-contains':
      return Array.isArray(fieldVal) && fieldVal.some((v) => toComparableValue(v) === toComparableValue(targetVal));
    case 'array-contains-any':
      return (
        Array.isArray(fieldVal) &&
        Array.isArray(targetVal) &&
        fieldVal.some((v) => targetVal.some((tv) => toComparableValue(v) === toComparableValue(tv)))
      );
    default:
      return true;
  }
}

export function collection<T = DocumentData>(
  parent: Firestore | DocumentReference<DocumentData>,
  ...pathSegments: string[]
): CollectionReference<T> {
  const isDb = (parent as Firestore).__kind === 'supabase_firestore_compat';
  const firestore = isDb ? (parent as Firestore) : (parent as DocumentReference<DocumentData>).firestore;
  const basePath = isDb ? '' : (parent as DocumentReference<DocumentData>).path;
  const fullPath = normalizePath([basePath, ...pathSegments]);
  const parts = fullPath.split('/').filter(Boolean);
  const id = parts[parts.length - 1] || '';
  const parentDocPath = parts.length > 1 ? parts.slice(0, -1).join('/') : null;

  return {
    type: 'collection',
    firestore,
    id,
    path: fullPath,
    parent: parentDocPath ? doc(firestore, parentDocPath) : null,
  };
}

export function collectionGroup<T = DocumentData>(
  firestore: Firestore,
  collectionId: string
): Query<T> {
  return {
    type: 'query',
    firestore,
    path: normalizePath([collectionId]),
    isCollectionGroup: true,
    constraints: [],
  };
}

export function doc<T = DocumentData>(
  parent: Firestore | CollectionReference<T> | DocumentReference<T>,
  ...pathSegments: string[]
): DocumentReference<T> {
  const isDb = (parent as Firestore).__kind === 'supabase_firestore_compat';
  const firestore = isDb
    ? (parent as Firestore)
    : (parent as CollectionReference<T> | DocumentReference<T>).firestore;

  if (!isDb && (parent as CollectionReference<T>).type === 'collection' && pathSegments.length === 0) {
    const colRef = parent as CollectionReference<T>;
    const autoId = generateAutoId();
    const fullPath = normalizePath([colRef.path, autoId]);
    return {
      type: 'document',
      firestore,
      id: autoId,
      path: fullPath,
      parent: colRef,
    };
  }

  const basePath = isDb ? '' : (parent as CollectionReference<T> | DocumentReference<T>).path;
  const fullPath = normalizePath([basePath, ...pathSegments]);
  const split = splitPath(fullPath);
  const colRef = collection<T>(firestore, split.collectionPath);

  return {
    type: 'document',
    firestore,
    id: split.docId,
    path: fullPath,
    parent: colRef,
  };
}

export function where(fieldPath: string, opStr: WhereFilterOp, value: any): QueryConstraint {
  return { type: 'where', field: fieldPath, op: opStr, value };
}

export function orderBy(fieldPath: string, directionStr: OrderByDirection = 'asc'): QueryConstraint {
  return { type: 'orderBy', field: fieldPath, direction: directionStr };
}

export function limit(limitCount: number): QueryConstraint {
  return { type: 'limit', count: limitCount };
}

export function limitToLast(limitCount: number): QueryConstraint {
  return { type: 'limitToLast', count: limitCount };
}

export function startAfter(...docOrFieldValues: any[]): QueryConstraint {
  return { type: 'startAfter', values: docOrFieldValues };
}

export function query<T = DocumentData>(
  target: CollectionReference<T> | Query<T>,
  ...constraints: QueryConstraint[]
): Query<T> {
  const baseConstraints = target.type === 'query' ? target.constraints : [];
  return {
    type: 'query',
    firestore: target.firestore,
    path: target.path,
    isCollectionGroup: target.type === 'query' ? target.isCollectionGroup : false,
    constraints: [...baseConstraints, ...constraints],
  };
}

function makeDocSnapshot<T = DocumentData>(
  firestore: Firestore,
  docPath: string,
  rawData: Record<string, any> | null
): DocumentSnapshot<T> {
  const ref = doc<T>(firestore, docPath);
  const hydrated = rawData ? (hydrateValue(rawData) as T) : undefined;
  return {
    id: ref.id,
    ref,
    exists: () => rawData !== null && rawData !== undefined,
    data: () => hydrated,
  };
}

function makeQueryDocSnapshot<T = DocumentData>(
  firestore: Firestore,
  row: RawDocumentRow
): QueryDocumentSnapshot<T> {
  const ref = doc<T>(firestore, row.path);
  const hydrated = hydrateValue(row.data || {}) as T;
  return {
    id: row.doc_id,
    ref,
    exists: () => true,
    data: () => hydrated,
  };
}

function requireClient(firestore: Firestore): SupabaseClient {
  if (!firestore.client) {
    throw new Error('Chưa cấu hình VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY. Hãy thêm vào biến môi trường và chạy supabase_schema.sql trong Supabase SQL Editor.');
  }
  return firestore.client;
}

function applyQueryConstraints<T = DocumentData>(
  firestore: Firestore,
  rows: RawDocumentRow[],
  constraints: QueryConstraint[]
): QueryDocumentSnapshot<T>[] {
  const whereConstraints = constraints.filter(
    (c): c is Extract<QueryConstraint, { type: 'where' }> => c.type === 'where'
  );
  const orderConstraints = constraints.filter(
    (c): c is Extract<QueryConstraint, { type: 'orderBy' }> => c.type === 'orderBy'
  );
  const startAfterConstraint = constraints.find(
    (c): c is Extract<QueryConstraint, { type: 'startAfter' }> => c.type === 'startAfter'
  );
  const limitConstraint = constraints.find(
    (c): c is Extract<QueryConstraint, { type: 'limit' }> => c.type === 'limit'
  );
  const limitToLastConstraint = constraints.find(
    (c): c is Extract<QueryConstraint, { type: 'limitToLast' }> => c.type === 'limitToLast'
  );

  let docs = rows
    .map((row) => ({
      row,
      data: hydrateValue(row.data || {}) as Record<string, any>,
    }))
    .filter(({ row, data }) => whereConstraints.every((wc) => matchesWhere(row, data, wc)));

  if (orderConstraints.length > 0) {
    docs.sort((a, b) => {
      for (const oc of orderConstraints) {
        const va = getNestedField(a.data, oc.field, a.row.doc_id);
        const vb = getNestedField(b.data, oc.field, b.row.doc_id);
        const cmp = compareValues(va, vb);
        if (cmp !== 0) {
          return oc.direction === 'desc' ? -cmp : cmp;
        }
      }
      return a.row.doc_id.localeCompare(b.row.doc_id);
    });
  }

  if (startAfterConstraint && startAfterConstraint.values.length > 0) {
    const cursorArg = startAfterConstraint.values[0];
    if (cursorArg && typeof cursorArg === 'object' && 'id' in cursorArg && typeof cursorArg.data === 'function') {
      const idx = docs.findIndex((d) => d.row.doc_id === cursorArg.id || d.row.path === cursorArg.ref?.path);
      if (idx !== -1) {
        docs = docs.slice(idx + 1);
      } else if (orderConstraints.length > 0) {
        const cursorData = cursorArg.data() || {};
        docs = docs.filter((d) => {
          for (const oc of orderConstraints) {
            const va = getNestedField(d.data, oc.field, d.row.doc_id);
            const vc = getNestedField(cursorData, oc.field, cursorArg.id);
            const cmp = compareValues(va, vc);
            if (cmp !== 0) {
              return oc.direction === 'desc' ? cmp < 0 : cmp > 0;
            }
          }
          return false;
        });
      }
    } else if (orderConstraints.length > 0) {
      const oc = orderConstraints[0];
      const cursorVal = cursorArg;
      docs = docs.filter((d) => {
        const va = getNestedField(d.data, oc.field, d.row.doc_id);
        const cmp = compareValues(va, cursorVal);
        return oc.direction === 'desc' ? cmp < 0 : cmp > 0;
      });
    }
  }

  if (limitConstraint && limitConstraint.count >= 0) {
    docs = docs.slice(0, limitConstraint.count);
  } else if (limitToLastConstraint && limitToLastConstraint.count >= 0) {
    docs = docs.slice(-limitToLastConstraint.count);
  }

  return docs.map(({ row }) => makeQueryDocSnapshot<T>(firestore, row));
}

async function fetchCollectionRows(
  firestore: Firestore,
  targetPath: string,
  isCollectionGroup: boolean,
  constraints: QueryConstraint[]
): Promise<RawDocumentRow[]> {
  const client = requireClient(firestore);
  let q = client.from(TABLE_NAME).select('path, collection_path, doc_id, data, created_at, updated_at');

  if (isCollectionGroup) {
    q = q.or(`collection_path.eq.${targetPath},collection_path.like.%/${targetPath}`);
  } else {
    q = q.eq('collection_path', targetPath);
  }

  // Push simple equality filters to Postgres JSONB when safe (top-level non-__name__ primitive values)
  for (const c of constraints) {
    if (c.type === 'where' && c.op === '==' && c.field !== '__name__' && !c.field.includes('.')) {
      if (typeof c.value === 'string' || typeof c.value === 'number' || typeof c.value === 'boolean') {
        q = q.contains('data', { [c.field]: c.value });
      }
    }
  }

  const { data, error } = await q.limit(2000);
  if (error) {
    throw new Error(error.message || 'Supabase query failed');
  }
  return (data || []) as RawDocumentRow[];
}

export async function getDoc<T = DocumentData>(
  docRef: DocumentReference<T>
): Promise<DocumentSnapshot<T>> {
  const client = requireClient(docRef.firestore);
  const { data, error } = await client
    .from(TABLE_NAME)
    .select('path, collection_path, doc_id, data')
    .eq('path', docRef.path)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || 'Supabase getDoc failed');
  }
  const row = data as RawDocumentRow | null;
  return makeDocSnapshot<T>(docRef.firestore, docRef.path, row ? row.data : null);
}

export async function getDocFromServer<T = DocumentData>(
  docRef: DocumentReference<T>
): Promise<DocumentSnapshot<T>> {
  return getDoc(docRef);
}

function buildQuerySnapshot<T = DocumentData>(
  docs: QueryDocumentSnapshot<T>[],
  changes?: DocumentChange<T>[]
): QuerySnapshot<T> {
  const computedChanges: DocumentChange<T>[] =
    changes ||
    docs.map((d, idx) => ({
      type: 'added' as const,
      doc: d,
      oldIndex: -1,
      newIndex: idx,
    }));

  return {
    docs,
    size: docs.length,
    empty: docs.length === 0,
    forEach: (cb) => docs.forEach(cb),
    docChanges: () => computedChanges,
  };
}

export async function getDocs<T = DocumentData>(
  target: CollectionReference<T> | Query<T>
): Promise<QuerySnapshot<T>> {
  const constraints = target.type === 'query' ? target.constraints : [];
  const isGroup = target.type === 'query' ? target.isCollectionGroup : false;
  const rows = await fetchCollectionRows(target.firestore, target.path, isGroup, constraints);
  const docs = applyQueryConstraints<T>(target.firestore, rows, constraints);

  return buildQuerySnapshot<T>(docs);
}

export async function getDocsFromServer<T = DocumentData>(
  target: CollectionReference<T> | Query<T>
): Promise<QuerySnapshot<T>> {
  return getDocs(target);
}

export async function setDoc<T = DocumentData>(
  docRef: DocumentReference<T>,
  data: Partial<T> | DocumentData,
  options?: { merge?: boolean; mergeFields?: string[] }
): Promise<void> {
  const client = requireClient(docRef.firestore);
  const split = splitPath(docRef.path);
  let finalData = serializeValue(data) as Record<string, any>;

  if (options?.merge || options?.mergeFields) {
    const existing = await getDoc(docRef);
    const prev = existing.exists() ? serializeValue(existing.data() || {}) : {};
    finalData = { ...prev, ...finalData };
  }

  const { error } = await client.from(TABLE_NAME).upsert(
    {
      path: docRef.path,
      collection_path: split.collectionPath,
      doc_id: split.docId,
      data: finalData,
    },
    { onConflict: 'path' }
  );

  if (error) {
    throw new Error(error.message || 'Supabase setDoc failed');
  }
}

export async function updateDoc<T = DocumentData>(
  docRef: DocumentReference<T>,
  data: DocumentData
): Promise<void> {
  const client = requireClient(docRef.firestore);
  const split = splitPath(docRef.path);
  const existing = await getDoc(docRef);
  const merged = existing.exists() ? (serializeValue(existing.data() || {}) as Record<string, any>) : {};
  const serializedPatch = serializeValue(data) as Record<string, any>;

  for (const [key, val] of Object.entries(serializedPatch)) {
    if (key.includes('.')) {
      setNestedField(merged, key, val);
    } else {
      merged[key] = val;
    }
  }

  const { error } = await client.from(TABLE_NAME).upsert(
    {
      path: docRef.path,
      collection_path: split.collectionPath,
      doc_id: split.docId,
      data: merged,
    },
    { onConflict: 'path' }
  );

  if (error) {
    throw new Error(error.message || 'Supabase updateDoc failed');
  }
}

export async function addDoc<T = DocumentData>(
  colRef: CollectionReference<T>,
  data: T | DocumentData
): Promise<DocumentReference<T>> {
  const newDocRef = doc<T>(colRef);
  await setDoc(newDocRef, data);
  return newDocRef;
}

export async function deleteDoc<T = DocumentData>(docRef: DocumentReference<T>): Promise<void> {
  const client = requireClient(docRef.firestore);
  const { error } = await client.from(TABLE_NAME).delete().eq('path', docRef.path);
  if (error) {
    throw new Error(error.message || 'Supabase deleteDoc failed');
  }
}

export interface WriteBatch {
  set<T = DocumentData>(
    docRef: DocumentReference<T>,
    data: Partial<T> | DocumentData,
    options?: { merge?: boolean; mergeFields?: string[] }
  ): WriteBatch;
  update<T = DocumentData>(docRef: DocumentReference<T>, data: DocumentData): WriteBatch;
  delete<T = DocumentData>(docRef: DocumentReference<T>): WriteBatch;
  commit(): Promise<void>;
}

export function writeBatch(_firestore: Firestore): WriteBatch {
  const ops: Array<() => Promise<void>> = [];
  const batch: WriteBatch = {
    set(docRef, data, options) {
      ops.push(() => setDoc(docRef, data, options));
      return batch;
    },
    update(docRef, data) {
      ops.push(() => updateDoc(docRef, data));
      return batch;
    },
    delete(docRef) {
      ops.push(() => deleteDoc(docRef));
      return batch;
    },
    async commit() {
      for (const op of ops) {
        await op();
      }
    },
  };
  return batch;
}

let channelCounter = 0;

export function onSnapshot<T = DocumentData>(
  target: DocumentReference<T>,
  onNext: (snapshot: DocumentSnapshot<T>) => void,
  onError?: (error: Error) => void
): () => void;
export function onSnapshot<T = DocumentData>(
  target: CollectionReference<T> | Query<T>,
  onNext: (snapshot: QuerySnapshot<T>) => void,
  onError?: (error: Error) => void
): () => void;
export function onSnapshot<T = DocumentData>(
  target: DocumentReference<T> | CollectionReference<T> | Query<T>,
  onNext: (snapshot: any) => void,
  onError?: (error: Error) => void
): () => void {
  let active = true;
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;
  let fallbackPollTimer: ReturnType<typeof setInterval> | null = null;
  let prevDocsMap = new Map<string, { doc: QueryDocumentSnapshot<T>; serialized: string; index: number }>();
  let hasInitialEmit = false;

  const emitSnapshot = async () => {
    if (!active) return;
    try {
      if (target.type === 'document') {
        const snap = await getDoc(target);
        if (active) onNext(snap);
      } else {
        const rawSnap = await getDocs(target);
        if (!active) return;

        const nextDocsMap = new Map<string, { doc: QueryDocumentSnapshot<T>; serialized: string; index: number }>();
        const changes: DocumentChange<T>[] = [];

        rawSnap.docs.forEach((docSnap, newIndex) => {
          const serialized = JSON.stringify(serializeValue(docSnap.data()));
          nextDocsMap.set(docSnap.id, { doc: docSnap, serialized, index: newIndex });

          if (!hasInitialEmit) {
            changes.push({ type: 'added', doc: docSnap, oldIndex: -1, newIndex });
          } else {
            const prev = prevDocsMap.get(docSnap.id);
            if (!prev) {
              changes.push({ type: 'added', doc: docSnap, oldIndex: -1, newIndex });
            } else if (prev.serialized !== serialized) {
              changes.push({ type: 'modified', doc: docSnap, oldIndex: prev.index, newIndex });
            }
          }
        });

        if (hasInitialEmit) {
          prevDocsMap.forEach((prev, id) => {
            if (!nextDocsMap.has(id)) {
              changes.push({ type: 'removed', doc: prev.doc, oldIndex: prev.index, newIndex: -1 });
            }
          });
        }

        prevDocsMap = nextDocsMap;
        hasInitialEmit = true;
        onNext(buildQuerySnapshot<T>(rawSnap.docs, changes));
      }
    } catch (err: any) {
      if (active && onError) {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  };

  const scheduleEmit = () => {
    if (!active) return;
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      emitSnapshot();
    }, 60);
  };

  void emitSnapshot();

  const client = target.firestore.client;
  if (!client) {
    return () => {
      active = false;
      if (refreshTimer) clearTimeout(refreshTimer);
    };
  }

  const channelName = `clsend_sub_${++channelCounter}_${Date.now()}`;
  const filter =
    target.type === 'document'
      ? `path=eq.${target.path}`
      : target.type === 'query' && target.isCollectionGroup
      ? undefined
      : `collection_path=eq.${target.path}`;

  const channel = client
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: TABLE_NAME,
        ...(filter ? { filter } : {}),
      },
      () => {
        scheduleEmit();
      }
    )
    .subscribe();

  // Safety fallback poll in case Realtime websocket drops behind restrictive proxies
  fallbackPollTimer = setInterval(() => {
    if (active) {
      void emitSnapshot();
    }
  }, 15000);

  return () => {
    active = false;
    if (refreshTimer) clearTimeout(refreshTimer);
    if (fallbackPollTimer) clearInterval(fallbackPollTimer);
    try {
      void client.removeChannel(channel);
    } catch {
      // Ignore cleanup error
    }
  };
}
