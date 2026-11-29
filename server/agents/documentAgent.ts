import { ThinkingLevel, Type } from '@google/genai';
import type { CitationStyle, DocumentPreview, OutputFormat } from '../../src/types/company.js';
import {
  GEMINI_MODEL_FAST,
  GEMINI_MODEL_LITE,
  getGeminiClient,
  withGeminiModelFallback,
} from '../services/geminiClient.js';
import type { AdminBriefOutput } from './administratorAgent.js';
import type { ResearchOutput } from './researchAgent.js';

export async function runDocumentAgent(params: {
  title: string;
  outputFormat: OutputFormat;
  citationStyle: CitationStyle;
  adminBrief: AdminBriefOutput;
  research: ResearchOutput;
  templateText?: string | null;
  revisionFeedback?: string[] | null;
}): Promise<DocumentPreview> {
  const hasRevision = Boolean(params.revisionFeedback && params.revisionFeedback.length > 0);
  const referenceNotes = params.research.referenceNotes ?? [];

  if (!hasRevision) {
    const cleanSections = params.research.sections.map((sec, idx) => {
      const heading = sec.heading?.trim() || params.adminBrief.requiredSections[idx] || `Bagian ${idx + 1}`;
      return {
        heading,
        subheadings: sec.subheadings ?? [],
        paragraphs: sec.paragraphs ?? [],
        bulletPoints: sec.bulletPoints ?? [],
        table:
          sec.tableHeaders && sec.tableHeaders.length > 0 && sec.tableRows && sec.tableRows.length > 0
            ? { headers: sec.tableHeaders, rows: sec.tableRows }
            : undefined,
        callout: sec.callout || undefined,
      };
    });

    return {
      title: params.research.documentTitle?.trim() || params.title,
      subtitle:
        params.research.subtitle?.trim() ||
        `${params.adminBrief.workCategory} • ${params.outputFormat} (${params.citationStyle})`,
      authorLine: `Prepared by AZRIEL STARTUP • ${params.adminBrief.targetAudience || 'Client Deliverable'}`,
      dateLine: new Date().toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      }),
      executiveSummary: params.research.executiveSummary,
      tableOfContents: cleanSections.map((s) => s.heading),
      sections: cleanSections,
      references: referenceNotes,
      citationStyle: params.citationStyle,
    };
  }

  const ai = getGeminiClient();
  const revisionBlock = `\n=== CATATAN REVISI DARI AZRIL MUZ (WAJIB DIPERBAIKI) ===\n${params.revisionFeedback!.map((r, i) => `${i + 1}. ${r}`).join('\n')}`;

  const prompt = `
Anda adalah ANDIK, Document Production Agent di AZRIEL STARTUP.
Perbaiki rancangan dokumen berikut untuk format ${params.outputFormat} sesuai catatan revisi dari Azril Muz.

- Judul Asli Tugas: ${params.title}
- Template Pengguna: ${params.templateText ? params.templateText.slice(0, 1800) : 'Gunakan tata letak standar profesional AZRIEL STARTUP.'}
- Persyaratan Format dari Azril Al: ${params.adminBrief.formattingRequirements}
- Gaya Sitasi: ${params.citationStyle}
${revisionBlock}

=== HASIL RISET MANSUER ===
${JSON.stringify(params.research, null, 2).slice(0, 14000)}

=== CATATAN REFERENSI & LITERATUR ===
${referenceNotes.length > 0 ? referenceNotes.join('\n') : 'Tidak ada daftar pustaka eksternal khusus; cantumkan catatan metodologi secara transparan.'}
`;

  const response = await withGeminiModelFallback(
    GEMINI_MODEL_FAST,
    GEMINI_MODEL_LITE,
    (model, supportsThinking) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'Anda adalah ANDIK, Document Production Agent. Anda ahli dalam arsitektur dokumen, struktur laporan, deck presentasi, dan tabel data. ' +
            'Perbaiki seluruh poin revisi dari Azril Muz tanpa menghilangkan detail penting dan tanpa memalsukan DOI/URL.',
          ...(supportsThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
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
