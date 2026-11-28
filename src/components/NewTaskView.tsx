import React, { useState } from 'react';
import { FileUp, Send } from 'lucide-react';
import { submitNewTask } from '../services/api';
import type { CitationStyle, JobType, OutputFormat, TaskDetailPayload } from '../types/company';

interface NewTaskViewProps {
  defaultCitationStyle: CitationStyle;
  onTaskCreated: (detail: TaskDetailPayload & { executionMode?: 'queue' | 'stepped' }) => void;
  onCancel: () => void;
}

const JOB_TYPES: JobType[] = [
  'Pengerjaan soal',
  'Laporan',
  'Makalah',
  'Proposal',
  'PowerPoint',
  'Penelitian',
  'Analisis data',
  'Artikel ilmiah',
  'Lainnya',
];

const OUTPUT_FORMATS: OutputFormat[] = ['DOCX', 'PDF', 'PPTX', 'XLSX', 'TXT'];
const CITATION_STYLES: CitationStyle[] = ['APA 7', 'IEEE', 'Harvard', 'Vancouver'];

export const NewTaskView: React.FC<NewTaskViewProps> = ({
  defaultCitationStyle,
  onTaskCreated,
  onCancel,
}) => {
  const [title, setTitle] = useState('');
  const [jobType, setJobType] = useState<JobType>('Laporan');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('DOCX');
  const [citationStyle, setCitationStyle] = useState<CitationStyle>(defaultCitationStyle);
  const [templateFile, setTemplateFile] = useState<File | null>(null);
  const [referenceFile, setReferenceFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (title.trim().length < 3) {
      setErrorMsg('Nama tugas wajib diisi minimal 3 karakter.');
      return;
    }
    if (description.trim().length < 10) {
      setErrorMsg('Deskripsi kebutuhan wajib diisi minimal 10 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      const detail = await submitNewTask({
        title: title.trim(),
        jobType,
        description: description.trim(),
        instructions: instructions.trim(),
        outputFormat,
        citationStyle,
        templateFile,
        referenceFile,
      });
      onTaskCreated(detail);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim tugas ke perusahaan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-6 py-8">
      <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <p className="text-xs text-[#22D3EE]">Work Order Intake · Azril Al Desk</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#F8FAFC]">
            Buat Tugas Baru untuk Perusahaan Virtual
          </h1>
          <p className="mt-1.5 text-sm text-[#94A3B8]">
            Tugas akan dianalisis oleh Azril Al, diteliti oleh Mansuer secara mendalam melalui Gemini AI, disusun oleh Andik, dan diperiksa oleh Azril Muz.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-white/10 bg-[#182231] px-4 py-2 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer whitespace-nowrap shrink-0"
        >
          Back to Office
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        {errorMsg && (
          <div className="rounded-xl border border-red-500/30 bg-red-950/40 px-4 py-3 text-sm text-red-200">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label htmlFor="task-title" className="block text-xs font-medium text-[#CBD5E1]">
              Nama Tugas *
            </label>
            <input
              id="task-title"
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Analisis Dampak AI Generatif terhadap Produktivitas Akademik"
              className="mt-2 w-full rounded-lg border border-white/10 bg-[#111827] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:border-[#A3E635] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="job-type" className="block text-xs font-medium text-[#CBD5E1]">
              Jenis Pekerjaan *
            </label>
            <select
              id="job-type"
              value={jobType}
              onChange={(e) => setJobType(e.target.value as JobType)}
              className="mt-2 w-full rounded-lg border border-white/10 bg-[#111827] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#A3E635] focus:outline-none"
            >
              {JOB_TYPES.map((jt) => (
                <option key={jt} value={jt}>
                  {jt}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="task-desc" className="block text-xs font-medium text-[#CBD5E1]">
            Deskripsi Kebutuhan *
          </label>
          <textarea
            id="task-desc"
            required
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Jelaskan topik, ruang lingkup, tujuan, atau soal-soal yang harus dikerjakan..."
            className="mt-2 w-full rounded-lg border border-white/10 bg-[#111827] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:border-[#A3E635] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="task-instructions" className="block text-xs font-medium text-[#CBD5E1]">
            Instruksi Pengerjaan
          </label>
          <textarea
            id="task-instructions"
            rows={3}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Contoh: Gunakan bahasa Indonesia formal, sertakan tabel perbandingan metode, dan minimal 5 bab terstruktur."
            className="mt-2 w-full rounded-lg border border-white/10 bg-[#111827] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:border-[#A3E635] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <span className="block text-xs font-medium text-[#CBD5E1]">Format Hasil *</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {OUTPUT_FORMATS.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setOutputFormat(fmt)}
                  className={`rounded-lg border px-3.5 py-2 font-mono text-xs font-semibold cursor-pointer transition-colors ${
                    outputFormat === fmt
                      ? 'border-[#A3E635] bg-[#A3E635]/15 text-[#A3E635]'
                      : 'border-white/10 bg-[#111827] text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#CBD5E1]">Gaya Sitasi Akademik</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {CITATION_STYLES.map((cs) => (
                <button
                  key={cs}
                  type="button"
                  onClick={() => setCitationStyle(cs)}
                  className={`rounded-lg border px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
                    citationStyle === cs
                      ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]'
                      : 'border-white/10 bg-[#111827] text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {cs}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-xl border border-white/10 bg-[#111827] p-4">
            <label htmlFor="template-upload" className="block text-xs font-medium text-[#CBD5E1]">
              Upload Template (Opsional)
            </label>
            <p className="mt-0.5 text-[11px] text-[#94A3B8]">
              TXT, MD, CSV, JSON, DOCX, atau PDF (Maks. 4MB)
            </p>
            <label className="mt-3 flex items-center gap-2 rounded-lg border border-dashed border-white/15 bg-[#182231] px-3 py-2.5 text-xs text-[#CBD5E1] hover:border-[#A3E635]/50 cursor-pointer">
              <FileUp className="w-4 h-4 text-[#A3E635] shrink-0" />
              <span className="truncate">
                {templateFile ? templateFile.name : 'Pilih file template...'}
              </span>
              <input
                id="template-upload"
                type="file"
                accept=".txt,.md,.csv,.json,.pdf,.docx"
                onChange={(e) => setTemplateFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </label>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#111827] p-4">
            <label htmlFor="ref-upload" className="block text-xs font-medium text-[#CBD5E1]">
              Upload Referensi Tambahan (Opsional)
            </label>
            <p className="mt-0.5 text-[11px] text-[#94A3B8]">
              TXT, MD, CSV, JSON, DOCX, atau PDF (Maks. 4MB)
            </p>
            <label className="mt-3 flex items-center gap-2 rounded-lg border border-dashed border-white/15 bg-[#182231] px-3 py-2.5 text-xs text-[#CBD5E1] hover:border-[#22D3EE]/50 cursor-pointer">
              <FileUp className="w-4 h-4 text-[#22D3EE] shrink-0" />
              <span className="truncate">
                {referenceFile ? referenceFile.name : 'Pilih file referensi...'}
              </span>
              <input
                id="ref-upload"
                type="file"
                accept=".txt,.md,.csv,.json,.pdf,.docx"
                onChange={(e) => setReferenceFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-white/10 pt-5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-white/10 bg-[#111827] px-5 py-2.5 text-sm font-medium text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex items-center gap-2 rounded-lg bg-[#A3E635] px-6 py-2.5 text-sm font-semibold text-[#090D14] hover:bg-[#bef264] disabled:opacity-50 cursor-pointer transition-colors"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Mengirim ke Antrean...' : 'MULAI PENGERJAAN'}
          </button>
        </div>
      </form>
    </div>
  );
};
