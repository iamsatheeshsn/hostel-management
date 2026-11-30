import crypto from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

/**
 * Uploaded files (bills, photos) are stored in Vercel Blob when the project has a Blob store
 * (BLOB_READ_WRITE_TOKEN is set), otherwise in the private storage/uploads folder. The value saved
 * in the database is the Blob URL or the relative path; files are always served through the app's
 * signed-in routes, never linked directly.
 */
const USE_BLOB = !!process.env.BLOB_READ_WRITE_TOKEN;

// Vercel refuses requests over 4.5 MB, so stay a little under it there
export const MAX_UPLOAD_BYTES = (process.env.VERCEL ? 4 : 5) * 1024 * 1024;
const MAX_LABEL = `${MAX_UPLOAD_BYTES / 1024 / 1024} MB`;

// In snapshot mode (DATA_SNAPSHOT=1) new files go to the temp folder; the snapshot's own files are read from db/snapshot/uploads
const SNAPSHOT = process.env.DATA_SNAPSHOT === "1";
const ROOT = SNAPSHOT ? path.join(os.tmpdir(), "hms-uploads") : path.resolve(process.cwd(), process.env.UPLOAD_DIR || "./storage/uploads");
const SNAPSHOT_FILES = path.join(process.cwd(), "db", "snapshot", "uploads");

const SIGNATURES: { mime: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { mime: "image/jpeg", ext: "jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: "image/png", ext: "png", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: "image/webp", ext: "webp", test: (b) => b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" },
  { mime: "application/pdf", ext: "pdf", test: (b) => b.subarray(0, 5).toString() === "%PDF-" },
];

export class UploadError extends Error {}

const isUrl = (stored: string) => /^https:\/\//.test(stored);
/** Only files in our own Blob store are ever fetched. */
const isBlobUrl = (stored: string) => {
  try {
    return new URL(stored).hostname.endsWith(".blob.vercel-storage.com");
  } catch {
    return false;
  }
};

/** Validates a file by its content (not its name) and stores it under a random name. Returns what to save in the database. */
export async function saveUpload(file: File, folder: string, opts: { imagesOnly?: boolean } = {}) {
  if (file.size === 0) throw new UploadError("The file is empty.");
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError(`"${file.name}" is larger than ${MAX_LABEL}.`);
  const buf = Buffer.from(await file.arrayBuffer());
  const kind = SIGNATURES.find((s) => s.test(buf) && (!opts.imagesOnly || s.mime.startsWith("image/")));
  if (!kind) throw new UploadError(opts.imagesOnly ? `"${file.name}" must be a photo (JPG, PNG or WebP).` : `"${file.name}" must be a photo (JPG, PNG, WebP) or a PDF.`);
  const now = new Date();
  const rel = path.posix.join(folder, String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, "0"), `${crypto.randomUUID()}.${kind.ext}`);
  const originalName = file.name.slice(0, 200) || `file.${kind.ext}`;
  if (USE_BLOB) {
    const { put } = await import("@vercel/blob");
    const blob = await put(rel, buf, { access: "public", contentType: kind.mime, addRandomSuffix: false });
    return { path: blob.url, mime: kind.mime, size: buf.length, originalName };
  }
  const abs = path.join(ROOT, rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, buf);
  return { path: rel, mime: kind.mime, size: buf.length, originalName };
}

/** Removes a stored file; missing files are ignored. */
export async function deleteUpload(stored: string | null | undefined) {
  if (!stored) return;
  if (isUrl(stored)) {
    if (!USE_BLOB || !isBlobUrl(stored)) return;
    const { del } = await import("@vercel/blob");
    await del(stored).catch(() => {});
    return;
  }
  const abs = path.resolve(ROOT, stored);
  if (!abs.startsWith(ROOT + path.sep)) return;
  await unlink(abs).catch(() => {});
}

/** The uploaded files in a form field (ignores empty file inputs). */
export function formFiles(form: FormData, name: string): File[] {
  return form.getAll(name).filter((f): f is File => typeof f === "object" && f !== null && "size" in f && (f as File).size > 0);
}

export async function readUpload(stored: string) {
  if (isUrl(stored)) {
    if (!isBlobUrl(stored)) throw new UploadError("Invalid path");
    const res = await fetch(stored, { cache: "no-store" });
    if (!res.ok) throw new UploadError("File missing");
    return Buffer.from(await res.arrayBuffer());
  }
  const abs = path.resolve(ROOT, stored);
  if (!abs.startsWith(ROOT + path.sep)) throw new UploadError("Invalid path");
  if (SNAPSHOT) {
    const bundled = path.resolve(SNAPSHOT_FILES, stored);
    if (!bundled.startsWith(SNAPSHOT_FILES + path.sep)) throw new UploadError("Invalid path");
    return readFile(abs).catch(() => readFile(bundled));
  }
  return readFile(abs);
}
