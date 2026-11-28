import { ThinkingLevel, Type } from '@google/genai';
import type { CitationStyle, DocumentPreview, OutputFormat } from '../../src/types/company.ts';
import { GEMINI_MODEL_FAST, getGeminiClient, withGeminiRetry } from '../services/geminiClient.ts';
import type { AdminBriefOutput } from './administratorAgent.ts';
import type { ResearchOutput } from './researchAgent.ts';

export async function runDocumentAgent(params: {
  title: string;
  outputFormat: OutputFormat;
  citationStyle: CitationStyle;
  adminBrief: AdminBriefOutput;
  research: ResearchOutput;
  templateText?: string | null;
  revisionFeedback?: string[] | null;
}): Promise<DocumentPreview> {
  const ai = getGeminiClient();

  const referenceNotes = params.research.referenceNotes ?? [];
  const revisionBlock =
    params.revisionFeedback && params.revisionFeedback.length > 0
      ? `\n=== CATATAN REVISI DARI AZRIL MUZ (WAJIB DIPERBAIKI) ===\n${params.revisionFeedback.map((r, i) => `${i + 1}. ${r}`).join('\n')}`
      : '';

  const prompt = `
Anda adalah ANDIK, Document Production Agent di AZRIEL STARTUP.
Susun rancangan tata letak dokumen final yang siap dikonversi ke format ${params.outputFormat}.

- Judul Asli Tugas: ${params.title}
- Template Pengguna: ${params.templateText ? params.templateText.slice(0, 2500) : 'Gunakan tata letak standar profesional AZRIEL STARTUP.'}
- Persyaratan Format dari Azril Al: ${params.adminBrief.formattingRequirements}
- Gaya Sitasi: ${params.citationStyle}
${revisionBlock}

=== HASIL RISET MANSUER ===
${JSON.stringify(params.research, null, 2).slice(0, 24000)}

=== CATATAN REFERENSI & LITERATUR ===
${referenceNotes.length > 0 ? referenceNotes.join('\n') : 'Tidak ada daftar pustaka eksternal khusus; cantumkan catatan metodologi secara transparan.'}

TUGAS ANDA:
1. Rapi dan sempurnakan judul, subjudul, ringkasan eksekutif, daftar isi (tableOfContents), serta struktur tiap bab/slide/sheet agar koheren, profesional, dan siap cetak/presentasi.
2. Pertahankan isi substantif, angka, analisis, serta tabel dari Mansuer tanpa menghilangkan detail penting.
3. Jangan menambahkan DOI atau URL fiktif.
4. Jika ada catatan revisi dari Azril Muz, perbaiki seluruh poin yang diminta secara tuntas.
`;

  const response = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL_FAST,
      contents: prompt,
      config: {
        systemInstruction:
          'Anda adalah ANDIK, Document Production Agent. Anda ahli dalam arsitektur dokumen, struktur laporan, deck presentasi, dan tabel data. ' +
          'Pastikan struktur headings, subheadings, daftar isi, dan tabel konsisten serta bersih.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subtitle: { type: Type.STRING },
            authorLine: { type: Type.STRING },
            executiveSummary: { type: Type.STRING },
            tableOfContents: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            sections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  heading: { type: Type.STRING },
                  subheadings: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        paragraphs: { type: Type.ARRAY, items: { type: Type.STRING } },
                        bulletPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                      },
                      required: ['title', 'paragraphs', 'bulletPoints'],
                    },
                  },
                  paragraphs: { type: Type.ARRAY, items: { type: Type.STRING } },
                  bulletPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                  tableHeaders: { type: Type.ARRAY, items: { type: Type.STRING } },
                  tableRows: {
                    type: Type.ARRAY,
                    items: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  callout: { type: Type.STRING },
                },
                required: [
                  'heading',
                  'subheadings',
                  'paragraphs',
                  'bulletPoints',
                  'tableHeaders',
                  'tableRows',
                  'callout',
                ],
              },
            },
          },
          required: [
            'title',
            'subtitle',
            'authorLine',
            'executiveSummary',
            'tableOfContents',
            'sections',
          ],
        },
      },
    }),
  );

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Andik gagal menyusun blueprint dokumen dari Gemini.');
  }

  const parsed = JSON.parse(rawText) as {
    title: string;
    subtitle: string;
    authorLine: string;
    executiveSummary: string;
    tableOfContents: string[];
    sections: Array<{
      heading: string;
      subheadings: { title: string; paragraphs: string[]; bulletPoints: string[] }[];
      paragraphs: string[];
      bulletPoints: string[];
      tableHeaders: string[];
      tableRows: string[][];
      callout: string;
    }>;
  };

  return {
    title: parsed.title || params.title,
    subtitle: parsed.subtitle || params.research.subtitle,
    authorLine: parsed.authorLine || 'Prepared by AZRIEL STARTUP AI Workforce',
    dateLine: new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }),
    executiveSummary: parsed.executiveSummary,
    tableOfContents: parsed.tableOfContents,
    sections: parsed.sections.map((sec) => ({
      heading: sec.heading,
      subheadings: sec.subheadings,
      paragraphs: sec.paragraphs,
      bulletPoints: sec.bulletPoints,
      table:
        sec.tableHeaders && sec.tableHeaders.length > 0 && sec.tableRows && sec.tableRows.length > 0
          ? { headers: sec.tableHeaders, rows: sec.tableRows }
          : undefined,
      callout: sec.callout || undefined,
    })),
    references: referenceNotes,
    citationStyle: params.citationStyle,
  };
}
