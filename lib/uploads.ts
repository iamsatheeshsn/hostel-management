import crypto from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const ROOT = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "./storage/uploads");

const SIGNATURES: { mime: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { mime: "image/jpeg", ext: "jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: "image/png", ext: "png", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: "image/webp", ext: "webp", test: (b) => b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" },
  { mime: "application/pdf", ext: "pdf", test: (b) => b.subarray(0, 5).toString() === "%PDF-" },
];

export class UploadError extends Error {}

/** Validates a file by its content (not its name) and stores it under a random name. Returns the relative path. */
export async function saveUpload(file: File, folder: string, opts: { imagesOnly?: boolean } = {}) {
  if (file.size === 0) throw new UploadError("The file is empty.");
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError(`"${file.name}" is larger than 5 MB.`);
  const buf = Buffer.from(await file.arrayBuffer());
  const kind = SIGNATURES.find((s) => s.test(buf) && (!opts.imagesOnly || s.mime.startsWith("image/")));
  if (!kind) throw new UploadError(opts.imagesOnly ? `"${file.name}" must be a photo (JPG, PNG or WebP).` : `"${file.name}" must be a photo (JPG, PNG, WebP) or a PDF.`);
  const now = new Date();
  const rel = path.posix.join(folder, String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, "0"), `${crypto.randomUUID()}.${kind.ext}`);
  const abs = path.join(ROOT, rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, buf);
  return { path: rel, mime: kind.mime, size: buf.length, originalName: file.name.slice(0, 200) || `bill.${kind.ext}` };
}

/** Removes a stored file; missing files are ignored. */
export async function deleteUpload(rel: string | null | undefined) {
  if (!rel) return;
  const abs = path.resolve(ROOT, rel);
  if (!abs.startsWith(ROOT + path.sep)) return;
  await unlink(abs).catch(() => {});
}

/** The uploaded files in a form field (ignores empty file inputs). */
export function formFiles(form: FormData, name: string): File[] {
  return form.getAll(name).filter((f): f is File => typeof f === "object" && f !== null && "size" in f && (f as File).size > 0);
}

export async function readUpload(rel: string) {
  const abs = path.resolve(ROOT, rel);
  if (!abs.startsWith(ROOT + path.sep)) throw new UploadError("Invalid path");
  return readFile(abs);
}
