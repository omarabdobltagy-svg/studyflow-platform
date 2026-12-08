import {
  getSIECheckpointChoices,
  getSIESubject,
  type SIECheckpointChoice,
} from "../../shared/sie-catalog";
import { ENV } from "../_core/env";
import {
  createImageAsset,
  createImageJob as createImageJobRecord,
  deleteImageAsset,
  getImageAssetForUser,
  listImageAssets,
  listImageJobs,
  recordStudentActivityEvent,
  updateImageJob,
} from "../db";
import {
  getStorageMode,
  isLocalStorageFallbackEnabled,
  LOCAL_STORAGE_URL_PREFIX,
  readLocalStorageObject,
  storageDelete,
  storageGetSignedUrl,
  storagePut,
  type StorageMode,
} from "../storage";

export const IMAGE_WORKSPACE_MAX_BYTES = 8 * 1024 * 1024;
export const SUPPORTED_IMAGE_WORKSPACE_MIMES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
] as const;
export type SupportedImageWorkspaceMime = typeof SUPPORTED_IMAGE_WORKSPACE_MIMES[number];

export type ImageJobMode = "study_diagram" | "generate" | "edit" | "variation";

export type ImageProviderStatus = {
  studyDiagram: {
    available: true;
    zeroCost: true;
    providerId: "deterministic_svg";
    modelId: "studyflow-rtl-diagram-v1";
    labelAr: string;
  };
  rasterGeneration: {
    available: boolean;
    zeroCost: false;
    providerId: "forge_image_gateway";
    modelId: "MODEL_GPT_IMAGE_2";
    missingEnvVars: string[];
    blockedReason: string | null;
    setupDoc: "API_KEYS_SETUP.md";
  };
  storageMode: StorageMode;
  localStorageFallbackEnabled: boolean;
  maxUploadBytes: number;
  supportedUploadMimeTypes: readonly SupportedImageWorkspaceMime[];
};

export function isSupportedImageWorkspaceMime(
  mimeType: string,
): mimeType is SupportedImageWorkspaceMime {
  return (SUPPORTED_IMAGE_WORKSPACE_MIMES as readonly string[]).includes(mimeType);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeSvgBuffer(binary: Buffer): string {
  if (binary.includes(0)) {
    throw new Error("ملف SVG غير صالح (يحتوي على بايت صفري).");
  }
  const text = new TextDecoder("utf-8", { fatal: true }).decode(binary);
  if (!/<svg\b/i.test(text)) {
    throw new Error("محتوى الملف لا يطابق صيغة SVG.");
  }
  if (/<script\b|<foreignObject\b|javascript:|on[a-z]+\s*=/i.test(text)) {
    throw new Error("تم رفض ملف SVG لاحتوائه على عناصر نشطة غير مسموح بها.");
  }
  return text;
}

export function decodeAndValidateImageUpload(
  contentBase64: string,
  mimeType: string,
): { binary: Buffer; width: number | null; height: number | null } {
  if (!isSupportedImageWorkspaceMime(mimeType)) {
    throw new Error(
      "نوع الصورة غير مدعوم. الأنواع المتاحة: PNG وJPEG وWebP وSVG.",
    );
  }
  const stripped = contentBase64
    .trim()
    .replace(/^data:[^;]+;base64,/i, "")
    .replace(/\s+/g, "");
  const maxBase64Length = Math.ceil(IMAGE_WORKSPACE_MAX_BYTES / 3) * 4;
  if (stripped.length > maxBase64Length) {
    throw new Error("حجم الصورة يجب أن يكون أكبر من صفر وألا يتجاوز 8 ميغابايت.");
  }
  if (
    !stripped ||
    stripped.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(stripped)
  ) {
    throw new Error("تعذّر فك ترميز الصورة المرفوعة (Base64 غير صالح).");
  }

  const binary = Buffer.from(stripped, "base64");
  if (!binary.length || binary.length > IMAGE_WORKSPACE_MAX_BYTES) {
    throw new Error("حجم الصورة يجب أن يكون أكبر من صفر وألا يتجاوز 8 ميغابايت.");
  }

  let width: number | null = null;
  let height: number | null = null;

  switch (mimeType) {
    case "image/png": {
      const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      if (binary.length < 24 || !binary.subarray(0, 8).equals(pngMagic)) {
        throw new Error("محتوى الملف لا يطابق بصمة PNG الحقيقية.");
      }
      if (binary.subarray(12, 16).toString("ascii") === "IHDR") {
        width = binary.readUInt32BE(16);
        height = binary.readUInt32BE(20);
      }
      break;
    }
    case "image/jpeg": {
      if (binary.length < 3 || binary[0] !== 0xff || binary[1] !== 0xd8 || binary[2] !== 0xff) {
        throw new Error("محتوى الملف لا يطابق بصمة JPEG الحقيقية.");
      }
      break;
    }
    case "image/webp": {
      if (
        binary.length < 12 ||
        binary.subarray(0, 4).toString("ascii") !== "RIFF" ||
        binary.subarray(8, 12).toString("ascii") !== "WEBP"
      ) {
        throw new Error("محتوى الملف لا يطابق بصمة WebP الحقيقية.");
      }
      break;
    }
    case "image/svg+xml": {
      const text = sanitizeSvgBuffer(binary);
      const vb = text.match(/viewBox\s*=\s*["']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
      if (vb) {
        const w = Math.round(Number(vb[1]));
        const h = Math.round(Number(vb[2]));
        if (Number.isFinite(w) && w > 0) width = w;
        if (Number.isFinite(h) && h > 0) height = h;
      }
      break;
    }
  }

  return { binary, width, height };
}

export function getImageProviderStatus(): ImageProviderStatus {
  const missingEnvVars: string[] = [];
  if (!ENV.forgeApiUrl.trim()) missingEnvVars.push("BUILT_IN_FORGE_API_URL");
  if (!ENV.forgeApiKey.trim()) missingEnvVars.push("BUILT_IN_FORGE_API_KEY");
  const explicitAllowance = process.env.STUDYFLOW_ALLOW_IMAGE_GENERATION === "true";
  if (!explicitAllowance) missingEnvVars.push("STUDYFLOW_ALLOW_IMAGE_GENERATION");

  let blockedReason: string | null = null;
  if (!ENV.allowExternalAi) {
    blockedReason =
      "تم تعطيل مزوّدي التوليد الخارجيين عبر STUDYFLOW_ALLOW_EXTERNAL_AI=false. استخدم وضع المخطط الدراسي المجاني (study_diagram).";
  } else if (!ENV.forgeApiUrl.trim() || !ENV.forgeApiKey.trim()) {
    blockedReason =
      "توليد الصور النقطية غير مفعّل لعدم توفر بيانات الاعتماد (BUILT_IN_FORGE_API_URL / BUILT_IN_FORGE_API_KEY). راجع API_KEYS_SETUP.md، أو استخدم مولّد المخططات الدراسية المجاني (study_diagram).";
  } else if (!explicitAllowance) {
    blockedReason =
      "تم إيقاف التوليد الخارجي للصور لمنع أي تكاليف غير مقصودة حتى يتم تعيين STUDYFLOW_ALLOW_IMAGE_GENERATION=true. راجع API_KEYS_SETUP.md.";
  }

  return {
    studyDiagram: {
      available: true,
      zeroCost: true,
      providerId: "deterministic_svg",
      modelId: "studyflow-rtl-diagram-v1",
      labelAr: "مولّد البطاقات والخرائط الدراسية (RTL SVG — صفر تكلفة)",
    },
    rasterGeneration: {
      available: blockedReason === null,
      zeroCost: false,
      providerId: "forge_image_gateway",
      modelId: "MODEL_GPT_IMAGE_2",
      missingEnvVars,
      blockedReason,
      setupDoc: "API_KEYS_SETUP.md",
    },
    storageMode: getStorageMode(),
    localStorageFallbackEnabled: isLocalStorageFallbackEnabled(),
    maxUploadBytes: IMAGE_WORKSPACE_MAX_BYTES,
    supportedUploadMimeTypes: SUPPORTED_IMAGE_WORKSPACE_MIMES,
  };
}

function getDimensionsForAspectRatio(aspectRatio: string): { width: number; height: number } {
  switch (aspectRatio) {
    case "16:9":
      return { width: 1280, height: 720 };
    case "4:3":
      return { width: 1024, height: 768 };
    case "9:16":
      return { width: 720, height: 1280 };
    case "1:1":
    default:
      return { width: 1024, height: 1024 };
  }
}

function wrapTextLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.slice(0, maxCharsPerLine);
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines.slice(0, maxLines);
}

export function buildArabicStudyDiagramSvg(input: {
  title?: string | null;
  prompt: string;
  subjectId?: string | null;
  nodeId?: string | null;
  aspectRatio?: string;
}): { svg: string; width: number; height: number; resolvedTitle: string } {
  const { width, height } = getDimensionsForAspectRatio(input.aspectRatio ?? "1:1");
  const subject = input.subjectId ? getSIESubject(input.subjectId) : undefined;
  const choices: SIECheckpointChoice[] = input.subjectId
    ? getSIECheckpointChoices(input.subjectId)
    : [];
  const targetChoice = input.nodeId
    ? choices.find(choice => choice.nodeId === input.nodeId)
    : undefined;

  const subjectLabel = subject?.nameAr ?? "ملخص دراسي";
  const resolvedTitle = (
    input.title?.trim() ||
    targetChoice?.title ||
    (subject ? `بطاقة مراجعة: ${subject.nameAr}` : "خريطة مفاهيم دراسية")
  ).slice(0, 120);

  const selectedBranches: Array<{ label: string; sub: string; active: boolean }> = [];
  if (targetChoice) {
    const targetIdx = choices.findIndex(c => c.nodeId === targetChoice.nodeId);
    const neighbors = choices
      .slice(Math.max(0, targetIdx - 1), Math.min(choices.length, targetIdx + 3))
      .slice(0, 4);
    for (const item of neighbors) {
      selectedBranches.push({
        label: item.title.slice(0, 42),
        sub: (item.branchTitle ?? subject?.nameAr ?? "فرع دراسي").slice(0, 36),
        active: item.nodeId === targetChoice.nodeId,
      });
    }
  } else if (choices.length > 0) {
    for (const item of choices.slice(0, 4)) {
      selectedBranches.push({
        label: item.title.slice(0, 42),
        sub: (item.branchTitle ?? subject?.nameAr ?? "فرع دراسي").slice(0, 36),
        active: false,
      });
    }
  } else {
    const promptSegments = input.prompt
      .split(/[\n،,؛;]+/)
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 4);
    if (promptSegments.length === 0) {
      promptSegments.push("الفكرة الأساسية", "الشواهد والتطبيق", "أخطاء شائعة", "الخلاصة للمراجعة");
    }
    promptSegments.forEach((seg, idx) => {
      selectedBranches.push({
        label: seg.slice(0, 42),
        sub: `محور ${idx + 1}`,
        active: idx === 0,
      });
    });
  }

  const promptLines = wrapTextLines(input.prompt, width >= 1200 ? 64 : 46, 3);
  const titleLines = wrapTextLines(resolvedTitle, width >= 1200 ? 40 : 28, 2);

  const pad = 48;
  const cardWidth = width - pad * 2;
  const headerBottom = 185;
  const promptBoxY = headerBottom + 24;
  const promptBoxH = Math.max(96, 46 + promptLines.length * 32);
  const gridStartY = promptBoxY + promptBoxH + 34;
  const cols = width >= 900 && selectedBranches.length >= 2 ? 2 : 1;
  const gap = 20;
  const boxW = cols === 2 ? Math.floor((cardWidth - gap) / 2) : cardWidth;
  const rows = Math.ceil(selectedBranches.length / cols);
  const availableGridH = Math.max(180, height - gridStartY - 104);
  const boxH = Math.min(165, Math.max(88, Math.floor((availableGridH - gap * (rows - 1)) / Math.max(1, rows))));

  const branchCardsSvg = selectedBranches
    .map((branch, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      // RTL order: first column sits on the right
      const x = cols === 2 ? pad + (1 - col) * (boxW + gap) : pad;
      const y = gridStartY + row * (boxH + gap);
      const fill = branch.active ? "#31141D" : "#1B1C22";
      const stroke = branch.active ? "#D4AF37" : "#4A3A28";
      const badgeFill = branch.active ? "#D4AF37" : "#6B1D2F";
      const badgeText = branch.active ? "#121316" : "#F7F3E9";
      return `
  <g>
    <rect x="${x}" y="${y}" width="${boxW}" height="${boxH}" rx="16" fill="${fill}" stroke="${stroke}" stroke-width="${branch.active ? "2" : "1.2"}" />
    <rect x="${x + boxW - 56}" y="${y + 18}" width="38" height="28" rx="8" fill="${badgeFill}" />
    <text x="${x + boxW - 37}" y="${y + 37}" text-anchor="middle" fill="${badgeText}" font-size="14" font-weight="700">${idx + 1}</text>
    <text x="${x + boxW - 70}" y="${y + 39}" text-anchor="end" direction="rtl" fill="#F7F3E9" font-size="19" font-weight="700">${escapeXml(branch.label)}</text>
    <text x="${x + boxW - 22}" y="${y + boxH - 22}" text-anchor="end" direction="rtl" fill="#C9B99B" font-size="14">${escapeXml(branch.sub)}</text>
  </g>`;
    })
    .join("");

  const titleSvg = titleLines
    .map(
      (line, idx) =>
        `<text x="${width - pad - 24}" y="${118 + idx * 38}" text-anchor="end" direction="rtl" fill="#F7F3E9" font-size="30" font-weight="800">${escapeXml(line)}</text>`,
    )
    .join("\n  ");

  const promptSvg = promptLines
    .map(
      (line, idx) =>
        `<text x="${width - pad - 24}" y="${promptBoxY + 42 + idx * 30}" text-anchor="end" direction="rtl" fill="#EAE2D0" font-size="18">${escapeXml(line)}</text>`,
    )
    .join("\n  ");

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" direction="rtl">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#111216" />
      <stop offset="60%" stop-color="#17161B" />
      <stop offset="100%" stop-color="#25121A" />
    </linearGradient>
    <linearGradient id="goldAccent" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#9E2A43" />
      <stop offset="50%" stop-color="#D4AF37" />
      <stop offset="100%" stop-color="#F3D06B" />
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bgGrad)" />
  <rect x="20" y="20" width="${width - 40}" height="${height - 40}" rx="24" fill="none" stroke="#3D2C2E" stroke-width="1.5" />
  <rect x="${pad}" y="44" width="${cardWidth}" height="6" rx="3" fill="url(#goldAccent)" />
  <rect x="${width - pad - 220}" y="62" width="196" height="32" rx="16" fill="#6B1D2F" stroke="#D4AF37" stroke-width="1" />
  <text x="${width - pad - 122}" y="83" text-anchor="middle" direction="rtl" fill="#F5D77A" font-size="14" font-weight="700">${escapeXml(subjectLabel)}</text>
  <text x="${pad + 12}" y="82" text-anchor="start" fill="#A99985" font-size="13">StudyFlow • خريطة مراجعة</text>
  ${titleSvg}
  <rect x="${pad}" y="${promptBoxY}" width="${cardWidth}" height="${promptBoxH}" rx="16" fill="#181920" stroke="#D4AF37" stroke-opacity="0.45" stroke-width="1.2" />
  ${promptSvg}
  ${branchCardsSvg}
  <line x1="${pad}" y1="${height - 62}" x2="${width - pad}" y2="${height - 62}" stroke="#2F2B30" stroke-width="1" />
  <text x="${width - pad}" y="${height - 34}" text-anchor="end" direction="rtl" fill="#D4AF37" font-size="14" font-weight="600">بطاقة دراسية حتمية بدون تكلفة • الدراسة المنهجية</text>
  <text x="${pad}" y="${height - 34}" text-anchor="start" fill="#8C837A" font-size="13">${escapeXml(input.subjectId || "GENERAL")} • ${width}×${height}</text>
</svg>`;

  return { svg, width, height, resolvedTitle };
}

export async function uploadReferenceImage(
  userId: number,
  input: {
    title: string;
    fileName: string;
    mimeType: string;
    contentBase64: string;
    subjectId?: string | null;
    nodeId?: string | null;
    tags?: string | null;
  },
) {
  const { binary, width, height } = decodeAndValidateImageUpload(
    input.contentBase64,
    input.mimeType,
  );
  const safeName =
    input.fileName.replace(/[^\w.\- \u0600-\u06FF]/g, "_").slice(0, 140) || "reference";

  let storageMode: "local_dev" | "cloud_s3" | "inline_svg" = "local_dev";
  let fileKey = "";
  let fileUrl = "";
  let storedViaPut = false;

  if (
    input.mimeType === "image/svg+xml" &&
    getStorageMode() === "local_dev" &&
    !isLocalStorageFallbackEnabled()
  ) {
    storageMode = "inline_svg";
    fileKey = `inline-svg/${userId}/${Date.now()}_${safeName}`;
    fileUrl = binary.toString("utf8");
  } else {
    const stored = await storagePut(
      `image-workspace/${userId}/${Date.now()}_${safeName}`,
      binary,
      input.mimeType,
    );
    storedViaPut = true;
    storageMode = stored.mode === "local_dev" ? "local_dev" : "cloud_s3";
    fileKey = stored.key;
    fileUrl = stored.url;
  }

  try {
    const asset = await createImageAsset(userId, {
      title: input.title,
      kind: "reference_upload",
      prompt: null,
      subjectId: input.subjectId?.trim() || null,
      nodeId: input.nodeId?.trim() || null,
      tags: input.tags?.trim() || "",
      mimeType: input.mimeType,
      width,
      height,
      sizeBytes: binary.byteLength,
      storageMode,
      fileKey,
      fileUrl,
      parentAssetId: null,
    });
    return {
      ...asset,
      contentUrl: `/api/image-workspace/assets/${asset.id}/content`,
    };
  } catch (error) {
    if (storedViaPut && fileKey) {
      try {
        await storageDelete(fileKey);
      } catch {
        // Best-effort cleanup of orphaned file.
      }
    }
    throw error;
  }
}

export async function createImageJob(
  userId: number,
  input: {
    mode: ImageJobMode;
    prompt: string;
    negativePrompt?: string | null;
    aspectRatio?: string;
    referenceAssetId?: number | null;
    subjectId?: string | null;
    nodeId?: string | null;
    title?: string | null;
  },
) {
  const prompt = input.prompt.trim();
  if (!prompt) {
    throw new Error("يرجى كتابة وصف للبطاقة أو الصورة المطلوبة.");
  }

  let referenceAsset = null;
  if (input.referenceAssetId) {
    referenceAsset = await getImageAssetForUser(userId, input.referenceAssetId);
    if (!referenceAsset) {
      throw new Error("الصورة المرجعية غير موجودة أو لا تملك صلاحية استخدامها.");
    }
  }

  const aspectRatio = input.aspectRatio?.trim() || "1:1";

  if (input.mode === "study_diagram") {
    const diagram = buildArabicStudyDiagramSvg({
      title: input.title,
      prompt,
      subjectId: input.subjectId,
      nodeId: input.nodeId,
      aspectRatio,
    });
    const svgBuffer = Buffer.from(diagram.svg, "utf8");
    const asset = await createImageAsset(userId, {
      title: diagram.resolvedTitle,
      kind: "study_diagram",
      prompt,
      subjectId: input.subjectId?.trim() || null,
      nodeId: input.nodeId?.trim() || null,
      tags: "study_diagram,zero_cost",
      mimeType: "image/svg+xml",
      width: diagram.width,
      height: diagram.height,
      sizeBytes: svgBuffer.byteLength,
      storageMode: "inline_svg",
      fileKey: `inline-svg/${userId}/${Date.now()}_diagram.svg`,
      fileUrl: diagram.svg,
      parentAssetId: referenceAsset?.id ?? null,
    });

    const job = await createImageJobRecord(userId, {
      mode: "study_diagram",
      providerId: "deterministic_svg",
      modelId: "studyflow-rtl-diagram-v1",
      prompt,
      negativePrompt: input.negativePrompt?.trim() || null,
      referenceAssetId: referenceAsset?.id ?? null,
      aspectRatio,
      status: "completed",
      progressPct: 100,
      failureReason: null,
      resultAssetId: asset.id,
    });

    await recordStudentActivityEvent({
      userId,
      eventType: "image_workspace.study_diagram_created",
      entityType: "image_workspace_asset",
      entityId: asset.id,
      summary: `تم إنشاء بطاقة دراسية: ${diagram.resolvedTitle}`,
      metadata: {
        jobId: job.id,
        mode: "study_diagram",
        subjectId: input.subjectId ?? null,
        nodeId: input.nodeId ?? null,
      },
    }).catch(() => {});

    return {
      job,
      asset: {
        ...asset,
        contentUrl: `/api/image-workspace/assets/${asset.id}/content`,
      },
    };
  }

  const providerStatus = getImageProviderStatus();
  if (!providerStatus.rasterGeneration.available) {
    const job = await createImageJobRecord(userId, {
      mode: input.mode,
      providerId: providerStatus.rasterGeneration.providerId,
      modelId: providerStatus.rasterGeneration.modelId,
      prompt,
      negativePrompt: input.negativePrompt?.trim() || null,
      referenceAssetId: referenceAsset?.id ?? null,
      aspectRatio,
      status: "blocked_missing_credentials",
      progressPct: 0,
      failureReason:
        providerStatus.rasterGeneration.blockedReason ??
        "Missing BUILT_IN_FORGE_API_URL / BUILT_IN_FORGE_API_KEY / STUDYFLOW_ALLOW_IMAGE_GENERATION. See API_KEYS_SETUP.md.",
      resultAssetId: null,
    });
    return { job, asset: null };
  }

  // Authorized external image provider path (only reachable when explicitly allowed & configured).
  const job = await createImageJobRecord(userId, {
    mode: input.mode,
    providerId: providerStatus.rasterGeneration.providerId,
    modelId: providerStatus.rasterGeneration.modelId,
    prompt,
    negativePrompt: input.negativePrompt?.trim() || null,
    referenceAssetId: referenceAsset?.id ?? null,
    aspectRatio,
    status: "running",
    progressPct: 20,
    failureReason: null,
    resultAssetId: null,
  });

  try {
    const baseUrl = ENV.forgeApiUrl.endsWith("/")
      ? ENV.forgeApiUrl
      : `${ENV.forgeApiUrl}/`;
    const endpoint = new URL("images.v1.ImageService/GenerateImage", baseUrl).toString();
    const originalImages: Array<{ b64Json?: string; mimeType?: string }> = [];
    if (referenceAsset) {
      const refBinary = await getImageAssetBinary(userId, referenceAsset.id);
      if (refBinary) {
        originalImages.push({
          b64Json: refBinary.buffer.toString("base64"),
          mimeType: refBinary.mimeType,
        });
      }
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "connect-protocol-version": "1",
        authorization: `Bearer ${ENV.forgeApiKey}`,
      },
      body: JSON.stringify({
        prompt,
        original_images: originalImages,
        model: "MODEL_GPT_IMAGE_2",
        quality: "medium",
      }),
      signal: AbortSignal.timeout(45_000),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      const failed = await updateImageJob(userId, job.id, {
        status: "failed",
        progressPct: 0,
        failureReason: `فشل مزود الصور (${response.status}): ${detail.slice(0, 300)}`,
      });
      return { job: failed ?? job, asset: null };
    }

    const payload = (await response.json()) as {
      image?: { b64Json?: string; mimeType?: string };
    };
    const b64 = payload.image?.b64Json;
    const mimeType = payload.image?.mimeType || "image/png";
    if (!b64) {
      const failed = await updateImageJob(userId, job.id, {
        status: "failed",
        progressPct: 0,
        failureReason: "استجاب مزود الصور دون بيانات صورة صالحة.",
      });
      return { job: failed ?? job, asset: null };
    }

    const buffer = Buffer.from(b64, "base64");
    const stored = await storagePut(
      `image-workspace/${userId}/gen_${Date.now()}.png`,
      buffer,
      mimeType,
    );
    const asset = await createImageAsset(userId, {
      title: input.title?.trim() || prompt.slice(0, 100),
      kind: "generated_image",
      prompt,
      subjectId: input.subjectId?.trim() || null,
      nodeId: input.nodeId?.trim() || null,
      tags: input.mode,
      mimeType,
      width: null,
      height: null,
      sizeBytes: buffer.byteLength,
      storageMode: stored.mode === "local_dev" ? "local_dev" : "cloud_s3",
      fileKey: stored.key,
      fileUrl: stored.url,
      parentAssetId: referenceAsset?.id ?? null,
    });

    const completedJob = await updateImageJob(userId, job.id, {
      status: "completed",
      progressPct: 100,
      resultAssetId: asset.id,
    });

    return {
      job: completedJob ?? job,
      asset: {
        ...asset,
        contentUrl: `/api/image-workspace/assets/${asset.id}/content`,
      },
    };
  } catch (error) {
    const failed = await updateImageJob(userId, job.id, {
      status: "failed",
      progressPct: 0,
      failureReason:
        error instanceof Error ? error.message.slice(0, 450) : "تعذّر إتمام توليد الصورة.",
    });
    return { job: failed ?? job, asset: null };
  }
}

export async function getImageAssetBinary(
  userId: number,
  assetId: number,
): Promise<{ buffer: Buffer; mimeType: string; fileName: string } | null> {
  const asset = await getImageAssetForUser(userId, assetId);
  if (!asset) return null;

  const ext =
    asset.mimeType === "image/png"
      ? "png"
      : asset.mimeType === "image/jpeg"
        ? "jpg"
        : asset.mimeType === "image/webp"
          ? "webp"
          : "svg";
  const fileName = `asset-${asset.id}.${ext}`;

  if (asset.storageMode === "inline_svg") {
    return {
      buffer: Buffer.from(asset.fileUrl, "utf8"),
      mimeType: asset.mimeType || "image/svg+xml",
      fileName,
    };
  }

  const targetUrl =
    asset.fileUrl.startsWith(LOCAL_STORAGE_URL_PREFIX)
      ? asset.fileUrl
      : await storageGetSignedUrl(asset.fileKey);

  if (targetUrl.startsWith(LOCAL_STORAGE_URL_PREFIX)) {
    const buffer = await readLocalStorageObject(targetUrl);
    return { buffer, mimeType: asset.mimeType, fileName };
  }

  const parsed = new URL(targetUrl);
  if (parsed.protocol !== "https:") {
    throw new Error("Refusing non-HTTPS storage URL.");
  }
  const response = await fetch(parsed, {
    signal: AbortSignal.timeout(20_000),
    redirect: "error",
  });
  if (!response.ok) {
    throw new Error(`Unable to fetch image asset (${response.status})`);
  }
  const arrayBuffer = await response.arrayBuffer();
  if (arrayBuffer.byteLength > IMAGE_WORKSPACE_MAX_BYTES) {
    throw new Error("Image asset exceeds maximum allowed size.");
  }
  return {
    buffer: Buffer.from(arrayBuffer),
    mimeType: asset.mimeType,
    fileName,
  };
}

export async function listUserImageAssets(
  userId: number,
  options: { kind?: "reference_upload" | "generated_image" | "study_diagram"; subjectId?: string; limit?: number } = {},
) {
  const rows = await listImageAssets(userId, options);
  return rows.map(row => ({
    ...row,
    // Avoid exposing large inline SVG text or internal storage URLs in list payloads
    fileUrl: `/api/image-workspace/assets/${row.id}/content`,
    contentUrl: `/api/image-workspace/assets/${row.id}/content`,
  }));
}

export async function listUserImageJobs(userId: number, limit = 30) {
  return listImageJobs(userId, limit);
}

export async function deleteUserImageAsset(userId: number, assetId: number) {
  const deleted = await deleteImageAsset(userId, assetId);
  if (!deleted) {
    throw new Error("المورد المرئي غير موجود أو لا تملك حذفه.");
  }
  if (deleted.storageMode !== "inline_svg" && deleted.fileKey) {
    try {
      await storageDelete(deleted.fileKey);
    } catch (error) {
      console.error("[ImageWorkspace] Failed to delete storage object:", error);
    }
  }
  return { success: true };
}
