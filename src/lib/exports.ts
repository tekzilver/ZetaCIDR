import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { EnrichmentData, GroupSummary, PairAnalysis, ParsedEntry } from './types';

export type ExportFormat = 'pdf' | 'markdown' | 'json' | 'csv';

interface ExportContext {
  entries: ParsedEntry[];
  summary: GroupSummary;
  pairs: PairAnalysis[];
  enrichment: Record<string, EnrichmentData>;
  targetMaskLabel: string;
}

const BRAND_LINE = 'ZetaCIDR — Powered by Tekzilver';

function makeReportId(now: Date): string {
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
  const timePart = now.toISOString().slice(11, 19).replace(/:/g, '');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `ZETA-${datePart}-${timePart}-${rand}`;
}

async function computeSha256Hex(text: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const encoded = new TextEncoder().encode(text);
      const digest = await window.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
    } catch {
      // fall through
    }
  }
  return 'UNAVAILABLE-IN-THIS-BROWSER-CONTEXT';
}

function triggerDownload(filename: string, content: BlobPart, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function drawZetaVectorLogo(doc: jsPDF, x: number, y: number, size: number) {
  // Glossy obsidian rounded badge
  doc.setFillColor(10, 22, 28);
  doc.setDrawColor(45, 212, 191);
  doc.setLineWidth(0.5);
  doc.roundedRect(x, y, size, size, 2.2, 2.2, 'FD');

  // Crisp Z bars scaled proportionally to size
  const pad = size * 0.24;
  const x1 = x + pad;
  const x2 = x + size - pad;
  const y1 = y + pad;
  const y2 = y + size - pad;
  const t = size * 0.14;

  // Top bar (teal)
  doc.setFillColor(45, 212, 191);
  doc.rect(x1, y1, x2 - x1, t, 'F');
  // Bottom bar (emerald-teal)
  doc.setFillColor(16, 185, 129);
  doc.rect(x1, y2 - t, x2 - x1, t, 'F');
  // Diagonal stroke (bright ice-white/teal)
  doc.setDrawColor(235, 252, 249);
  doc.setLineWidth(size * 0.12);
  doc.line(x2 - t * 0.4, y1 + t * 0.45, x1 + t * 0.4, y2 - t * 0.45);
  // Subtle gold accent corner dot
  doc.setFillColor(228, 193, 119);
  doc.circle(x2, y2 - t * 0.5, size * 0.055, 'F');
}

function canonicalPayloadText(ctx: ExportContext, reportId: string, utcIso: string): string {
  return JSON.stringify({
    brand: BRAND_LINE,
    reportId,
    generatedAtUtc: utcIso,
    targetMask: ctx.targetMaskLabel,
    verdict: ctx.summary.verdictTitle,
    enclosingCidr: ctx.summary.enclosingCidr,
    endpoints: ctx.entries.map((e) => ({
      canonicalCidr: e.canonicalCidr,
      label: e.label,
      bgpPrefix: ctx.enrichment[e.id]?.bgpPrefix ?? null,
      asn: ctx.enrichment[e.id]?.asn ?? null,
      org: ctx.enrichment[e.id]?.org ?? null,
      rdapCidr: ctx.enrichment[e.id]?.rdapCidr ?? null,
    })),
  });
}

export async function exportZetaReport(
  format: ExportFormat,
  ctx: ExportContext
): Promise<{ reportId: string; sha256: string }> {
  const now = new Date();
  const utcIso = now.toISOString();
  const localStr = now.toString();
  const stamp = utcIso.slice(0, 10);
  const reportId = makeReportId(now);
  const sha256 = await computeSha256Hex(canonicalPayloadText(ctx, reportId, utcIso));
  const sourcesUsed = Array.from(
    new Set(
      ctx.entries.flatMap((e) => ctx.enrichment[e.id]?.sourceTrail ?? ['Local CIDR Engine'])
    )
  ).join(', ');

  if (format === 'json') {
    const payload = {
      application: 'ZetaCIDR',
      attribution: 'Powered by Tekzilver',
      reportId,
      generatedAtUtc: utcIso,
      generatedAtLocal: localStr,
      integritySha256: sha256,
      dataSources: sourcesUsed,
      targetSubnetMask: ctx.targetMaskLabel,
      verdict: {
        title: ctx.summary.verdictTitle,
        technicalSummary: ctx.summary.verdictDetail,
        plainEnglishExplanation: ctx.summary.plainEnglish,
        attributionCaveat: ctx.summary.attributionCaveat,
      },
      supernetSummary: {
        enclosingCidr: ctx.summary.enclosingCidr,
        commonPrefix: ctx.summary.commonPrefix,
        maxBits: ctx.summary.maxBits,
        subnetMask: ctx.summary.subnetMask,
        wildcardMask: ctx.summary.wildcardMask,
        totalAddresses: ctx.summary.totalAddressesFormatted,
        usableRange:
          ctx.summary.firstUsable && ctx.summary.lastUsable
            ? `${ctx.summary.firstUsable} – ${ctx.summary.lastUsable}`
            : null,
        sharedAsn: ctx.summary.sharedAsn,
        sharedOrg: ctx.summary.sharedOrg,
      },
      endpoints: ctx.entries.map((e, idx) => ({
        index: idx + 1,
        input: e.raw,
        label: e.label || null,
        normalizedCidr: e.canonicalCidr,
        ipVersion: `IPv${e.version}`,
        scope: e.scopeLabel,
        registry: ctx.enrichment[e.id] ?? null,
      })),
      pairwiseComparisons: ctx.pairs.map((p) => ({
        endpointA: ctx.entries[p.aIndex]?.canonicalCidr,
        endpointB: ctx.entries[p.bIndex]?.canonicalCidr,
        verdict: p.headline,
        commonPrefix: `${p.commonPrefix}/${p.maxBits}`,
        enclosingCidr: p.enclosingCidr,
        addressDistance: p.distanceFormatted,
        explanation: p.reason,
      })),
    };
    triggerDownload(
      `ZetaCIDR-${reportId}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
    return { reportId, sha256 };
  }

  if (format === 'csv') {
    const metaLines = [
      `"ZetaCIDR - IP Network & Subnet Comparison Report"`,
      `"Powered by Tekzilver"`,
      `"Report ID","${reportId}"`,
      `"Generated (UTC)","${utcIso}"`,
      `"Target Subnet Mask","${ctx.targetMaskLabel}"`,
      `"Verdict","${ctx.summary.verdictTitle.replace(/"/g, '""')}"`,
      `"What This Means","${ctx.summary.plainEnglish.replace(/"/g, '""')}"`,
      `"Attribution Caveat","${ctx.summary.attributionCaveat.replace(/"/g, '""')}"`,
      `"SHA-256 Integrity Digest","${sha256}"`,
      `"Data Sources","${sourcesUsed.replace(/"/g, '""')}"`,
      ``,
    ];

    const header = [
      'Index',
      'Endpoint',
      'Label',
      'Version',
      'Scope',
      'BGP Prefix',
      'ASN',
      'Organization',
      'RDAP Block',
      'Location',
    ];
    const rows = ctx.entries.map((e, i) => {
      const d = ctx.enrichment[e.id];
      const loc = [d?.city, d?.countryCode ?? d?.country].filter(Boolean).join(', ');
      return [
        i + 1,
        e.canonicalCidr,
        e.label,
        `IPv${e.version}`,
        e.scopeLabel,
        d?.bgpPrefix ?? '',
        d?.asn ?? '',
        d?.org ?? d?.isp ?? '',
        d?.rdapCidr ?? '',
        loc,
      ]
        .map((c) => `"${String(c).replace(/"/g, '""')}"`)
        .join(',');
    });

    const footerLines = [
      ``,
      `"Generated by ZetaCIDR | Powered by Tekzilver | Report ID: ${reportId}"`,
    ];

    const csvContent = `\uFEFF${[...metaLines, header.join(','), ...rows, ...footerLines].join('\n')}`;
    triggerDownload(
      `ZetaCIDR-${reportId}.csv`,
      csvContent,
      'text/csv;charset=utf-8'
    );
    return { reportId, sha256 };
  }

  if (format === 'markdown') {
    const md = [
      `# ZetaCIDR — IP Relationship & Subnet Analysis Report`,
      `**Powered by Tekzilver**`,
      ``,
      `| Field | Value |`,
      `|-------|-------|`,
      `| Report ID | \`${reportId}\` |`,
      `| Generated (UTC) | \`${utcIso}\` |`,
      `| Target Subnet Mask | \`${ctx.targetMaskLabel}\` |`,
      `| Data Sources | ${sourcesUsed} |`,
      `| Integrity (SHA-256) | \`${sha256}\` |`,
      ``,
      `## Executive Verdict: ${ctx.summary.verdictTitle}`,
      ``,
      `**Technical Finding:** ${ctx.summary.verdictDetail}`,
      ``,
      `**What This Means:** ${ctx.summary.plainEnglish}`,
      ``,
      `> **Attribution & Evidentiary Notice:** ${ctx.summary.attributionCaveat}`,
      ``,
      `- **Enclosing Supernet:** \`${ctx.summary.enclosingCidr ?? 'N/A'}\``,
      `- **Shared Prefix:** ${ctx.summary.commonPrefix !== null ? `${ctx.summary.commonPrefix}/${ctx.summary.maxBits} bits` : 'Mixed IP families'}`,
      `- **Address Span:** ${ctx.summary.totalAddressesFormatted}`,
      ctx.summary.sharedAsn
        ? `- **Shared ASN / Org:** ${ctx.summary.sharedAsn}${ctx.summary.sharedOrg ? ` (${ctx.summary.sharedOrg})` : ''}`
        : null,
      ``,
      `## Compared Endpoints`,
      ``,
      `| # | Address / CIDR | Label | Scope | BGP Prefix | ASN / Org | RDAP Block |`,
      `|---|----------------|-------|-------|------------|-----------|------------|`,
      ...ctx.entries.map((e, i) => {
        const d = ctx.enrichment[e.id];
        return `| ${i + 1} | \`${e.canonicalCidr}\` | ${e.label || '—'} | ${e.scopeLabel} | ${d?.bgpPrefix ?? '—'} | ${[d?.asn, d?.org ?? d?.isp].filter(Boolean).join(' ') || '—'} | ${d?.rdapCidr ?? '—'} |`;
      }),
      ``,
      `## Pairwise Findings`,
      ``,
      ...ctx.pairs.map(
        (p) =>
          `- **${ctx.entries[p.aIndex]?.normalizedIp} ↔ ${ctx.entries[p.bIndex]?.normalizedIp}** — ${p.headline} (\`${p.enclosingCidr}\`, ${p.commonPrefix}/${p.maxBits} shared bits, distance ${p.distanceFormatted}). ${p.reason}`
      ),
      ``,
      `---`,
      `*Report generated client-side by **ZetaCIDR** · **Powered by Tekzilver** · ${stamp}*`,
    ]
      .filter((line) => line !== null)
      .join('\n');

    triggerDownload(`ZetaCIDR-${reportId}.md`, md, 'text/markdown');
    return { reportId, sha256 };
  }

  // Branded Forensic-Grade PDF Report (suitable for law enforcement & cybersecurity professionals)
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageWidth - margin * 2;

  // Obsidian header banner
  doc.setFillColor(7, 14, 19);
  doc.rect(0, 0, pageWidth, 34, 'F');
  // Subtle emerald-teal & gold accent bar under banner
  doc.setFillColor(45, 212, 191);
  doc.rect(0, 34, pageWidth * 0.72, 1.4, 'F');
  doc.setFillColor(228, 193, 119);
  doc.rect(pageWidth * 0.72, 34, pageWidth * 0.28, 1.4, 'F');

  // Vector Z logo
  drawZetaVectorLogo(doc, margin, 9, 16);

  // Header brand typography
  doc.setTextColor(242, 250, 249);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('ZetaCIDR', margin + 20, 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(153, 246, 228);
  doc.text('IP Relationship, Subnet & Registry Analysis Report', margin + 20, 23);

  doc.setFontSize(8.5);
  doc.setTextColor(228, 193, 119);
  doc.text('Powered by Tekzilver', margin + 20, 28);

  // Right-side Report ID pill box
  doc.setTextColor(200, 220, 218);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('REPORT REFERENCE', pageWidth - margin, 14, { align: 'right' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text(reportId, pageWidth - margin, 19.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(155, 178, 176);
  doc.text(`Generated UTC: ${utcIso.replace('T', ' ').slice(0, 19)}Z`, pageWidth - margin, 25, {
    align: 'right',
  });
  doc.text(`Mask Evaluated: ${ctx.targetMaskLabel}`, pageWidth - margin, 29, {
    align: 'right',
  });

  let y = 42;

  // Report Integrity / Chain-of-Custody Metadata strip
  doc.setFillColor(242, 247, 246);
  doc.setDrawColor(204, 221, 219);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, 18, 1.8, 1.8, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(40, 72, 70);
  doc.text('REPORT INTEGRITY DIGEST (SHA-256)', margin + 4, y + 5.5);
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(15, 29, 34);
  doc.text(sha256, margin + 4, y + 10.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(75, 96, 95);
  doc.text(`Data Sources: ${sourcesUsed}`, margin + 4, y + 14.8);
  doc.text(`Local Time: ${localStr.slice(0, 31)}`, pageWidth - margin - 4, y + 14.8, {
    align: 'right',
  });

  y += 24;

  // Executive Verdict Card
  const verdictAccent: [number, number, number] =
    ctx.summary.verdictTone === 'strong'
      ? [13, 148, 136]
      : ctx.summary.verdictTone === 'moderate'
        ? [180, 134, 42]
        : ctx.summary.verdictTone === 'info'
          ? [2, 132, 199]
          : [71, 85, 105];

  // Set exact fonts & sizes BEFORE measuring wrapped lines so jsPDF wraps accurately
  const boxTextW = contentW - 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  const titleLines = doc.splitTextToSize(ctx.summary.verdictTitle, boxTextW);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  const techLines = doc.splitTextToSize(ctx.summary.verdictDetail, boxTextW);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.6);
  const plainLines = doc.splitTextToSize(ctx.summary.plainEnglish, boxTextW);

  const lineHTitle = 5.4;
  const lineHTech = 4.1;
  const lineHPlain = 4.1;
  const verdictBoxH =
    11 +
    titleLines.length * lineHTitle +
    1.5 +
    techLines.length * lineHTech +
    4.5 +
    3.8 +
    plainLines.length * lineHPlain +
    3.5;

  doc.setFillColor(248, 251, 251);
  doc.setDrawColor(verdictAccent[0], verdictAccent[1], verdictAccent[2]);
  doc.setLineWidth(0.5);
  doc.roundedRect(margin, y, contentW, verdictBoxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(verdictAccent[0], verdictAccent[1], verdictAccent[2]);
  doc.text('COMPARISON VERDICT', margin + 5, y + 6.2);

  let innerY = y + 12.2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(12, 24, 30);
  doc.text(titleLines, margin + 5, innerY);
  innerY += titleLines.length * lineHTitle + 1.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(55, 72, 74);
  doc.text(techLines, margin + 5, innerY);
  innerY += techLines.length * lineHTech + 3.2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(13, 118, 109);
  doc.text('What this means:', margin + 5, innerY);
  innerY += 4.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.6);
  doc.setTextColor(25, 42, 46);
  doc.text(plainLines, margin + 5, innerY);

  y += verdictBoxH + 6;

  // 4-Column Summary Metrics Row
  const metrics: Array<{ label: string; value: string; sub?: string }> = [
    {
      label: 'Enclosing Supernet',
      value: ctx.summary.enclosingCidr ?? 'Cross-family',
    },
    {
      label: 'Shared Prefix',
      value:
        ctx.summary.commonPrefix !== null
          ? `${ctx.summary.commonPrefix} / ${ctx.summary.maxBits} bits`
          : '—',
    },
    {
      label: 'Address Span',
      value: ctx.summary.totalAddressesFormatted,
    },
    {
      label: 'Shared Registry / ASN',
      value:
        ctx.summary.allSameAsn && ctx.summary.sharedAsn
          ? ctx.summary.sharedAsn
          : ctx.summary.allPrivate
            ? 'RFC Private'
            : ctx.summary.distinctAsnCount > 1
              ? `${ctx.summary.distinctAsnCount} Distinct ASNs`
              : 'See Table',
      sub:
        ctx.summary.allSameAsn && ctx.summary.sharedOrg
          ? ctx.summary.sharedOrg
          : undefined,
    },
  ];

  const colW = (contentW - 6) / 4;
  metrics.forEach((metric, idx) => {
    const mx = margin + idx * (colW + 2);
    const cardH = 17;
    doc.setFillColor(244, 248, 248);
    doc.setDrawColor(214, 227, 226);
    doc.setLineWidth(0.25);
    doc.roundedRect(mx, y, colW, cardH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(88, 108, 108);
    doc.text(metric.label, mx + 3, y + 5.1);

    doc.setFont('courier', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(12, 24, 30);
    const valLine = doc.splitTextToSize(metric.value, colW - 6)[0] ?? metric.value;
    doc.text(valLine, mx + 3, y + 10.6);

    if (metric.sub) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(92, 112, 112);
      const subLines = doc.splitTextToSize(metric.sub, colW - 6);
      const subText = subLines.length > 1 ? `${subLines[0].slice(0, -3)}...` : subLines[0];
      doc.text(subText, mx + 3, y + 14.4);
    }
  });

  y += 23;

  // Endpoint & Registry Ledger Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(14, 28, 34);
  doc.text('1. Endpoint & Public Registry Ledger', margin, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['#', 'Address / CIDR', 'Label', 'Scope', 'BGP Prefix', 'ASN / Organization', 'RDAP Block', 'Location']],
    body: ctx.entries.map((e, i) => {
      const d = ctx.enrichment[e.id];
      const orgStr = [d?.asn, d?.org ?? d?.isp ?? d?.rdapName].filter(Boolean).join(' ') || (e.isPublicRoutable ? '—' : 'Local RFC');
      const locStr = [d?.city, d?.countryCode ?? d?.country].filter(Boolean).join(', ') || '—';
      return [
        String(i + 1),
        e.canonicalCidr,
        e.label || '—',
        `IPv${e.version} · ${e.scopeLabel}`,
        d?.bgpPrefix ?? (e.isPublicRoutable ? '—' : 'Local'),
        orgStr,
        d?.rdapCidr ?? '—',
        locStr,
      ];
    }),
    styles: {
      fontSize: 7.4,
      cellPadding: 2.2,
      textColor: [24, 38, 44],
      lineColor: [222, 232, 231],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [11, 27, 33],
      textColor: [240, 250, 248],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [247, 251, 250],
    },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      1: { font: 'courier', cellWidth: 27 },
      4: { font: 'courier', cellWidth: 23 },
      6: { font: 'courier', cellWidth: 22 },
    },
  });

  const afterEndpointY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 30;
  y = afterEndpointY + 8;

  // Pairwise Comparison Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(14, 28, 34);
  doc.text('2. Pairwise Relationship Analysis', margin, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Pair', 'Relationship', 'Shared Bits', 'Enclosing CIDR', 'Distance', 'Summary']],
    body: ctx.pairs.map((p) => [
      `#${p.aIndex + 1} (${ctx.entries[p.aIndex]?.normalizedIp})\n↔ #${p.bIndex + 1} (${ctx.entries[p.bIndex]?.normalizedIp})`,
      p.headline,
      p.versionMatch ? `${p.commonPrefix}/${p.maxBits}` : 'Cross-family',
      p.enclosingCidr,
      p.distanceFormatted,
      p.reason,
    ]),
    styles: {
      fontSize: 7.4,
      cellPadding: 2.3,
      textColor: [24, 38, 44],
      lineColor: [222, 232, 231],
      lineWidth: 0.2,
      valign: 'top',
    },
    headStyles: {
      fillColor: [11, 27, 33],
      textColor: [240, 250, 248],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [247, 251, 250],
    },
    columnStyles: {
      0: { font: 'courier', cellWidth: 36 },
      2: { font: 'courier', cellWidth: 18 },
      3: { font: 'courier', cellWidth: 26 },
      4: { font: 'courier', cellWidth: 19 },
    },
  });

  const afterPairsY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 30;
  y = afterPairsY + 8;

  // Attribution & Evidentiary Notice box (set font & size BEFORE measuring wrapped lines)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.9);
  const noticeLines = doc.splitTextToSize(
    `${ctx.summary.attributionCaveat} This report reflects client-side mathematical CIDR evaluation and publicly available registry records (RIPEstat, RDAP, ipwho.is) at the UTC timestamp above. Because public registries and BGP routing tables change over time, preserve this PDF alongside the SHA-256 digest and corroborate with primary ISP/provider logs, timestamps, and lawful requests before formal attribution.`,
    contentW - 10
  );
  const noticeH = 12 + noticeLines.length * 3.8;
  if (y + noticeH > pageHeight - 18) {
    doc.addPage();
    y = 18;
  }

  doc.setFillColor(254, 249, 235);
  doc.setDrawColor(217, 174, 82);
  doc.setLineWidth(0.4);
  doc.roundedRect(margin, y, contentW, noticeH, 1.8, 1.8, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(135, 92, 16);
  doc.text('IMPORTANT EVIDENTIARY & ATTRIBUTION NOTICE', margin + 5, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.9);
  doc.setTextColor(72, 56, 22);
  doc.text(noticeLines, margin + 5, y + 10.5);

  // Branded Footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setDrawColor(215, 228, 226);
    doc.setLineWidth(0.25);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(16, 86, 82);
    doc.text('ZetaCIDR', margin, pageHeight - 7.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(96, 114, 114);
    doc.text('  ·  Powered by Tekzilver  ·  Client-Side Forensic Network Report', margin + 12.5, pageHeight - 7.5);

    doc.setFont('courier', 'normal');
    doc.setFontSize(7);
    doc.text(`${reportId}  |  Page ${p} of ${pageCount}`, pageWidth - margin, pageHeight - 7.5, {
      align: 'right',
    });
  }

  doc.save(`ZetaCIDR-${reportId}.pdf`);
  return { reportId, sha256 };
}
