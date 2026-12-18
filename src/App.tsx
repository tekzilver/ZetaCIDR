import {
  Check,
  ClipboardPaste,
  Copy,
  History,
  Layers,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BinaryAlignment } from './components/BinaryAlignment';
import { EndpointTable } from './components/EndpointTable';
import { GlossBackdrop } from './components/GlossBackdrop';
import { Header } from './components/Header';
import { NetworkMapView } from './components/NetworkMapView';
import { PairwiseMatrix } from './components/PairwiseMatrix';
import { UserGuideView } from './components/UserGuideView';
import { ZetaLogo } from './components/ZetaLogo';
import {
  COMPARISON_PRESETS,
  IPV4_MASK_OPTIONS,
  IPV6_MASK_OPTIONS,
  buildGroupSummary,
  comparePair,
  extractIpsFromText,
  parseIpEntry,
} from './lib/cidr';
import { lookupIpEnrichment } from './lib/enrichment';
import { exportZetaReport, type ExportFormat } from './lib/exports';
import type {
  AppView,
  EnrichmentData,
  IpInputRow,
  PairAnalysis,
  ParsedEntry,
  SavedComparison,
} from './lib/types';

const STORAGE_KEY = 'zetacidr_recent_v1';
const MAX_ROWS = 16;

function makeId() {
  return `ip_${Math.random().toString(36).slice(2, 10)}`;
}

function initialRowsFromPreset(presetId = 'cloudflare'): IpInputRow[] {
  const preset =
    COMPARISON_PRESETS.find((p) => p.id === presetId) ?? COMPARISON_PRESETS[0];
  return preset.entries.map((e) => ({
    id: makeId(),
    value: e.value,
    label: e.label ?? '',
  }));
}

function loadRecent(): SavedComparison[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('compare');
  const [activePresetId, setActivePresetId] = useState<string>('cloudflare');
  const [rows, setRows] = useState<IpInputRow[]>(() => initialRowsFromPreset('cloudflare'));
  const [targetMaskStr, setTargetMaskStr] = useState<string>('24');
  const [liveLookupEnabled, setLiveLookupEnabled] = useState<boolean>(true);
  const [bulkMode, setBulkMode] = useState<boolean>(false);
  const [bulkText, setBulkText] = useState<string>('');
  const [bulkFeedback, setBulkFeedback] = useState<string | null>(null);
  const [enrichment, setEnrichment] = useState<Record<string, EnrichmentData>>({});
  const [selectedPairKey, setSelectedPairKey] = useState<string | null>(null);
  const [copiedCidr, setCopiedCidr] = useState(false);
  const [recent, setRecent] = useState<SavedComparison[]>(() => loadRecent());
  const [toast, setToast] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  // Parse all non-empty rows immediately with zero latency
  const { parsedEntries, rowErrors } = useMemo(() => {
    const valid: ParsedEntry[] = [];
    const errors: Record<string, string> = {};
    for (const row of rows) {
      if (!row.value.trim()) continue;
      const result = parseIpEntry(row.id, row.value, row.label);
      if ('error' in result) {
        errors[row.id] = result.error;
      } else {
        valid.push(result);
      }
    }
    return { parsedEntries: valid, rowErrors: errors };
  }, [rows]);

  const targetMask = useMemo(() => {
    if (targetMaskStr === 'auto') return null;
    const n = Number(targetMaskStr);
    return Number.isFinite(n) ? n : null;
  }, [targetMaskStr]);

  const maskOptions = useMemo(() => {
    const hasV6 = parsedEntries.length > 0 && parsedEntries.every((e) => e.version === 6);
    return hasV6 ? IPV6_MASK_OPTIONS : IPV4_MASK_OPTIONS;
  }, [parsedEntries]);

  // Run real CORS-friendly BGP/RDAP/Geo lookups when entries change
  const runEnrichmentFor = useCallback(async (entries: ParsedEntry[]) => {
    if (entries.length === 0) return;

    setEnrichment((prev) => {
      const next = { ...prev };
      for (const e of entries) {
        const queryIp = e.isV4Mapped && e.mappedV4Ip ? e.mappedV4Ip : e.normalizedIp;
        if (next[e.id]?.ip === queryIp && (next[e.id].status === 'ok' || next[e.id].status === 'private')) {
          continue;
        }
        next[e.id] = {
          ip: queryIp,
          status: e.isPublicRoutable ? 'loading' : 'private',
          org: e.isPublicRoutable ? undefined : e.scopeLabel,
          sourceTrail: e.isPublicRoutable ? [] : ['Local RFC Classifier'],
        };
      }
      return next;
    });

    await Promise.all(
      entries.map(async (entry) => {
        const result = await lookupIpEnrichment(entry);
        setEnrichment((prev) => ({ ...prev, [entry.id]: result }));
      })
    );
  }, []);

  const entrySignature = parsedEntries.map((e) => `${e.id}:${e.canonicalCidr}`).join('|');

  useEffect(() => {
    if (!liveLookupEnabled || parsedEntries.length === 0) return;
    const timer = window.setTimeout(() => {
      void runEnrichmentFor(parsedEntries);
    }, 280);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entrySignature, liveLookupEnabled]);

  const summary = useMemo(
    () => buildGroupSummary(parsedEntries, targetMask, enrichment),
    [parsedEntries, targetMask, enrichment]
  );

  const pairs = useMemo<PairAnalysis[]>(() => {
    const out: PairAnalysis[] = [];
    for (let i = 0; i < parsedEntries.length; i++) {
      for (let j = i + 1; j < parsedEntries.length; j++) {
        out.push(
          comparePair(parsedEntries[i], parsedEntries[j], i, j, targetMask, enrichment)
        );
      }
    }
    return out;
  }, [parsedEntries, targetMask, enrichment]);

  const highlightedIds = useMemo(() => {
    if (!selectedPairKey) return [];
    const pair = pairs.find((p) => `${p.aId}:${p.bId}` === selectedPairKey);
    return pair ? [pair.aId, pair.bId] : [];
  }, [selectedPairKey, pairs]);

  const handleApplyPreset = (presetId: string) => {
    const preset = COMPARISON_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(presetId);
    setSelectedPairKey(null);
    setTargetMaskStr(preset.targetMask);
    setRows(initialRowsFromPreset(presetId));
    setBulkMode(false);
    setBulkFeedback(null);
  };

  const handleRowChange = (id: string, field: 'value' | 'label', next: string) => {
    setActivePresetId('');
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: next } : r)));
  };

  const handleAddRow = () => {
    if (rows.length >= MAX_ROWS) return;
    setActivePresetId('');
    setRows((prev) => [...prev, { id: makeId(), value: '', label: '' }]);
  };

  const handleRemoveRow = (id: string) => {
    if (rows.length <= 2) {
      handleRowChange(id, 'value', '');
      return;
    }
    setActivePresetId('');
    setSelectedPairKey(null);
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleBulkParse = () => {
    const extracted = extractIpsFromText(bulkText);
    if (extracted.length < 2) {
      setBulkFeedback('Found fewer than 2 valid IP addresses. Paste IPv4, IPv6, or CIDR entries.');
      return;
    }
    const capped = extracted.slice(0, MAX_ROWS);
    setRows(capped.map((value) => ({ id: makeId(), value, label: '' })));
    setActivePresetId('');
    setSelectedPairKey(null);
    const hasV6Only = capped.every((val) => val.includes(':'));
    if (hasV6Only && Number(targetMaskStr) < 32) {
      setTargetMaskStr('48');
    }
    setBulkMode(false);
    setBulkFeedback(null);
    showToast(`Imported ${capped.length} addresses`);
  };

  const handleSaveSnapshot = () => {
    if (parsedEntries.length < 2) return;
    const title =
      parsedEntries.length === 2
        ? `${parsedEntries[0].normalizedIp} vs ${parsedEntries[1].normalizedIp}`
        : `${parsedEntries[0].normalizedIp} + ${parsedEntries.length - 1} more`;
    const entry: SavedComparison = {
      id: makeId(),
      timestamp: Date.now(),
      title,
      entries: parsedEntries.map((e) => ({ value: e.raw, label: e.label })),
      targetMask: targetMaskStr,
      verdict: summary.verdictTitle,
    };
    const next = [entry, ...recent.filter((r) => r.title !== title)].slice(0, 6);
    setRecent(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    showToast('Comparison saved locally');
  };

  const handleLoadSaved = (item: SavedComparison) => {
    setRows(item.entries.map((e) => ({ id: makeId(), value: e.value, label: e.label })));
    setTargetMaskStr(item.targetMask);
    setActivePresetId('');
    setSelectedPairKey(null);
    setActiveView('compare');
  };

  const handleClearRecent = () => {
    setRecent([]);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const handleExport = async (format: ExportFormat) => {
    if (parsedEntries.length === 0) return;
    setIsExporting(true);
    try {
      const targetMaskLabel = targetMaskStr === 'auto' ? 'Auto' : `/${targetMaskStr}`;
      const { reportId } = await exportZetaReport(format, {
        entries: parsedEntries,
        summary,
        pairs,
        enrichment,
        targetMaskLabel,
      });
      showToast(
        format === 'pdf'
          ? `PDF Forensic Report saved (${reportId})`
          : `Exported ${format.toUpperCase()} report (${reportId})`
      );
    } catch {
      showToast('Export failed — please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleRetryLookup = (entry: ParsedEntry) => {
    setEnrichment((prev) => ({
      ...prev,
      [entry.id]: {
        ip: entry.normalizedIp,
        status: 'loading',
        sourceTrail: [],
      },
    }));
    void lookupIpEnrichment(entry).then((res) => {
      setEnrichment((prev) => ({ ...prev, [entry.id]: res }));
    });
  };

  const verdictStyle = {
    strong: {
      ring: 'border-teal-300/35',
      title: 'text-teal-200',
      glow: 'radial-gradient(ellipse 70% 90% at 15% 0%, rgba(45, 212, 191, 0.16), transparent 68%)',
      tag: 'High correlation',
    },
    moderate: {
      ring: 'border-[#e4c177]/35',
      title: 'text-[#f6dfb0]',
      glow: 'radial-gradient(ellipse 70% 90% at 15% 0%, rgba(228, 193, 119, 0.15), transparent 68%)',
      tag: 'Network tie found',
    },
    info: {
      ring: 'border-sky-300/30',
      title: 'text-sky-200',
      glow: 'radial-gradient(ellipse 70% 90% at 15% 0%, rgba(56, 189, 248, 0.13), transparent 68%)',
      tag: 'Scope notice',
    },
    neutral: {
      ring: 'border-white/[0.12]',
      title: 'text-[#eef6f5]',
      glow: 'radial-gradient(ellipse 70% 90% at 15% 0%, rgba(255, 255, 255, 0.06), transparent 68%)',
      tag: 'Distinct networks',
    },
  }[summary.verdictTone];

  const isAnyLoading = parsedEntries.some((e) => enrichment[e.id]?.status === 'loading');

  return (
    <div className="relative min-h-screen flex flex-col">
      <GlossBackdrop />

      <Header
        activeView={activeView}
        onSelectView={setActiveView}
        onExport={(format) => void handleExport(format)}
        canExport={parsedEntries.length > 0}
        isExporting={isExporting}
      />

      <main className="relative z-10 flex-1 mx-auto w-full max-w-[1220px] px-4 sm:px-6 lg:px-8 pt-8 sm:pt-11 pb-16">
        {activeView === 'compare' && (
          <div className="space-y-6">
            {/* Exotic minimal hero */}
            <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-2">
              <div className="max-w-2xl">
                <h1
                  className="font-display font-semibold tracking-tight text-[#f4faf9] leading-[1.08]"
                  style={{ fontSize: 'clamp(2.1rem, 4.1vw, 3.35rem)', textWrap: 'balance' }}
                >
                  Reveal hidden ties across every{' '}
                  <span
                    className="bg-clip-text text-transparent"
                    style={{
                      backgroundImage:
                        'linear-gradient(125deg, #99f6e4 0%, #2dd4bf 46%, #e4c177 100%)',
                    }}
                  >
                    subnet &amp; network.
                  </span>
                </h1>
                <p className="mt-3 text-[15px] leading-relaxed text-[#9fb5b2] max-w-[60ch]">
                  Compare two or more IPv4, IPv6, or CIDR addresses with exact bitwise alignment,
                  live registry ownership, plain-English explanations, and SHA-256 stamped PDF
                  reports for investigators and analysts.
                </p>
              </div>

              {/* Quick scenario presets */}
              <div className="flex flex-col items-start lg:items-end gap-2">
                <span className="text-[11.5px] font-medium text-[#7e9693]">
                  Load a comparison preset
                </span>
                <div className="flex flex-wrap lg:justify-end gap-1.5">
                  {COMPARISON_PRESETS.map((preset) => {
                    const active = activePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleApplyPreset(preset.id)}
                        className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer border ${
                          active
                            ? 'bg-teal-400/18 border-teal-300/45 text-teal-100 shadow-sm'
                            : 'bg-white/[0.03] border-white/[0.09] text-[#a5bbb8] hover:bg-white/[0.07] hover:text-white'
                        }`}
                      >
                        {preset.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Primary Comparison Workbench */}
            <section className="glass-panel specular-edge rounded-2xl p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBulkMode(false)}
                    className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      !bulkMode
                        ? 'bg-white/[0.11] text-[#f2f8f7]'
                        : 'text-[#8ea3a0] hover:text-white'
                    }`}
                  >
                    Structured Input
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkMode(true)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      bulkMode
                        ? 'bg-white/[0.11] text-[#f2f8f7]'
                        : 'text-[#8ea3a0] hover:text-white'
                    }`}
                  >
                    <ClipboardPaste className="h-3.5 w-3.5" />
                    Bulk Paste
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  {/* Target subnet mask selector */}
                  <label className="inline-flex items-center gap-2 text-[12.5px] text-[#9eb3b0] whitespace-nowrap">
                    <span>Subnet mask</span>
                    <select
                      value={targetMaskStr}
                      onChange={(e) => setTargetMaskStr(e.target.value)}
                      className="obsidian-input rounded-lg px-2.5 py-1.5 font-mono text-[12.5px] text-[#eef6f5] cursor-pointer"
                    >
                      <option value="auto">Auto</option>
                      {maskOptions.map((m) => (
                        <option key={m} value={String(m)}>
                          /{m}
                        </option>
                      ))}
                    </select>
                  </label>

                  {/* Live lookup toggle */}
                  <button
                    type="button"
                    onClick={() => setLiveLookupEnabled((v) => !v)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      liveLookupEnabled
                        ? 'border-teal-300/35 bg-teal-400/12 text-teal-100'
                        : 'border-white/[0.1] bg-white/[0.03] text-[#8fa4a2] hover:text-white'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Live BGP/RDAP: {liveLookupEnabled ? 'On' : 'Off'}
                  </button>
                </div>
              </div>

              {bulkMode ? (
                <div className="space-y-3">
                  <textarea
                    rows={5}
                    value={bulkText}
                    onChange={(e) => {
                      setBulkText(e.target.value);
                      setBulkFeedback(null);
                    }}
                    placeholder="Paste IPv4, IPv6, or CIDR addresses separated by spaces, commas, newlines, or log snippets (e.g. 1.1.1.1, 1.0.0.1, 192.168.1.42/24)…"
                    className="obsidian-input w-full rounded-xl p-4 font-mono text-[13px] text-[#eef6f5] placeholder:text-[#637a78] resize-y"
                  />
                  {bulkFeedback && (
                    <p className="text-[12.5px] text-[#e4c177]">{bulkFeedback}</p>
                  )}
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setBulkMode(false)}
                      className="px-4 py-2 rounded-lg text-[13px] text-[#9eb3b0] hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkParse}
                      className="gloss-btn rounded-lg px-4 py-2 text-[13px] font-semibold text-white cursor-pointer"
                    >
                      Extract &amp; Compare
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {rows.map((row, idx) => {
                    const err = rowErrors[row.id];
                    return (
                      <div key={row.id} className="space-y-1">
                        <div className="grid grid-cols-[28px_1fr_auto] sm:grid-cols-[28px_1.35fr_0.9fr_auto] items-center gap-2.5">
                          <span className="font-mono text-[12px] text-[#78908e] text-right tabular-nums">
                            #{idx + 1}
                          </span>
                          <input
                            type="text"
                            value={row.value}
                            onChange={(e) => handleRowChange(row.id, 'value', e.target.value)}
                            placeholder={idx === 0 ? 'e.g. 1.1.1.1 or 10.0.0.1/24' : 'e.g. 1.0.0.1 or 2606:4700::1111'}
                            aria-label={`IP address ${idx + 1}`}
                            spellCheck={false}
                            className={`obsidian-input w-full rounded-lg px-3.5 py-2.5 font-mono text-[13.5px] text-[#f0f8f7] placeholder:text-[#5d7371] ${
                              err ? 'border-rose-400/55 focus:border-rose-400' : ''
                            }`}
                          />
                          <input
                            type="text"
                            value={row.label}
                            onChange={(e) => handleRowChange(row.id, 'label', e.target.value)}
                            placeholder="Optional note (e.g. Edge Node)"
                            aria-label={`Label for IP ${idx + 1}`}
                            className="hidden sm:block obsidian-input w-full rounded-lg px-3.5 py-2.5 text-[13px] text-[#d9e9e7] placeholder:text-[#5d7371]"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(row.id)}
                            aria-label={`Remove IP ${idx + 1}`}
                            className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.025] text-[#839997] hover:text-rose-300 hover:border-rose-400/35 hover:bg-rose-500/[0.07] transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        {err && (
                          <p className="pl-9 text-[12px] text-rose-300">{err}</p>
                        )}
                      </div>
                    );
                  })}

                  <div className="pt-2.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={rows.length >= MAX_ROWS}
                        onClick={handleAddRow}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3.5 py-2 text-[13px] font-medium text-[#e1f1ef] hover:bg-white/[0.09] transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="h-3.5 w-3.5 text-teal-300" />
                        Add IP ({rows.length}/{MAX_ROWS})
                      </button>

                      <button
                        type="button"
                        disabled={parsedEntries.length < 2}
                        onClick={handleSaveSnapshot}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] bg-transparent px-3.5 py-2 text-[13px] font-medium text-[#a8bdbb] hover:text-white hover:bg-white/[0.05] transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        <History className="h-3.5 w-3.5" />
                        Save Snapshot
                      </button>
                    </div>

                    <div className="flex items-center gap-2.5">
                      {liveLookupEnabled && parsedEntries.some((e) => e.isPublicRoutable) && (
                        <button
                          type="button"
                          onClick={() => void runEnrichmentFor(parsedEntries)}
                          disabled={isAnyLoading}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3.5 py-2 text-[13px] font-medium text-[#c4d8d6] hover:bg-white/[0.08] transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${isAnyLoading ? 'animate-spin text-teal-300' : ''}`} />
                          {isAnyLoading ? 'Querying registries…' : 'Refresh Registry'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveView('map')}
                        disabled={parsedEntries.length < 2}
                        className="gloss-btn rounded-lg px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        Open Network Map
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Executive Verdict Banner & 4-Column Tabular Summary Strip */}
            <section
              className={`glass-panel rounded-2xl p-6 sm:p-7 border transition-colors duration-200 ${verdictStyle.ring}`}
              style={{ backgroundImage: verdictStyle.glow }}
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div>
                  <div className="text-[12px] font-medium text-[#9cb2af]">
                    Comparison Verdict
                    <span className="mx-2 text-white/25">·</span>
                    <span className={verdictStyle.title}>{verdictStyle.tag}</span>
                  </div>
                  <h2
                    className={`mt-1.5 font-display text-[26px] sm:text-[31px] font-semibold tracking-tight leading-tight ${verdictStyle.title}`}
                  >
                    {summary.verdictTitle}
                  </h2>
                  <p className="mt-2 text-[14px] leading-relaxed text-[#b2c7c4] max-w-2xl">
                    {summary.verdictDetail}
                  </p>
                </div>

                {summary.enclosingCidr && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(summary.enclosingCidr ?? '').catch(() => {});
                      setCopiedCidr(true);
                      window.setTimeout(() => setCopiedCidr(false), 1500);
                    }}
                    className="inline-flex items-center gap-2 rounded-lg border border-white/[0.14] bg-white/[0.04] px-3.5 py-2 font-mono text-[13px] text-[#eef6f5] hover:bg-white/[0.09] transition-colors shrink-0 self-start cursor-pointer"
                  >
                    <span>{summary.enclosingCidr}</span>
                    {copiedCidr ? (
                      <Check className="h-3.5 w-3.5 text-teal-300" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-[#8ea4a2]" />
                    )}
                  </button>
                )}
              </div>

              {/* Plain-English explanation & investigative caveat */}
              <div className="mt-5 rounded-xl border border-white/[0.08] bg-[#04090d]/45 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-teal-200">
                    What this means
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveView('guide')}
                    className="text-[12px] text-[#9eb5b2] hover:text-teal-200 underline underline-offset-4 cursor-pointer whitespace-nowrap"
                  >
                    Learn key terms
                  </button>
                </div>
                <p className="text-[13.5px] leading-relaxed text-[#e1f0ee]">
                  {summary.plainEnglish}
                </p>
                <p className="text-[12.5px] leading-relaxed text-[#c9bb96] pt-1 border-t border-white/[0.06]">
                  <span className="font-medium text-[#e4c177]">Important note:</span>{' '}
                  {summary.attributionCaveat}
                </p>
              </div>

              <div className="mt-6 pt-5 border-t border-white/[0.08] grid grid-cols-2 lg:grid-cols-4 gap-y-5 gap-x-6">
                <div>
                  <div className="text-[12px] text-[#839997]">Enclosing Supernet</div>
                  <div className="mt-1 font-mono text-[17px] font-semibold text-[#eef6f5] tabular-nums truncate">
                    {summary.enclosingCidr ?? '—'}
                  </div>
                  <div className="mt-0.5 font-mono text-[11.5px] text-[#78908e] tabular-nums truncate">
                    {summary.subnetMask ? `Mask ${summary.subnetMask}` : 'Cross-family'}
                  </div>
                </div>

                <div>
                  <div className="text-[12px] text-[#839997]">Shared Prefix</div>
                  <div className="mt-1 font-mono text-[17px] font-semibold text-teal-300 tabular-nums">
                    {summary.commonPrefix !== null
                      ? `${summary.commonPrefix} / ${summary.maxBits} bits`
                      : '—'}
                  </div>
                  <div className="mt-0.5 font-mono text-[11.5px] text-[#78908e] tabular-nums truncate">
                    {summary.wildcardMask ? `Wildcard ${summary.wildcardMask}` : 'No common mask'}
                  </div>
                </div>

                <div>
                  <div className="text-[12px] text-[#839997]">Address Span</div>
                  <div className="mt-1 font-mono text-[17px] font-semibold text-[#eef6f5] tabular-nums truncate">
                    {summary.totalAddressesFormatted}
                  </div>
                  <div className="mt-0.5 font-mono text-[11.5px] text-[#78908e] tabular-nums truncate">
                    {summary.firstUsable && summary.lastUsable
                      ? `${summary.firstUsable} – ${summary.lastUsable}`
                      : 'No shared span'}
                  </div>
                </div>

                <div>
                  <div className="text-[12px] text-[#839997]">Registry Ownership</div>
                  <div className="mt-1 font-mono text-[17px] font-semibold text-[#e4c177] tabular-nums truncate">
                    {summary.allSameAsn && summary.sharedAsn
                      ? summary.sharedAsn
                      : summary.allPrivate
                        ? 'RFC Private'
                        : isAnyLoading
                          ? 'Checking…'
                          : summary.distinctAsnCount > 1
                            ? `${summary.distinctAsnCount} ASNs`
                            : '—'}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-[#78908e] truncate">
                    {summary.allSameAsn && summary.sharedOrg
                      ? summary.sharedOrg
                      : summary.allSameBgpPrefix && summary.sharedBgpPrefix
                        ? `BGP ${summary.sharedBgpPrefix}`
                        : summary.allPrivate
                          ? 'Not routed globally'
                          : isAnyLoading
                            ? 'Querying RIPEstat & RDAP'
                            : 'Per-endpoint records below'}
                  </div>
                </div>
              </div>
            </section>

            {/* Core Visualizers */}
            <BinaryAlignment
              entries={parsedEntries}
              summary={summary}
              targetMask={targetMask}
              highlightedIds={highlightedIds}
            />

            <PairwiseMatrix
              entries={parsedEntries}
              pairs={pairs}
              enrichment={enrichment}
              selectedPairKey={selectedPairKey}
              onSelectPair={setSelectedPairKey}
            />

            <EndpointTable
              entries={parsedEntries}
              enrichment={enrichment}
              liveLookupEnabled={liveLookupEnabled}
              onRetryLookup={handleRetryLookup}
            />

            {/* Saved local snapshots */}
            {recent.length > 0 && (
              <section className="glass-panel rounded-2xl p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2 mb-3.5">
                  <h3 className="font-display text-[16px] font-semibold text-[#eef6f5]">
                    Recent Snapshots
                  </h3>
                  <button
                    type="button"
                    onClick={handleClearRecent}
                    className="text-[12px] text-[#839997] hover:text-white cursor-pointer"
                  >
                    Clear history
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {recent.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleLoadSaved(item)}
                      className="text-left rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 hover:bg-white/[0.06] hover:border-teal-300/30 transition-colors cursor-pointer"
                    >
                      <div className="font-mono text-[12.5px] font-medium text-[#eaf4f2] truncate">
                        {item.title}
                      </div>
                      <div className="mt-1 text-[11.5px] text-[#869c99] truncate">
                        {item.verdict}
                        <span className="mx-1.5 text-white/20">·</span>
                        {item.entries.length} entries
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {activeView === 'map' && (
          <NetworkMapView
            entries={parsedEntries}
            summary={summary}
            enrichment={enrichment}
            onGoCompare={() => setActiveView('compare')}
          />
        )}

        {activeView === 'guide' && <UserGuideView />}
      </main>

      <footer className="relative z-10 border-t border-white/[0.07] bg-[#04080b]/70">
        <div className="mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 max-w-[1220px] px-4 sm:px-6 lg:px-8 py-5 text-[12.5px] text-[#7c9391]">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
            <ZetaLogo size={20} />
            <span>
              ZetaCIDR — IPv4/IPv6 Subnet &amp; Network Analyzer
              <span className="mx-2 text-white/20">·</span>
              <span className="text-[#a8c2bf] font-medium">Powered by Tekzilver</span>
            </span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveView('map')}
              className="hover:text-teal-300 transition-colors cursor-pointer"
            >
              Network Map
            </button>
            <button
              type="button"
              onClick={() => setActiveView('guide')}
              className="hover:text-teal-300 transition-colors cursor-pointer"
            >
              User Guide
            </button>
          </div>
        </div>
      </footer>

      {/* Subtle transient confirmation toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 glass-panel rounded-xl px-4 py-2.5 text-[13px] font-medium text-[#eaf7f5] border border-teal-300/35 animate-fade-up"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
