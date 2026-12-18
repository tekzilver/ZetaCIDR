import { Check, Copy, Link2, Minus, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import type { EnrichmentData, PairAnalysis, ParsedEntry } from '../lib/types';

interface PairwiseMatrixProps {
  entries: ParsedEntry[];
  pairs: PairAnalysis[];
  enrichment: Record<string, EnrichmentData>;
  selectedPairKey: string | null;
  onSelectPair: (key: string | null) => void;
}

function pairTone(level: PairAnalysis['level']) {
  switch (level) {
    case 'exact':
    case 'contains':
    case 'same-target':
    case 'same-bgp':
    case 'mapped':
      return {
        cell: 'bg-teal-400/18 border-teal-300/35 text-teal-100 hover:bg-teal-400/28',
        label: 'Strong tie',
        dot: 'bg-teal-300',
      };
    case 'same-asn':
    case 'same-subnet':
      return {
        cell: 'bg-[#e4c177]/14 border-[#e4c177]/35 text-[#f7e3b3] hover:bg-[#e4c177]/24',
        label: 'Related',
        dot: 'bg-[#e4c177]',
      };
    case 'same-private':
      return {
        cell: 'bg-sky-400/14 border-sky-300/30 text-sky-100 hover:bg-sky-400/22',
        label: 'Same private space',
        dot: 'bg-sky-300',
      };
    case 'mixed-family':
      return {
        cell: 'bg-white/[0.04] border-white/[0.09] text-[#95aaa8] hover:bg-white/[0.08]',
        label: 'Cross-family',
        dot: 'bg-[#7d9391]',
      };
    default:
      return {
        cell: 'bg-white/[0.03] border-white/[0.08] text-[#95aaa8] hover:bg-white/[0.07]',
        label: 'Separate',
        dot: 'bg-white/30',
      };
  }
}

export function PairwiseMatrix({
  entries,
  pairs,
  enrichment,
  selectedPairKey,
  onSelectPair,
}: PairwiseMatrixProps) {
  const [copiedText, setCopiedText] = useState<string | null>(null);

  if (entries.length < 2) return null;

  const lookupPair = (i: number, j: number): PairAnalysis | undefined => {
    const min = Math.min(i, j);
    const max = Math.max(i, j);
    return pairs.find((p) => p.aIndex === min && p.bIndex === max);
  };

  const activePair =
    selectedPairKey !== null
      ? pairs.find((p) => `${p.aId}:${p.bId}` === selectedPairKey)
      : pairs[0];

  const handleCopy = (text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedText(text);
    window.setTimeout(() => setCopiedText(null), 1500);
  };

  const entryA = activePair ? entries[activePair.aIndex] : undefined;
  const entryB = activePair ? entries[activePair.bIndex] : undefined;
  const eA = entryA ? enrichment[entryA.id] : undefined;
  const eB = entryB ? enrichment[entryB.id] : undefined;

  return (
    <section className="glass-panel specular-edge rounded-2xl p-5 sm:p-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
        <div>
          <h3 className="font-display text-[17px] font-semibold tracking-tight text-[#eef6f5]">
            Pairwise Relationship Matrix
          </h3>
          <p className="mt-1 text-[13px] text-[#8fa4a2]">
            Compares every IP side by side. Select any cell to see how close two addresses are numerically and whether the same provider operates both.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#8fa4a2]">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-2 w-2 rounded-full bg-teal-300" />
            Same subnet / BGP
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-2 w-2 rounded-full bg-[#e4c177]" />
            Same ASN / block
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-2 w-2 rounded-full bg-white/30" />
            Separate
          </span>
        </div>
      </div>

      {/* Matrix grid */}
      <div className="overflow-x-auto pb-2">
        <table className="w-full border-separate border-spacing-1.5 min-w-[520px]">
          <thead>
            <tr>
              <th className="w-40 text-left text-[11px] font-medium text-[#7b9290] pb-1 pl-1">
                Pair
              </th>
              {entries.map((col, idx) => (
                <th
                  key={col.id}
                  className="text-center pb-1 px-1 font-mono text-[11.5px] font-medium text-[#b8cbc9] tabular-nums"
                >
                  <div className="truncate max-w-[140px] mx-auto">#{idx + 1}</div>
                  <div className="truncate max-w-[140px] mx-auto text-[10.5px] text-[#78908e] font-normal">
                    {col.normalizedIp}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map((row, i) => (
              <tr key={row.id}>
                <td className="pr-2 py-1 align-middle">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-[#7c9492] tabular-nums">
                      #{i + 1}
                    </span>
                    <span className="font-mono text-[12px] text-[#e6f2f0] truncate max-w-[140px]">
                      {row.normalizedIp}
                    </span>
                  </div>
                  {row.label && (
                    <div className="pl-6 text-[10.5px] text-[#7d9492] truncate max-w-[145px]">
                      {row.label}
                    </div>
                  )}
                </td>

                {entries.map((col, j) => {
                  if (i === j) {
                    return (
                      <td key={col.id} className="text-center">
                        <div className="h-12 rounded-lg border border-white/[0.04] bg-white/[0.015] flex items-center justify-center text-[#4d6361]">
                          <Minus className="h-3.5 w-3.5" />
                        </div>
                      </td>
                    );
                  }

                  const pair = lookupPair(i, j);
                  if (!pair) return <td key={col.id} />;
                  const key = `${pair.aId}:${pair.bId}`;
                  const isSelected = activePair && `${activePair.aId}:${activePair.bId}` === key;
                  const tone = pairTone(pair.level);

                  return (
                    <td key={col.id} className="p-0">
                      <button
                        type="button"
                        onClick={() => onSelectPair(key)}
                        className={`w-full h-12 rounded-lg border px-2 flex flex-col items-center justify-center transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300/70 ${
                          tone.cell
                        } ${isSelected ? 'ring-1.5 ring-white/75 shadow-lg' : ''}`}
                      >
                        <span className="text-[11.5px] font-semibold whitespace-nowrap leading-tight">
                          {pair.shortLabel}
                        </span>
                        <span className="font-mono text-[10px] opacity-75 tabular-nums leading-tight mt-0.5">
                          {pair.versionMatch ? `${pair.commonPrefix}/${pair.maxBits} bits` : pair.sameAsn ? 'Shared AS' : 'No mask'}
                        </span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Selected pair deep inspection */}
      {activePair && entryA && entryB && (
        <div className="mt-5 pt-5 border-t border-white/[0.08]">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#9cb2af] font-mono tabular-nums">
                <Link2 className="h-3.5 w-3.5 text-teal-300 shrink-0" />
                <span className="text-[#eef6f5]">{entryA.canonicalCidr}</span>
                <span className="text-white/25">↔</span>
                <span className="text-[#eef6f5]">{entryB.canonicalCidr}</span>
                {selectedPairKey && (
                  <button
                    type="button"
                    onClick={() => onSelectPair(null)}
                    className="ml-2 inline-flex items-center gap-1 text-[11px] font-sans text-[#7f9694] hover:text-white cursor-pointer"
                  >
                    <X className="h-3 w-3" /> Clear focus
                  </button>
                )}
              </div>
              <h4 className="mt-1.5 font-display text-[19px] font-semibold text-[#f1f8f7]">
                {activePair.headline}
              </h4>
              <p className="mt-1 text-[13.5px] leading-relaxed text-[#9eb2b0] max-w-2xl">
                {activePair.reason}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-x-6 gap-y-3 shrink-0 lg:min-w-[290px]">
              <div>
                <div className="text-[11px] text-[#7e9593]">Enclosing CIDR</div>
                <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[13px] text-[#eef6f5] tabular-nums">
                  <span>{activePair.enclosingCidr}</span>
                  {activePair.enclosingCidr !== 'Cross-family' && (
                    <button
                      type="button"
                      onClick={() => handleCopy(activePair.enclosingCidr)}
                      className="text-[#7e9593] hover:text-teal-300 transition-colors cursor-pointer"
                      aria-label="Copy enclosing CIDR"
                    >
                      {copiedText === activePair.enclosingCidr ? (
                        <Check className="h-3.5 w-3.5 text-teal-300" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-[#7e9593]">Address Distance</div>
                <div className="mt-0.5 font-mono text-[13px] text-[#eef6f5] tabular-nums">
                  {activePair.distanceFormatted}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-[#7e9593]">Shared Bits</div>
                <div className="mt-0.5 font-mono text-[13px] text-teal-300 tabular-nums">
                  {activePair.versionMatch
                    ? `${activePair.commonPrefix} / ${activePair.maxBits}`
                    : 'Cross-family'}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-[#7e9593]">Registry Match</div>
                <div className="mt-0.5 inline-flex items-center gap-1 text-[13px] text-[#eef6f5]">
                  {activePair.sameAsn ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5 text-[#e4c177]" />
                      <span className="font-mono">{eA?.asn}</span>
                    </>
                  ) : eA?.status === 'loading' || eB?.status === 'loading' ? (
                    <span className="text-[#8ba19f]">Checking…</span>
                  ) : eA?.asn && eB?.asn ? (
                    <span className="text-[#98adaa]">Different ASNs</span>
                  ) : (
                    <span className="text-[#7d9391]">Local only</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
