import { beforeEach, describe, expect, it, vi } from "vitest";

const memoryAssets = new Map<number, any>();
const memoryJobs = new Map<number, any>();
const memoryFiles = new Map<string, Buffer>();
let nextAssetId = 1;
let nextJobId = 1;

vi.mock("../db", () => ({
  createImageAsset: vi.fn(async (userId: number, input: any) => {
    const id = nextAssetId++;
    const record = { id, userId, ...input, createdAt: new Date() };
    memoryAssets.set(id, record);
    return record;
  }),
  getImageAssetForUser: vi.fn(async (userId: number, assetId: number) => {
    const found = memoryAssets.get(assetId);
    if (!found || found.userId !== userId) return null;
    return found;
  }),
  listImageAssets: vi.fn(async (userId: number, options: any = {}) => {
    return [...memoryAssets.values()].filter(
      a =>
        a.userId === userId &&
        (!options.kind || a.kind === options.kind) &&
        (!options.subjectId || a.subjectId === options.subjectId),
    );
  }),
  deleteImageAsset: vi.fn(async (userId: number, assetId: number) => {
    const found = memoryAssets.get(assetId);
    if (!found || found.userId !== userId) return null;
    memoryAssets.delete(assetId);
    return found;
  }),
  createImageJob: vi.fn(async (userId: number, input: any) => {
    const id = nextJobId++;
    const record = { id, userId, ...input, createdAt: new Date(), updatedAt: new Date() };
    memoryJobs.set(id, record);
    return record;
  }),
  updateImageJob: vi.fn(async (userId: number, jobId: number, patch: any) => {
    const found = memoryJobs.get(jobId);
    if (!found || found.userId !== userId) return null;
    const updated = { ...found, ...patch, updatedAt: new Date() };
    memoryJobs.set(jobId, updated);
    return updated;
  }),
  listImageJobs: vi.fn(async (userId: number) => {
    return [...memoryJobs.values()].filter(j => j.userId === userId);
  }),
  recordStudentActivityEvent: vi.fn(async () => 1),
}));

vi.mock("../storage", () => ({
  LOCAL_STORAGE_URL_PREFIX: "local://storage/",
  getStorageMode: vi.fn(() => "local_dev"),
  isLocalStorageFallbackEnabled: vi.fn(() => true),
  storagePut: vi.fn(async (relKey: string, data: Buffer | string) => {
    const key = `${relKey}_test`;
    const buf = typeof data === "string" ? Buffer.from(data, "utf8") : Buffer.from(data);
    memoryFiles.set(key, buf);
    return { key, url: `local://storage/${key}`, mode: "local_dev" as const };
  }),
  storageGetSignedUrl: vi.fn(async (key: string) => `local://storage/${key}`),
  readLocalStorageObject: vi.fn(async (urlOrKey: string) => {
    const key = urlOrKey.replace(/^local:\/\/storage\//, "");
    const buf = memoryFiles.get(key);
    if (!buf) throw new Error("ENOENT");
    return buf;
  }),
  storageDelete: vi.fn(async (key: string) => {
    memoryFiles.delete(key);
  }),
}));

import {
  buildArabicStudyDiagramSvg,
  createImageJob,
  decodeAndValidateImageUpload,
  deleteUserImageAsset,
  getImageAssetBinary,
  getImageProviderStatus,
  IMAGE_WORKSPACE_MAX_BYTES,
  uploadReferenceImage,
} from "./imageWorkspaceService";

function makeTinyPngBase64(width = 64, height = 32): string {
  const buf = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write("IHDR", 12, "ascii");
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf.toString("base64");
}

describe("imageWorkspaceService", () => {
  beforeEach(() => {
    memoryAssets.clear();
    memoryJobs.clear();
    memoryFiles.clear();
    nextAssetId = 1;
    nextJobId = 1;
    delete process.env.BUILT_IN_FORGE_API_URL;
    delete process.env.BUILT_IN_FORGE_API_KEY;
    delete process.env.STUDYFLOW_ALLOW_IMAGE_GENERATION;
  });

  it("validates PNG magic bytes and extracts dimensions", () => {
    const decoded = decodeAndValidateImageUpload(makeTinyPngBase64(120, 80), "image/png");
    expect(decoded.width).toBe(120);
    expect(decoded.height).toBe(80);
    expect(decoded.binary.byteLength).toBe(24);
  });

  it("rejects spoofed MIME bytes, oversized images, and scripted SVGs", () => {
    const fakePng = Buffer.from("not actually a png file", "utf8").toString("base64");
    expect(() => decodeAndValidateImageUpload(fakePng, "image/png")).toThrow(/PNG/);

    const oversized = Buffer.alloc(IMAGE_WORKSPACE_MAX_BYTES + 1, 0xff).toString("base64");
    expect(() => decodeAndValidateImageUpload(oversized, "image/jpeg")).toThrow(/8/);

    const xssSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', "utf8").toString("base64");
    expect(() => decodeAndValidateImageUpload(xssSvg, "image/svg+xml")).toThrow();

    expect(() => decodeAndValidateImageUpload(fakePng, "application/pdf")).toThrow();
  });

  it("generates a crisp dark Charcoal/Gold/Wine RTL Arabic SVG study diagram referencing real curriculum metadata", async () => {
    const built = buildArabicStudyDiagramSvg({
      prompt: "تلخيص درس العلم بين القانون والضمير في نقاط",
      subjectId: "ARB_G2_BAC",
      nodeId: "ARB_U1_L1",
      aspectRatio: "16:9",
    });

    expect(built.width).toBe(1280);
    expect(built.height).toBe(720);
    expect(built.svg).toContain('direction="rtl"');
    expect(built.svg).toContain("#D4AF37");
    expect(built.svg).toContain("#6B1D2F");
    expect(built.svg).toContain("اللغة العربية");

    const escaped = buildArabicStudyDiagramSvg({
      title: 'درس <خطير> & "تجربة"',
      prompt: "نقطة <واحدة> & أخرى",
    });
    expect(escaped.svg).not.toContain("<خطير>");
    expect(escaped.svg).toContain("&lt;خطير&gt;");

    const result = await createImageJob(42, {
      mode: "study_diagram",
      prompt: "خريطة مراجعة الوحدة الأولى",
      subjectId: "ARB_G2_BAC",
      nodeId: "ARB_U1_L1",
    });

    expect(result.job.status).toBe("completed");
    expect(result.job.providerId).toBe("deterministic_svg");
    expect(result.asset).not.toBeNull();
    expect(result.asset?.kind).toBe("study_diagram");
    expect(result.asset?.storageMode).toBe("inline_svg");

    const binary = await getImageAssetBinary(42, result.asset!.id);
    expect(binary?.mimeType).toBe("image/svg+xml");
    expect(binary?.buffer.toString("utf8")).toContain("<svg");

    // Foreign user gets null (maps to 404)
    const foreignBinary = await getImageAssetBinary(999, result.asset!.id);
    expect(foreignBinary).toBeNull();
  });

  it("blocks unconfigured raster generation jobs honestly without faking AI calls", async () => {
    const status = getImageProviderStatus();
    expect(status.studyDiagram.available).toBe(true);
    expect(status.studyDiagram.zeroCost).toBe(true);
    expect(status.rasterGeneration.available).toBe(false);
    expect(status.rasterGeneration.missingEnvVars).toContain("BUILT_IN_FORGE_API_URL");
    expect(status.rasterGeneration.setupDoc).toBe("API_KEYS_SETUP.md");

    const result = await createImageJob(10, {
      mode: "generate",
      prompt: "رسم توضيحي لمختبر كيمياء",
    });

    expect(result.asset).toBeNull();
    expect(result.job.status).toBe("blocked_missing_credentials");
    expect(result.job.failureReason).toContain("BUILT_IN_FORGE_API_URL");
    expect(result.job.failureReason).toContain("API_KEYS_SETUP.md");
  });

  it("uploads a validated reference image, retrieves its bytes for the owner only, and cleans up on delete", async () => {
    const uploaded = await uploadReferenceImage(7, {
      title: "ملخص البلاغة",
      fileName: "balagha.png",
      mimeType: "image/png",
      contentBase64: makeTinyPngBase64(100, 100),
      subjectId: "ARB_G2_BAC",
    });

    expect(uploaded.storageMode).toBe("local_dev");
    expect(uploaded.contentUrl).toBe(`/api/image-workspace/assets/${uploaded.id}/content`);

    const ownerBytes = await getImageAssetBinary(7, uploaded.id);
    expect(ownerBytes?.buffer.byteLength).toBe(24);
    expect(await getImageAssetBinary(8, uploaded.id)).toBeNull();

    await deleteUserImageAsset(7, uploaded.id);
    expect(await getImageAssetBinary(7, uploaded.id)).toBeNull();
    expect(memoryFiles.size).toBe(0);
  });
});
