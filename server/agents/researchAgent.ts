import { ThinkingLevel, Type } from '@google/genai';
import type { AdminBriefOutput } from './administratorAgent.js';
import {
  GEMINI_MODEL_FAST,
  GEMINI_MODEL_LITE,
  getGeminiClient,
  withGeminiModelFallback,
} from '../services/geminiClient.js';

export interface ResearchSectionOutput {
  heading: string;
  subheadings: {
    title: string;
    paragraphs: string[];
    bulletPoints: string[];
  }[];
  paragraphs: string[];
  bulletPoints: string[];
  tableHeaders: string[];
  tableRows: string[][];
  callout: string;
}

export interface ResearchOutput {
  documentTitle: string;
  subtitle: string;
  executiveSummary: string;
  sections: ResearchSectionOutput[];
  keyFindings: string[];
  referenceNotes: string[];
  methodologyNotes: string[];
}

export async function runResearchAgent(params: {
  title: string;
  jobType: string;
  description: string;
  instructions: string;
  outputFormat: string;
  citationStyle: string;
  adminBrief: AdminBriefOutput;
  referenceText?: string | null;
}): Promise<ResearchOutput> {
  const ai = getGeminiClient();

  const prompt = `
Tugas Anda sebagai MANSUER (Research & Processing Agent) adalah mengerjakan penelitian, analisis mendalam, dan penyusunan konten lengkap berdasarkan brief JSON dari Azril Al.

=== BRIEF DARI AZRIL AL ===
- Judul Tugas: ${params.title}
- Kategori: ${params.adminBrief.workCategory}
- Format Target: ${params.outputFormat}
- Gaya Sitasi: ${params.citationStyle}
- Bahasa: ${params.adminBrief.language}
- Gaya Penulisan: ${params.adminBrief.toneAndStyle}
- Struktur Template: ${params.adminBrief.templateStructureDetected}
- Bagian Wajib: ${params.adminBrief.requiredSections.join(' | ')}
- Topik Fokus Riset: ${params.adminBrief.researchTopics.join(' | ')}
- Pertanyaan Riset: ${params.adminBrief.researchQuestions.join(' | ')}
- Instruksi Khusus ke Mansuer: ${params.adminBrief.instructionsForMansuer}

=== DESKRIPSI & INSTRUKSI PENGGUNA ===
${params.description}
${params.instructions}

=== MATERI REFERENSI TAMBAHAN DARI PENGGUNA ===
${params.referenceText ? params.referenceText.slice(0, 4500) : 'Tidak ada file referensi tambahan yang diunggah pengguna.'}

ATURAN KETAT:
1. Susun 4-6 bagian utama (sections) yang padat, mendalam, akurat, dan terstruktur (jika pengerjaan soal, jawab setiap soal dengan langkah sistematis; jika laporan/makalah/proposal/artikel, tulis 2 paragraf padat + poin kunci per bagian; jika analisis data/XLSX, sertakan tabel terstruktur dengan kolom & baris jelas; jika PowerPoint/PPTX, buat 5-6 bagian/slide padat dan jelas).
2. DILARANG KERAS mengarang DOI, tautan URL palsu, atau nomor halaman jurnal yang tidak ada pada materi referensi pengguna.
3. Pada 'referenceNotes': jika pengguna mengunggah file referensi, rangkum sumber/konsep dari materi pengguna tersebut sesuai gaya ${params.citationStyle}; jika tidak ada, tuliskan 3-4 saran kata kunci atau topik literatur yang relevan untuk diverifikasi pengguna secara mandiri (tandai dengan jujur sebagai rekomendasi literatur, bukan DOI terverifikasi).
4. Sertakan minimal 1 tabel perbandingan/ringkasan/data pada bagian yang paling relevan (tableHeaders & tableRows; kosongkan array [] jika suatu bagian tidak butuh tabel).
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
            'Anda adalah MANSUER, Research & Processing Agent di AZRIEL STARTUP. ' +
            'Anda peneliti profesional yang teliti, analitis, objektif, dan berpegang teguh pada integritas ilmiah. ' +
            'Anda menyusun analisis murni berbasis Gemini AI dan dokumen pengguna tanpa memalsukan DOI atau URL.',
          ...(supportsThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              documentTitle: { type: Type.STRING },
              subtitle: { type: Type.STRING },
              executiveSummary: { type: Type.STRING },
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
              keyFindings: { type: Type.ARRAY, items: { type: Type.STRING } },
              referenceNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
              methodologyNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'documentTitle',
              'subtitle',
              'executiveSummary',
              'sections',
              'keyFindings',
              'referenceNotes',
              'methodologyNotes',
            ],
          },
        },
      }),
  );

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Mansuer gagal menghasilkan materi riset dari Gemini.');
  }
  return JSON.parse(rawText) as ResearchOutput;
}
