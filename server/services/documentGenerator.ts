import type { Paragraph as DocxParagraph, Table as DocxTable } from 'docx';
import type { DocumentPreview, OutputFormat } from '../../src/types/company.js';

export interface GeneratedBufferResult {
  filename: string;
  mimeType: string;
  sizeBytes: number;
  buffer: Buffer;
}

function safeSlug(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'azriel-document'
  );
}

async function buildDocxBuffer(docData: DocumentPreview): Promise<Buffer> {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    Footer,
    Header,
    HeadingLevel,
    Packer,
    PageNumber,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import('docx');

  const children: Array<DocxParagraph | DocxTable> = [
    new Paragraph({
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: 'AZRIEL STARTUP · AI VIRTUAL WORKFORCE',
          bold: true,
          size: 18,
          color: '15803D',
        }),
      ],
    }),
    new Paragraph({
      heading: HeadingLevel.TITLE,
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: docData.title,
          bold: true,
          size: 40,
          color: '0F172A',
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: docData.subtitle,
          italics: true,
          size: 24,
          color: '475569',
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 320 },
      children: [
        new TextRun({
          text: `${docData.authorLine}  |  ${docData.dateLine}  |  Citation: ${docData.citationStyle}`,
          size: 20,
          color: '64748B',
        }),
      ],
    }),
  ];

  // Table of Contents
  if (docData.tableOfContents.length > 0) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 200, after: 120 },
        children: [new TextRun({ text: 'Daftar Isi / Table of Contents', bold: true, size: 28 })],
      }),
    );
    docData.tableOfContents.forEach((item, idx) => {
      children.push(
        new Paragraph({
          spacing: { after: 60 },
          children: [new TextRun({ text: `${idx + 1}. ${item}`, size: 22 })],
        }),
      );
    });
  }

  // Executive Summary
  if (docData.executiveSummary) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 280, after: 120 },
        children: [new TextRun({ text: 'Ringkasan Eksekutif', bold: true, size: 28 })],
      }),
      new Paragraph({
        spacing: { after: 180, line: 300 },
        children: [new TextRun({ text: docData.executiveSummary, size: 22 })],
      }),
    );
  }

  // Sections
  for (const sec of docData.sections) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 300, after: 120 },
        children: [new TextRun({ text: sec.heading, bold: true, size: 28, color: '0F172A' })],
      }),
    );

    for (const p of sec.paragraphs) {
      children.push(
        new Paragraph({
          spacing: { after: 140, line: 300 },
          children: [new TextRun({ text: p, size: 22 })],
        }),
      );
    }

    if (sec.bulletPoints && sec.bulletPoints.length > 0) {
      for (const b of sec.bulletPoints) {
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 80 },
            children: [new TextRun({ text: b, size: 22 })],
          }),
        );
      }
    }

    if (sec.subheadings) {
      for (const sub of sec.subheadings) {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 200, after: 100 },
            children: [new TextRun({ text: sub.title, bold: true, size: 24, color: '1E293B' })],
          }),
        );
        for (const p of sub.paragraphs) {
          children.push(
            new Paragraph({
              spacing: { after: 120, line: 280 },
              children: [new TextRun({ text: p, size: 22 })],
            }),
          );
        }
        for (const b of sub.bulletPoints ?? []) {
          children.push(
            new Paragraph({
              bullet: { level: 0 },
              spacing: { after: 60 },
              children: [new TextRun({ text: b, size: 22 })],
            }),
          );
        }
      }
    }

    if (sec.table && sec.table.headers.length > 0) {
      const headerRow = new TableRow({
        tableHeader: true,
        children: sec.table.headers.map(
          (h) =>
            new TableCell({
              shading: { fill: '0F172A', type: ShadingType.CLEAR },
              children: [
                new Paragraph({
                  children: [new TextRun({ text: h, bold: true, color: 'FFFFFF', size: 20 })],
                }),
              ],
            }),
        ),
      });

      const bodyRows = sec.table.rows.map(
        (row) =>
          new TableRow({
            children: sec.table!.headers.map(
              (_, colIdx) =>
                new TableCell({
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: row[colIdx] ?? '-', size: 20 })],
                    }),
                  ],
                }),
            ),
          }),
      );

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
            bottom: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
            left: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
            right: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
            insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
            insideVertical: { style: BorderStyle.SINGLE, size: 1, color: 'E2E8F0' },
          },
          rows: [headerRow, ...bodyRows],
        }),
        new Paragraph({ spacing: { after: 160 }, children: [] }),
      );
    }

    if (sec.callout) {
      children.push(
        new Paragraph({
          spacing: { before: 100, after: 160 },
          shading: { fill: 'F1F5F9', type: ShadingType.CLEAR },
          children: [
            new TextRun({ text: 'Catatan Penting: ', bold: true, size: 21 }),
            new TextRun({ text: sec.callout, italics: true, size: 21 }),
          ],
        }),
      );
    }
  }

  // References
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 320, after: 120 },
      children: [new TextRun({ text: `Daftar Pustaka (${docData.citationStyle})`, bold: true, size: 28 })],
    }),
  );
  if (docData.references.length > 0) {
    for (const ref of docData.references) {
      children.push(
        new Paragraph({
          spacing: { after: 100 },
          children: [new TextRun({ text: ref, size: 20 })],
        }),
      );
    }
  } else {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'Tidak ada referensi eksternal khusus yang dilampirkan untuk dokumen ini.',
            italics: true,
            size: 20,
          }),
        ],
      }),
    );
  }

  const doc = new Document({
    sections: [
      {
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `${docData.title} · AZRIEL STARTUP`,
                    size: 16,
                    color: '94A3B8',
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: 'Halaman ', size: 16, color: '64748B' }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '64748B' }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}

async function buildPdfBuffer(docData: DocumentPreview): Promise<Buffer> {
  const pdfkitMod = await import('pdfkit');
  const PDFDocument = (pdfkitMod.default ?? pdfkitMod) as typeof import('pdfkit');
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({ margin: 54, size: 'A4', bufferPages: true });
    const chunks: Buffer[] = [];
    pdf.on('data', (chunk: Buffer) => chunks.push(chunk));
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', reject);

    // Header band
    pdf.rect(0, 0, pdf.page.width, 18).fill('#0F172A');
    pdf.rect(0, 18, pdf.page.width, 3).fill('#84CC16');

    pdf.moveDown(1.5);
    pdf.fillColor('#15803D').fontSize(9).font('Helvetica-Bold').text('AZRIEL STARTUP · AI VIRTUAL WORKFORCE');
    pdf.moveDown(0.4);
    pdf.fillColor('#0F172A').fontSize(20).font('Helvetica-Bold').text(docData.title);
    pdf.moveDown(0.3);
    pdf.fillColor('#475569').fontSize(11).font('Helvetica-Oblique').text(docData.subtitle);
    pdf.moveDown(0.4);
    pdf
      .fillColor('#64748B')
      .fontSize(9)
      .font('Helvetica')
      .text(`${docData.authorLine}  |  ${docData.dateLine}  |  Sitasi: ${docData.citationStyle}`);

    pdf.moveDown(0.8);
    pdf.moveTo(54, pdf.y).lineTo(pdf.page.width - 54, pdf.y).strokeColor('#CBD5E1').stroke();
    pdf.moveDown(0.8);

    if (docData.tableOfContents.length > 0) {
      pdf.fillColor('#0F172A').fontSize(13).font('Helvetica-Bold').text('Daftar Isi');
      pdf.moveDown(0.3);
      docData.tableOfContents.forEach((item, idx) => {
        pdf.fillColor('#334155').fontSize(10).font('Helvetica').text(`${idx + 1}. ${item}`);
      });
      pdf.moveDown(0.8);
    }

    if (docData.executiveSummary) {
      pdf.fillColor('#0F172A').fontSize(13).font('Helvetica-Bold').text('Ringkasan Eksekutif');
      pdf.moveDown(0.3);
      pdf.fillColor('#1E293B').fontSize(10.5).font('Helvetica').text(docData.executiveSummary, { lineGap: 3 });
      pdf.moveDown(0.8);
    }

    for (const sec of docData.sections) {
      if (pdf.y > pdf.page.height - 130) pdf.addPage();
      pdf.fillColor('#0F172A').fontSize(13).font('Helvetica-Bold').text(sec.heading);
      pdf.moveDown(0.35);

      for (const p of sec.paragraphs) {
        pdf.fillColor('#1E293B').fontSize(10.5).font('Helvetica').text(p, { lineGap: 3 });
        pdf.moveDown(0.4);
      }

      if (sec.bulletPoints && sec.bulletPoints.length > 0) {
        for (const b of sec.bulletPoints) {
          pdf.fillColor('#1E293B').fontSize(10).font('Helvetica').text(`•  ${b}`, { indent: 12, lineGap: 2 });
        }
        pdf.moveDown(0.4);
      }

      for (const sub of sec.subheadings ?? []) {
        if (pdf.y > pdf.page.height - 100) pdf.addPage();
        pdf.fillColor('#1E293B').fontSize(11.5).font('Helvetica-Bold').text(sub.title);
        pdf.moveDown(0.25);
        for (const p of sub.paragraphs) {
          pdf.fillColor('#334155').fontSize(10).font('Helvetica').text(p, { lineGap: 2.5 });
          pdf.moveDown(0.35);
        }
        for (const b of sub.bulletPoints ?? []) {
          pdf.fillColor('#334155').fontSize(9.5).font('Helvetica').text(`•  ${b}`, { indent: 12 });
        }
        pdf.moveDown(0.3);
      }

      if (sec.table && sec.table.headers.length > 0) {
        const colWidth = (pdf.page.width - 108) / sec.table.headers.length;
        if (pdf.y > pdf.page.height - 120) pdf.addPage();

        let yPos = pdf.y;
        pdf.rect(54, yPos, pdf.page.width - 108, 20).fill('#0F172A');
        sec.table.headers.forEach((h, i) => {
          pdf
            .fillColor('#FFFFFF')
            .fontSize(8.5)
            .font('Helvetica-Bold')
            .text(h.slice(0, 28), 58 + i * colWidth, yPos + 6, { width: colWidth - 8, ellipsis: true });
        });
        yPos += 20;

        for (const row of sec.table.rows.slice(0, 14)) {
          if (yPos > pdf.page.height - 80) {
            pdf.addPage();
            yPos = 54;
          }
          pdf.rect(54, yPos, pdf.page.width - 108, 22).strokeColor('#E2E8F0').stroke();
          sec.table.headers.forEach((_, i) => {
            pdf
              .fillColor('#1E293B')
              .fontSize(8)
              .font('Helvetica')
              .text((row[i] ?? '-').slice(0, 36), 58 + i * colWidth, yPos + 6, {
                width: colWidth - 8,
                ellipsis: true,
              });
          });
          yPos += 22;
        }
        pdf.y = yPos + 10;
      }

      if (sec.callout) {
        pdf.fillColor('#0F766E').fontSize(9.5).font('Helvetica-Oblique').text(`Catatan: ${sec.callout}`, { indent: 10 });
        pdf.moveDown(0.5);
      }
      pdf.moveDown(0.4);
    }

    if (pdf.y > pdf.page.height - 130) pdf.addPage();
    pdf.fillColor('#0F172A').fontSize(13).font('Helvetica-Bold').text(`Daftar Pustaka (${docData.citationStyle})`);
    pdf.moveDown(0.35);
    if (docData.references.length > 0) {
      for (const ref of docData.references) {
        pdf.fillColor('#334155').fontSize(9.5).font('Helvetica').text(ref, { lineGap: 2 });
        pdf.moveDown(0.3);
      }
    } else {
      pdf.fillColor('#64748B').fontSize(9.5).font('Helvetica-Oblique').text('Tidak ada referensi eksternal khusus yang dilampirkan.');
    }

    const pages = pdf.bufferedPageRange();
    for (let i = 0; i < pages.count; i++) {
      pdf.switchToPage(i);
      pdf
        .fillColor('#94A3B8')
        .fontSize(8)
        .font('Helvetica')
        .text(`AZRIEL STARTUP · Halaman ${i + 1} dari ${pages.count}`, 54, pdf.page.height - 34, {
          align: 'center',
          width: pdf.page.width - 108,
        });
    }

    pdf.end();
  });
}

async function buildPptxBuffer(docData: DocumentPreview): Promise<Buffer> {
  const pptxMod = (await import('pptxgenjs')) as unknown as {
    default?: typeof import('pptxgenjs').default;
  };
  const PptxGen = (pptxMod.default ?? pptxMod) as unknown as new () => import('pptxgenjs').default;
  const pptx = new PptxGen();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'AZRIEL STARTUP';
  pptx.title = docData.title;

  // Title Slide
  const titleSlide = pptx.addSlide();
  titleSlide.background = { color: '090D14' };
  titleSlide.addText('AZRIEL STARTUP · AI VIRTUAL WORKFORCE', {
    x: 0.7,
    y: 0.9,
    w: 11.5,
    h: 0.4,
    fontSize: 12,
    bold: true,
    color: 'A3E635',
  });
  titleSlide.addText(docData.title, {
    x: 0.7,
    y: 1.8,
    w: 11.5,
    h: 1.6,
    fontSize: 34,
    bold: true,
    color: 'F8FAFC',
  });
  titleSlide.addText(docData.subtitle, {
    x: 0.7,
    y: 3.6,
    w: 11.5,
    h: 0.8,
    fontSize: 16,
    color: '22D3EE',
  });
  titleSlide.addText(`${docData.authorLine} · ${docData.dateLine}`, {
    x: 0.7,
    y: 6.4,
    w: 11.5,
    h: 0.4,
    fontSize: 11,
    color: '94A3B8',
  });

  // Executive Summary Slide
  if (docData.executiveSummary) {
    const sumSlide = pptx.addSlide();
    sumSlide.background = { color: '111827' };
    sumSlide.addText('Ringkasan Eksekutif', {
      x: 0.7,
      y: 0.5,
      w: 11.5,
      h: 0.6,
      fontSize: 24,
      bold: true,
      color: 'A3E635',
    });
    sumSlide.addText(docData.executiveSummary, {
      x: 0.7,
      y: 1.4,
      w: 11.5,
      h: 4.8,
      fontSize: 15,
      color: 'F8FAFC',
      valign: 'top',
    });
  }

  // Content Slides
  for (const sec of docData.sections) {
    const slide = pptx.addSlide();
    slide.background = { color: '111827' };
    slide.addText(sec.heading, {
      x: 0.7,
      y: 0.5,
      w: 11.5,
      h: 0.6,
      fontSize: 22,
      bold: true,
      color: '22D3EE',
    });

    const bullets = [
      ...sec.paragraphs.map((p) => ({ text: p, options: { bullet: false, breakLine: true } })),
      ...(sec.bulletPoints ?? []).map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
    ].slice(0, 10);

    if (bullets.length > 0) {
      slide.addText(bullets, {
        x: 0.7,
        y: 1.3,
        w: sec.table ? 6.2 : 11.5,
        h: 5.2,
        fontSize: 13,
        color: 'F8FAFC',
        valign: 'top',
      });
    }

    if (sec.table && sec.table.headers.length > 0) {
      const tableData = [
        sec.table.headers.map((h) => ({ text: h, options: { bold: true, fill: { color: '1E293B' }, color: 'A3E635' } })),
        ...sec.table.rows.slice(0, 6).map((r) =>
          sec.table!.headers.map((_, idx) => ({
            text: r[idx] ?? '-',
            options: { fill: { color: '0F172A' }, color: 'F8FAFC' },
          })),
        ),
      ];
      slide.addTable(tableData, {
        x: bullets.length > 0 ? 7.1 : 0.7,
        y: 1.3,
        w: bullets.length > 0 ? 5.5 : 11.5,
        fontSize: 10,
        border: { pt: 1, color: '334155' },
      });
    }
  }

  // References Slide
  const refSlide = pptx.addSlide();
  refSlide.background = { color: '090D14' };
  refSlide.addText(`Daftar Pustaka (${docData.citationStyle})`, {
    x: 0.7,
    y: 0.5,
    w: 11.5,
    h: 0.6,
    fontSize: 22,
    bold: true,
    color: 'A3E635',
  });
  refSlide.addText(
    docData.references.length > 0
      ? docData.references.join('\n\n')
      : 'Tidak ada referensi eksternal khusus yang dilampirkan.',
    {
      x: 0.7,
      y: 1.3,
      w: 11.5,
      h: 5.5,
      fontSize: 11,
      color: 'CBD5E1',
      valign: 'top',
    },
  );

  const out = await pptx.write({ outputType: 'nodebuffer' });
  return Buffer.isBuffer(out) ? out : Buffer.from(out as ArrayBuffer);
}

async function buildXlsxBuffer(docData: DocumentPreview): Promise<Buffer> {
  const xlsxMod = await import('xlsx');
  const XLSX = (xlsxMod.default ?? xlsxMod) as typeof import('xlsx');
  const wb = XLSX.utils.book_new();

  const overviewRows = [
    ['Title', docData.title],
    ['Subtitle', docData.subtitle],
    ['Author', docData.authorLine],
    ['Date', docData.dateLine],
    ['Citation Style', docData.citationStyle],
    ['Executive Summary', docData.executiveSummary],
  ];
  const wsOverview = XLSX.utils.aoa_to_sheet(overviewRows);
  XLSX.utils.book_append_sheet(wb, wsOverview, 'Overview');

  const contentRows: string[][] = [['Section', 'Type', 'Content']];
  for (const sec of docData.sections) {
    for (const p of sec.paragraphs) contentRows.push([sec.heading, 'Paragraph', p]);
    for (const b of sec.bulletPoints ?? []) contentRows.push([sec.heading, 'Bullet', b]);
  }
  const wsContent = XLSX.utils.aoa_to_sheet(contentRows);
  XLSX.utils.book_append_sheet(wb, wsContent, 'Content');

  let tableIndex = 1;
  for (const sec of docData.sections) {
    if (sec.table && sec.table.headers.length > 0) {
      const sheetData = [sec.table.headers, ...sec.table.rows];
      const wsTable = XLSX.utils.aoa_to_sheet(sheetData);
      XLSX.utils.book_append_sheet(wb, wsTable, `Table_${tableIndex++}`);
    }
  }

  const refRows = [['No', 'Formatted Citation'], ...docData.references.map((r, i) => [String(i + 1), r])];
  const wsRefs = XLSX.utils.aoa_to_sheet(refRows);
  XLSX.utils.book_append_sheet(wb, wsRefs, 'References');

  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

function buildTxtBuffer(docData: DocumentPreview): Buffer {
  const lines: string[] = [
    '============================================================',
    'AZRIEL STARTUP · AI VIRTUAL WORKFORCE',
    '============================================================',
    `JUDUL   : ${docData.title}`,
    `SUBJUDUL: ${docData.subtitle}`,
    `PENULIS : ${docData.authorLine}`,
    `TANGGAL : ${docData.dateLine}`,
    `SITASI  : ${docData.citationStyle}`,
    '============================================================',
    '',
    'RINGKASAN EKSEKUTIF',
    '-------------------',
    docData.executiveSummary,
    '',
  ];

  for (const sec of docData.sections) {
    lines.push(sec.heading.toUpperCase());
    lines.push('-'.repeat(Math.min(sec.heading.length, 60)));
    for (const p of sec.paragraphs) lines.push(p, '');
    for (const b of sec.bulletPoints ?? []) lines.push(`  * ${b}`);
    if (sec.bulletPoints?.length) lines.push('');
    if (sec.table) {
      lines.push(sec.table.headers.join(' | '));
      lines.push(sec.table.headers.map(() => '---').join(' | '));
      for (const r of sec.table.rows) lines.push(r.join(' | '));
      lines.push('');
    }
    if (sec.callout) lines.push(`[Catatan]: ${sec.callout}`, '');
  }

  lines.push(`DAFTAR PUSTAKA (${docData.citationStyle})`);
  lines.push('------------------------------------------------------------');
  if (docData.references.length > 0) {
    docData.references.forEach((r) => lines.push(r, ''));
  } else {
    lines.push('Tidak ada referensi eksternal khusus yang dilampirkan.');
  }

  return Buffer.from(lines.join('\n'), 'utf8');
}

export async function generateDocumentBuffer(params: {
  format: OutputFormat;
  document: DocumentPreview;
  version: number;
}): Promise<GeneratedBufferResult> {
  const slug = safeSlug(params.document.title);
  const ext = params.format.toLowerCase();
  const filename = `${slug}-v${params.version}.${ext}`;

  let buffer: Buffer;
  let mimeType: string;

  switch (params.format) {
    case 'DOCX':
      buffer = await buildDocxBuffer(params.document);
      mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      break;
    case 'PDF':
      buffer = await buildPdfBuffer(params.document);
      mimeType = 'application/pdf';
      break;
    case 'PPTX':
      buffer = await buildPptxBuffer(params.document);
      mimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
      break;
    case 'XLSX':
      buffer = await buildXlsxBuffer(params.document);
      mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      break;
    case 'TXT':
    default:
      buffer = buildTxtBuffer(params.document);
      mimeType = 'text/plain; charset=utf-8';
      break;
  }

  return {
    filename,
    mimeType,
    sizeBytes: buffer.byteLength,
    buffer,
  };
}
