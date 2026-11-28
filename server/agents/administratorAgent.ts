import { ThinkingLevel, Type } from '@google/genai';
import type { CitationStyle, JobType, OutputFormat } from '../../src/types/company.ts';
import { GEMINI_MODEL_FAST, getGeminiClient, withGeminiRetry } from '../services/geminiClient.ts';

export interface AdminInput {
  taskId: string;
  title: string;
  jobType: JobType;
  description: string;
  instructions: string;
  outputFormat: OutputFormat;
  citationStyle: CitationStyle;
  templateText?: string | null;
  referenceText?: string | null;
}

export interface AdminBriefOutput {
  workCategory: string;
  outputFormat: string;
  targetAudience: string;
  language: string;
  toneAndStyle: string;
  requiredSections: string[];
  researchQuestions: string[];
  researchTopics: string[];
  templateStructureDetected: string;
  instructionsForMansuer: string;
  formattingRequirements: string;
}

export async function runAdministratorAgent(input: AdminInput): Promise<AdminBriefOutput> {
  const ai = getGeminiClient();

  const prompt = `
Analisis permintaan tugas pengguna berikut dan buat brief terstruktur dalam JSON untuk tim riset (Mansuer):

- Job ID: ${input.taskId}
- Nama Tugas: ${input.title}
- Jenis Pekerjaan: ${input.jobType}
- Format Output Diminta: ${input.outputFormat}
- Gaya Sitasi: ${input.citationStyle}
- Deskripsi Kebutuhan:
${input.description}

- Instruksi Pengerjaan:
${input.instructions || 'Ikuti standar akademik/profesional yang rapi dan lengkap.'}

- Template Pengguna (jika ada):
${input.templateText ? input.templateText.slice(0, 4000) : 'Tidak ada template khusus.'}

- Catatan/Referensi Tambahan Pengguna (jika ada):
${input.referenceText ? input.referenceText.slice(0, 3000) : 'Tidak ada referensi tambahan.'}
`;

  const response = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL_FAST,
      contents: prompt,
      config: {
        systemInstruction:
          'Anda adalah AZRIL AL, Administrator Agent di perusahaan virtual AZRIEL STARTUP. ' +
          'Tugas Anda BUKAN menulis isi dokumen akhir, melainkan memahami instruksi pengguna secara tepat, ' +
          'mendeteksi struktur template jika ada, menentukan daftar bagian wajib, menyusun pertanyaan riset, ' +
          'dan menentukan 3-5 topik/fokus analisis utama (researchTopics) agar Mansuer dapat menyusun materi komprehensif via Gemini AI. ' +
          'Gunakan bahasa yang sama dengan deskripsi pengguna.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            workCategory: { type: Type.STRING },
            outputFormat: { type: Type.STRING },
            targetAudience: { type: Type.STRING },
            language: { type: Type.STRING },
            toneAndStyle: { type: Type.STRING },
            requiredSections: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            researchQuestions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            researchTopics: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            templateStructureDetected: { type: Type.STRING },
            instructionsForMansuer: { type: Type.STRING },
            formattingRequirements: { type: Type.STRING },
          },
          required: [
            'workCategory',
            'outputFormat',
            'targetAudience',
            'language',
            'toneAndStyle',
            'requiredSections',
            'researchQuestions',
            'researchTopics',
            'templateStructureDetected',
            'instructionsForMansuer',
            'formattingRequirements',
          ],
        },
      },
    }),
  );

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Azril Al gagal menghasilkan brief terstruktur dari Gemini.');
  }
  return JSON.parse(rawText) as AdminBriefOutput;
}
