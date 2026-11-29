import { GoogleGenAI } from '@google/genai';

export const GEMINI_MODEL_FAST = 'gemini-4-hydrogen';
export const GEMINI_MODEL_LITE = 'gemini-3.1-flash-lite';

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY belum dikonfigurasi pada server environment. Silakan atur GEMINI_API_KEY di environment server / Vercel.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 45_000,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function formatGeminiError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  if (/PERMISSION_DENIED|API_KEY_INVALID|403|401/i.test(message)) {
    return 'Gemini API key tidak valid atau tidak memiliki izin. Periksa GEMINI_API_KEY di environment server.';
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(message)) {
    return 'Kuota/batas kecepatan Gemini API tercapai sementara (429 RESOURCE_EXHAUSTED). Tunggu sekitar 30–60 detik lalu kirim ulang tugas, atau periksa kuota/billing API key.';
  }
  if (/AbortError|timeout|ETIMEDOUT|DEADLINE_EXCEEDED/i.test(message)) {
    return 'Permintaan ke Gemini API melewati batas waktu (timeout). Coba sederhanakan instruksi atau jalankan ulang tugas.';
  }
  if (/NOT_FOUND|404/i.test(message)) {
    return `Model Gemini tidak ditemukan (${GEMINI_MODEL_FAST}). Pastikan model tersedia untuk API key Anda.`;
  }
  return message;
}

function extractRetryDelayMs(message: string, attempt: number): number {
  const match = message.match(/retry\s+(?:in|after)\s+(\d+(?:\.\d+)?)\s*s/i);
  if (match) {
    const parsedMs = Math.ceil(Number(match[1]) * 1000) + 500;
    if (Number.isFinite(parsedMs) && parsedMs > 0) {
      return Math.min(Math.max(parsedMs, 3500), 15_000);
    }
  }
  return Math.min(3500 * Math.pow(2, attempt), 12_000);
}

export async function withGeminiRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTimeout = /AbortError|timeout|ETIMEDOUT|DEADLINE_EXCEEDED/i.test(msg);
      const isRateLimit = /429|RESOURCE_EXHAUSTED|quota/i.test(msg);
      const isTransient = isRateLimit || /500|502|503|504|ECONNRESET|fetch failed/i.test(msg);
      if (isTimeout || !isTransient || attempt === maxRetries) {
        throw new Error(formatGeminiError(err));
      }
      const delayMs = isRateLimit
        ? extractRetryDelayMs(msg, attempt)
        : 1500 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw new Error(formatGeminiError(lastError));
}

export async function withGeminiModelFallback<T>(
  primaryModel: string,
  fallbackModel: string,
  executor: (model: string, supportsThinking: boolean) => Promise<T>,
): Promise<T> {
  try {
    return await withGeminiRetry(
      () => executor(primaryModel, primaryModel.startsWith('gemini-4')),
      1,
    );
  } catch (primaryErr) {
    const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
    const shouldFallback =
      primaryModel !== fallbackModel &&
      /429|RESOURCE_EXHAUSTED|quota|NOT_FOUND|404|tidak ditemukan/i.test(msg);
    if (!shouldFallback) {
      throw primaryErr;
    }
    return await withGeminiRetry(
      () => executor(fallbackModel, fallbackModel.startsWith('gemini-4')),
      1,
    );
  }
}
