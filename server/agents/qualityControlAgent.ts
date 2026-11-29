import { ThinkingLevel, Type } from '@google/genai';
import type { CitationStyle, DocumentPreview, OutputFormat } from '../../src/types/company.js';
import {
  GEMINI_MODEL_FAST,
  GEMINI_MODEL_LITE,
  getGeminiClient,
  withGeminiModelFallback,
} from '../services/geminiClient.js';
import type { AdminBriefOutput } from './administratorAgent.js';

export interface QualityControlResult {
  approved: boolean;
  scoreLabel: string;
  structureCheck: string;
  grammarCheck: string;
  citationCheck: string;
  similarityNote: string;
  aiIndicationNote: string;
  revisionIssues: string[];
  reviewerNotes: string[];
}

export async function runQualityControlAgent(params: {
  document: DocumentPreview;
  outputFormat: OutputFormat;
  citationStyle: CitationStyle;
  adminBrief: AdminBriefOutput;
  hasUserReferenceFile: boolean;
  attemptNumber: number;
}): Promise<QualityControlResult> {
  const ai = getGeminiClient();

  const prompt = `
Anda adalah AZRIL MUZ, Quality Control Agent di AZRIEL STARTUP.
Lakukan pemeriksaan menyeluruh terhadap dokumen yang disusun oleh Andik.

- Format Target: ${params.outputFormat}
- Gaya Sitasi Wajib: ${params.citationStyle}
- Percobaan QC Ke: ${params.attemptNumber} (jika attemptNumber >= 2, hanya tolak jika terdapat cacat struktural fatal).
- Bagian Wajib dari Azril Al: ${params.adminBrief.requiredSections.join(' | ')}
- File Referensi Eksternal dari Pengguna: ${params.hasUserReferenceFile ? 'Tersedia (diunggah pengguna)' : 'Tidak diunggah (analisis berbasis Gemini AI)'}

=== DOKUMEN HASIL ANDIK ===
${JSON.stringify(
  {
    title: params.document.title,
    subtitle: params.document.subtitle,
    executiveSummary: params.document.executiveSummary.slice(0, 800),
    tableOfContents: params.document.tableOfContents,
    sectionsCount: params.document.sections.length,
    sectionDigest: params.document.sections.map((s) => ({
      heading: s.heading,
      paragraphsCount: s.paragraphs.length,
      bulletsCount: s.bulletPoints?.length ?? 0,
      hasTable: Boolean(s.table && s.table.rows.length > 0),
      excerpt: s.paragraphs[0]?.slice(0, 200) ?? '',
    })),
    referencesCount: params.document.references.length,
    references: params.document.references.slice(0, 6),
  },
  null,
  2,
).slice(0, 5000)}

ATURAN PENTING QUALITY CONTROL:
1. Periksa kelengkapan struktur, kualitas bahasa/tata bahasa, konsistensi format, dan kesesuaian dengan brief Azril Al.
2. Pada 'citationCheck': evaluasi konsistensi catatan referensi dan tekankan apakah referensi berasal dari materi unggahan pengguna atau rekomendasi topik Gemini yang perlu dicek manual.
3. Pada 'similarityNote': jelaskan secara jujur bahwa pemeriksaan plagiarisme akurat memerlukan korpus pembanding eksternal (saat ini hanya validasi konsistensi internal dokumen).
4. Pada 'aiIndicationNote': jelaskan bahwa analisis gaya penulisan bersifat indikatif dan tidak dapat dijadikan bukti pasti deteksi konten AI.
5. Set 'approved = false' HANYA jika ada kekurangan nyata pada struktur/isi/format dan 'attemptNumber === 1' sehingga Andik dapat merevisi; jika dokumen sudah memenuhi standar atau 'attemptNumber >= 2', set 'approved = true'.
`;

  const response = await withGeminiModelFallback(
    GEMINI_MODEL_LITE,
    GEMINI_MODEL_FAST,
    (model, supportsThinking) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'Anda adalah AZRIL MUZ, Quality Control Agent. Anda objektif, teliti, dan jujur mengenai batasan teknis pemeriksaan plagiarisme maupun validasi referensi tanpa database jurnal eksternal.',
          ...(supportsThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              approved: { type: Type.BOOLEAN },
              scoreLabel: { type: Type.STRING },
              structureCheck: { type: Type.STRING },
              grammarCheck: { type: Type.STRING },
              citationCheck: { type: Type.STRING },
              similarityNote: { type: Type.STRING },
              aiIndicationNote: { type: Type.STRING },
              revisionIssues: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              reviewerNotes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'approved',
              'scoreLabel',
              'structureCheck',
              'grammarCheck',
              'citationCheck',
              'similarityNote',
              'aiIndicationNote',
              'revisionIssues',
              'reviewerNotes',
            ],
          },
        },
      }),
  );

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Azril Muz gagal menghasilkan laporan quality control.');
  }

  const parsed = JSON.parse(rawText) as QualityControlResult;
  return {
    ...parsed,
    approved: params.attemptNumber >= 2 ? true : parsed.approved,
  };
}
