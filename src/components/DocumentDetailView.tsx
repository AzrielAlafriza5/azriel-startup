import React, { useState } from 'react';
import { ArrowLeft, Download, ExternalLink, ShieldCheck } from 'lucide-react';
import { downloadTaskDocument } from '../services/api';
import type { TaskDetailPayload } from '../types/company';

interface DocumentDetailViewProps {
  detail: TaskDetailPayload | null;
  onBack: () => void;
}

export const DocumentDetailView: React.FC<DocumentDetailViewProps> = ({ detail, onBack }) => {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  if (!detail) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-16 text-center">
        <p className="text-sm text-[#94A3B8]">Memuat detail dokumen...</p>
      </div>
    );
  }

  const { task, documents, references, logs, revisions } = detail;
  const latestDoc = documents[0] ?? null;
  const preview = latestDoc?.preview ?? null;

  const handleDownload = async () => {
    if (!latestDoc) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      await downloadTaskDocument(
        task.id,
        latestDoc.id,
        latestDoc.filename,
        preview
          ? {
              format: latestDoc.format,
              document: preview,
              version: latestDoc.version,
            }
          : undefined,
      );
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Gagal mengunduh file.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali ke Riwayat
          </button>
          <h1 className="mt-2 font-display text-2xl font-bold text-[#F8FAFC]">{task.title}</h1>
          <p className="mt-1 font-mono text-xs text-[#94A3B8]">
            {task.id} · {task.job_type} · {task.output_format} · {task.citation_style} · Status:{' '}
            <span className="text-[#A3E635]">{task.status}</span>
          </p>
        </div>

        {latestDoc && (
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="flex items-center gap-2 rounded-lg bg-[#A3E635] px-5 py-2.5 text-sm font-semibold text-[#090D14] hover:bg-[#bef264] disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {downloading ? 'Mengunduh...' : `Download ${latestDoc.format}`}
          </button>
        )}
      </div>

      {downloadError && (
        <div className="rounded-xl border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">
          {downloadError}
        </div>
      )}

      {latestDoc && (
        <div className="rounded-xl border border-amber-400/25 bg-amber-950/20 px-4 py-2.5 text-xs text-amber-200/90">
          File hasil pekerjaan disimpan secara sementara di memori/tmp server tanpa database permanen.
          Harap segera unduh dokumen setelah selesai.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Document Structured Preview */}
        <div className="lg:col-span-2 rounded-xl border border-white/10 bg-[#111827] p-6 space-y-6">
          {preview ? (
            <>
              <div className="border-b border-white/10 pb-4">
                <p className="text-xs text-[#22D3EE]">
                  {latestDoc.filename} · {(latestDoc.size_bytes / 1024).toFixed(1)} KB · Versi{' '}
                  {latestDoc.version}
                </p>
                <h2 className="mt-2 font-display text-xl font-bold text-[#F8FAFC]">
                  {preview.title}
                </h2>
                <p className="mt-1 text-sm text-[#94A3B8]">{preview.subtitle}</p>
                <p className="mt-2 text-xs text-[#64748B]">
                  {preview.authorLine} · {preview.dateLine}
                </p>
              </div>

              {preview.tableOfContents.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                    Daftar Isi
                  </h3>
                  <ol className="mt-2 space-y-1 text-xs text-[#CBD5E1] list-decimal list-inside">
                    {preview.tableOfContents.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ol>
                </div>
              )}

              {preview.executiveSummary && (
                <div>
                  <h3 className="font-display text-base font-semibold text-[#A3E635]">
                    Ringkasan Eksekutif
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#E2E8F0]">
                    {preview.executiveSummary}
                  </p>
                </div>
              )}

              {preview.sections.map((sec, idx) => (
                <section key={idx} className="space-y-3 border-t border-white/10 pt-5">
                  <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">
                    {sec.heading}
                  </h3>
                  {sec.paragraphs.map((p, pi) => (
                    <p key={pi} className="text-sm leading-relaxed text-[#CBD5E1]">
                      {p}
                    </p>
                  ))}
                  {sec.bulletPoints && sec.bulletPoints.length > 0 && (
                    <ul className="list-disc list-inside space-y-1 text-sm text-[#CBD5E1]">
                      {sec.bulletPoints.map((b, bi) => (
                        <li key={bi}>{b}</li>
                      ))}
                    </ul>
                  )}
                  {sec.subheadings?.map((sub, si) => (
                    <div key={si} className="pt-2 space-y-2">
                      <h4 className="font-display text-sm font-semibold text-[#22D3EE]">
                        {sub.title}
                      </h4>
                      {sub.paragraphs.map((p, pi) => (
                        <p key={pi} className="text-sm leading-relaxed text-[#CBD5E1]">
                          {p}
                        </p>
                      ))}
                      {sub.bulletPoints && sub.bulletPoints.length > 0 && (
                        <ul className="list-disc list-inside space-y-1 text-sm text-[#CBD5E1]">
                          {sub.bulletPoints.map((b, bi) => (
                            <li key={bi}>{b}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}

                  {sec.table && sec.table.headers.length > 0 && (
                    <div className="overflow-x-auto rounded-lg border border-white/10">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#182231] text-[#A3E635]">
                          <tr>
                            {sec.table.headers.map((h, hi) => (
                              <th key={hi} className="px-3 py-2 font-semibold">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {sec.table.rows.map((row, ri) => (
                            <tr key={ri}>
                              {sec.table!.headers.map((_, ci) => (
                                <td key={ci} className="px-3 py-2 text-[#CBD5E1]">
                                  {row[ci] ?? '—'}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {sec.callout && (
                    <div className="rounded-lg bg-[#182231] px-4 py-3 text-xs text-[#22D3EE]">
                      {sec.callout}
                    </div>
                  )}
                </section>
              ))}
            </>
          ) : (
            <div className="py-12 text-center text-sm text-[#94A3B8]">
              {task.status === 'failed'
                ? `Tugas gagal sebelum menghasilkan dokumen: ${task.error_message || 'Error'}`
                : 'Dokumen sedang diproses oleh tim agen...'}
            </div>
          )}
        </div>

        {/* Side Column: Azril Muz QC Report + References Notes + Logs */}
        <div className="space-y-6">
          {preview?.qcSummary && (
            <div className="rounded-xl border border-white/10 bg-[#111827] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#A3E635]" />
                <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                  Laporan QC · Azril Muz
                </h3>
              </div>
              <p className="font-mono text-xs text-[#A3E635]">{preview.qcSummary.scoreLabel}</p>
              <div className="space-y-2 text-xs text-[#CBD5E1]">
                <p>
                  <span className="text-[#94A3B8]">Struktur: </span>
                  {preview.qcSummary.structureCheck}
                </p>
                <p>
                  <span className="text-[#94A3B8]">Tata Bahasa: </span>
                  {preview.qcSummary.grammarCheck}
                </p>
                <p>
                  <span className="text-[#94A3B8]">Validasi Sitasi: </span>
                  {preview.qcSummary.citationCheck}
                </p>
                <p className="rounded-lg bg-[#182231] p-2.5 text-[11px] text-[#94A3B8]">
                  {preview.qcSummary.similarityNote}
                </p>
                <p className="rounded-lg bg-[#182231] p-2.5 text-[11px] text-[#94A3B8]">
                  {preview.qcSummary.aiIndicationNote}
                </p>
              </div>
            </div>
          )}

          {revisions.length > 0 && (
            <div className="rounded-xl border border-amber-400/20 bg-[#111827] p-5 space-y-2">
              <h3 className="font-display text-sm font-semibold text-amber-300">
                Riwayat Revisi ({revisions.length})
              </h3>
              {revisions.map((rv) => (
                <div key={rv.id} className="text-xs text-[#CBD5E1] space-y-1">
                  <p className="font-mono text-[#94A3B8]">Revisi #{rv.revision_number}</p>
                  <ul className="list-disc list-inside">
                    {rv.issues.map((iss, i) => (
                      <li key={i}>{iss}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-xl border border-white/10 bg-[#111827] p-5 space-y-3">
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Catatan Referensi &amp; Sumber ({references.length})
            </h3>
            {references.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">
                Tidak ada catatan referensi khusus pada tugas ini.
              </p>
            ) : (
              <div className="space-y-3">
                {references.map((ref) => (
                  <div
                    key={ref.id}
                    className="border-t border-white/10 pt-2.5 first:border-t-0 first:pt-0 text-xs"
                  >
                    <p className="font-medium text-[#F8FAFC]">{ref.title}</p>
                    <p className="mt-0.5 text-[#94A3B8]">
                      {ref.authors} · {ref.publication_year ?? 'n.d.'} · {ref.journal}
                    </p>
                    {ref.source_url && (
                      <a
                        href={ref.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-[#22D3EE] hover:underline"
                      >
                        Buka Sumber <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-[#111827] p-5 space-y-2">
            <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
              Jejak Agen ({logs.length})
            </h3>
            <div className="max-h-56 overflow-y-auto space-y-1.5 text-[11px]">
              {logs.map((l) => (
                <div key={l.id} className="text-[#CBD5E1]">
                  <span className="font-mono text-[#64748B]">
                    {new Date(l.created_at).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>{' '}
                  — <span className="text-[#22D3EE]">{l.agent_name}</span>: {l.message}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
