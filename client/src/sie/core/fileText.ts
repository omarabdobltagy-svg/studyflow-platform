import type { ChatAttachmentMeta, ChatAttachmentPayload } from "./chatClient";

/**
 * A file the student attached, turned into something the model can read.
 *
 * Three kinds, three routes, and none of them adds a dependency:
 *   txt / md / csv — the text itself.
 *   docx           — a zip, opened with the browser's own inflater and read
 *                    out of word/document.xml.
 *   pdf            — the file itself, sent to the model as-is; it reads PDFs
 *                    natively, which is better than a text extraction that
 *                    loses the tables a study plan is usually made of.
 */

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_BYTES = 6 * 1024 * 1024;
const MAX_TEXT_CHARS = 60_000;

export interface ExtractedFile {
  meta: ChatAttachmentMeta;
  payload: ChatAttachmentPayload;
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

/* Formats a phone camera hands over by default but the model cannot read. They
   used to slip through as «صورة» and only fail after the send, when the answer
   came back «محتاج المساعد الأساسي». They are refused at the picker instead. */
const REFUSED_IMAGE_EXT = ["heic", "heif", "avif", "tif", "tiff", "bmp", "gif"];

export function attachmentKindOf(file: File): "text" | "pdf" | "doc" | "image" | "unknown" {
  const ext = extensionOf(file.name);
  if (REFUSED_IMAGE_EXT.includes(ext)) return "unknown";
  if (file.type.startsWith("image/") || ["png", "jpg", "jpeg", "webp"].includes(ext)) return "image";
  if (ext === "pdf" || file.type === "application/pdf") return "pdf";
  if (ext === "docx") return "doc";
  if (["txt", "md", "markdown", "csv", "json", "rtf"].includes(ext) || file.type.startsWith("text/")) return "text";
  return "unknown";
}

/** A docx is a zip; this reads its entries without a zip library. */
function findEndOfCentralDirectory(view: DataView, length: number): number {
  const floor = Math.max(0, length - 66_000);
  for (let offset = length - 22; offset >= floor; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) return offset;
  }
  return -1;
}

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

async function readZipEntry(buffer: ArrayBuffer, wanted: string): Promise<Uint8Array | null> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const eocd = findEndOfCentralDirectory(view, bytes.length);
  if (eocd < 0) return null;
  const count = view.getUint16(eocd + 10, true);
  let cursor = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > bytes.length || view.getUint32(cursor, true) !== 0x02014b50) return null;
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    if (name === wanted) {
      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const start = localOffset + 30 + localNameLength + localExtraLength;
      if (!compressedSize) return null;
      const raw = bytes.subarray(start, start + compressedSize);
      return method === 0 ? raw : inflateRaw(raw);
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_all, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_all, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, "&");
}

/** Word's XML, read as the paragraphs a person would see. */
export function documentXmlToText(xml: string): string {
  const paragraphs = xml.split(/<\/w:p>/);
  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    const withTabs = paragraph
      .replace(/<w:tab\/>/g, "\t")
      .replace(/<w:br\/>/g, "\n")
      .replace(/<\/w:tc>/g, "\t");
    const text = decodeEntities(withTabs.replace(/<[^>]+>/g, "")).replace(/[ \t]+$/gm, "");
    const trimmed = text.trim();
    if (trimmed) lines.push(trimmed);
  }
  return lines.join("\n");
}

async function fileToBase64(file: File): Promise<string> {
  const buffer = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < buffer.length; index += chunk) {
    binary += String.fromCharCode(...buffer.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export async function extractFile(file: File): Promise<ExtractedFile> {
  const ext = extensionOf(file.name);
  if (REFUSED_IMAGE_EXT.includes(ext)) {
    throw new Error(`صورة «${file.name}» بصيغة ${ext.toUpperCase()} والموديل مش بيقراها. حوّلها JPG أو PNG وابعتها تاني.`);
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`«${file.name}» أكبر من ١٠ ميجا. ابعته أصغر أو قسّمه.`);
  }
  const kind = attachmentKindOf(file);
  const meta = (payloadKind: "text" | "pdf" | "image", chars: number): ChatAttachmentMeta => ({
    name: file.name,
    kind: payloadKind,
    size: file.size,
    chars,
  });

  if (kind === "text") {
    const text = (await file.text()).slice(0, MAX_TEXT_CHARS);
    return {
      meta: meta("text", text.length),
      payload: { name: file.name, kind: "text", text },
    };
  }

  if (kind === "doc") {
    const entry = await readZipEntry(await file.arrayBuffer(), "word/document.xml");
    if (!entry) throw new Error(`«${file.name}» مش ملف Word مقروء. جرّب تحفظه .docx أو ابعته PDF.`);
    const text = documentXmlToText(new TextDecoder().decode(entry)).slice(0, MAX_TEXT_CHARS);
    if (!text.trim()) throw new Error(`«${file.name}» مفيهوش كلام مقروء (ممكن يكون صور).`);
    return {
      meta: meta("text", text.length),
      payload: { name: file.name, kind: "text", text },
    };
  }

  if (kind === "pdf") {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error(`الـPDF لازم يبقى أقل من ٦ ميجا عشان الموديل يقراه. «${file.name}» أكبر.`);
    }
    return {
      meta: meta("pdf", 0),
      payload: { name: file.name, kind: "pdf", dataBase64: await fileToBase64(file) },
    };
  }

  if (kind === "image") {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error(`الصورة «${file.name}» كبيرة — خليها أقل من ٦ ميجا.`);
    }
    const mimeType = file.type || (extensionOf(file.name) === "png" ? "image/png" : "image/jpeg");
    return {
      meta: meta("image", 0),
      payload: { name: file.name, kind: "image", dataBase64: await fileToBase64(file), mimeType },
    };
  }

  throw new Error(`نوع «${file.name}» مش مدعوم. المدعوم: PDF، Word (docx)، صور، وtxt.`);
}

export function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} كيلو`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} ميجا`;
}
