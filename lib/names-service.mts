type Identity = { email: string } | null;
type Store = Pick<D1Database, "prepare" | "batch">;
type Override = { name: string | null; version: number };
type Row = Override & { key: string };
const bodyLimit = 4096;

export function jsonResult(data: unknown, status = 200) {
  return Response.json(data, {status, headers: {"Cache-Control":"no-store"}});
}

export function isOwner(user: Identity, owner: string | undefined) {
  return Boolean(user && owner?.trim() && user.email.trim().toLowerCase() === owner.trim().toLowerCase());
}

function unavailable() {
  return jsonResult({error:"storage_unavailable"}, 503);
}

const selectNames = "SELECT key, name, version FROM name_overrides";

function snapshot(rows: Row[]) {
  const overrides: Record<string, Override> = Object.create(null);
  let revision = 0;
  for (const {key, name, version} of rows) {
    overrides[key] = {name, version};
    revision += version;
  }
  return {revision, overrides};
}

export async function readNames(db: Store | undefined) {
  if (!db) return unavailable();
  try {
    const {results} = await db.prepare(selectNames).all<Row>();
    return jsonResult(snapshot(results));
  } catch {
    return unavailable();
  }
}
async function readEdit(request: Request): Promise<unknown> {
  if (Number(request.headers.get("content-length")) > bodyLimit) throw new RangeError();
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError();
  const buffer = new Uint8Array(bodyLimit);
  let size = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      if (size + value.length > bodyLimit) {
        void reader.cancel().catch(() => {});
        throw new RangeError();
      }
      buffer.set(value, size);
      size += value.length;
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(new TextDecoder("utf-8", {fatal:true}).decode(buffer.subarray(0, size)));
}

export async function writeName(request: Request, user: Identity, owner: string | undefined,
  knownKeys: ReadonlySet<string>, db: Store | undefined) {
  if (!user) return jsonResult({error:"sign_in_required"}, 401);
  if (!isOwner(user, owner)) return jsonResult({error:"owner_required"}, 403);
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return jsonResult({error:"invalid_origin"}, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return jsonResult({error:"json_required"}, 415);
  }
  let edit: unknown;
  try {
    edit = await readEdit(request);
  } catch (err) {
    return err instanceof RangeError ? jsonResult({error:"body_too_large"}, 413) : jsonResult({error:"invalid_json"}, 400);
  }
  if (!edit || typeof edit !== "object") return jsonResult({error:"invalid_edit"}, 400);
  const {key, name, expectedVersion} = edit as Record<string, unknown>;
  if (typeof key !== "string" || !knownKeys.has(key)) return jsonResult({error:"unknown_key"}, 400);
  if (typeof expectedVersion !== "number" || !Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
    return jsonResult({error:"invalid_version"}, 400);
  }
  // Reject control characters even when trimming would remove them.
  if (name !== null && (typeof name !== "string" || /[\u0000-\u001f\u007f-\u009f]/u.test(name)
    || !name.trim() || Array.from(name.trim()).length > 120)) {
    return jsonResult({error:"invalid_name"}, 400);
  }
  const value = name === null ? null : name.trim();
  if (!db) return unavailable();
  try {
    const statement = expectedVersion === 0
      ? db.prepare("INSERT INTO name_overrides (key, name, version) VALUES (?, ?, 1) ON CONFLICT(key) DO NOTHING").bind(key, value)
      : db.prepare("UPDATE name_overrides SET name = ?, version = version + 1 WHERE key = ? AND version = ?").bind(value, key, expectedVersion);
    const [change, rows] = await db.batch<Row>([statement, db.prepare(selectNames)]);
    const latest = snapshot(rows.results);
    if (!change.meta.changes) {
      return jsonResult({error:"version_conflict", current:latest.overrides[key] ?? null}, 409);
    }
    return jsonResult(latest);
  } catch {
    return unavailable();
  }
}

