import { useState } from 'react';
import { formatBigIntCount } from '../lib/cidr';
import type { GroupSummary, ParsedEntry } from '../lib/types';

interface BinaryAlignmentProps {
  entries: ParsedEntry[];
  summary: GroupSummary;
  targetMask: number | null;
  highlightedIds?: string[];
}

export function BinaryAlignment({
  entries,
  summary,
  targetMask,
  highlightedIds = [],
}: BinaryAlignmentProps) {
  const [hoveredBit, setHoveredBit] = useState<number | null>(null);
  const [showFullV6, setShowFullV6] = useState(false);

  if (entries.length < 2) return null;

  if (summary.version === 'mixed' && !summary.hasV4MappedBridge) {
    return (
      <section className="glass-panel specular-edge rounded-2xl p-5 sm:p-6">
        <h3 className="font-display text-[17px] font-semibold text-[#eef6f5]">
          Bitwise Prefix Alignment
        </h3>
        <p className="mt-2 text-[13.5px] leading-relaxed text-[#94aaa7]">
          Bit-level comparison requires entries from the same IP family (or IPv4-mapped IPv6
          addresses using the <span className="font-mono text-[#d9ebe9]">::ffff:</span> prefix).
          Remove the differing address family or compare homogeneous pairs via the matrix below.
        </p>
      </section>
    );
  }

  const isV4 = summary.version === 4;
  const totalBits = isV4 ? 32 : 128;
  const commonPrefix = summary.commonPrefix ?? 0;

  // For IPv6 default view show the first 64 bits (network interface prefix) unless expanded
  const visibleBits = isV4 ? 32 : showFullV6 ? 128 : Math.min(128, Math.max(64, commonPrefix + 16));
  const groupSize = isV4 ? 8 : 16;
  const groupCount = Math.ceil(visibleBits / groupSize);

  const effectiveTarget =
    targetMask !== null && targetMask >= 0 && targetMask <= totalBits ? targetMask : null;

  const hoverPrefix = hoveredBit !== null ? hoveredBit + 1 : null;
  const hoverSize =
    hoverPrefix !== null ? formatBigIntCount(1n << BigInt(totalBits - hoverPrefix)) : null;

  const getBinaryString = (entry: ParsedEntry): string => {
    if (isV4 && entry.isV4Mapped && entry.mappedV4Value !== undefined) {
      return entry.mappedV4Value.toString(2).padStart(32, '0');
    }
    return entry.binary;
  };

  return (
    <section className="glass-panel specular-edge rounded-2xl p-5 sm:p-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
        <div>
          <h3 className="font-display text-[17px] font-semibold tracking-tight text-[#eef6f5]">
            Bitwise Prefix Alignment
          </h3>
          <p className="mt-1 text-[13px] text-[#8fa4a2]">
            {commonPrefix} matching leading bits out of {totalBits}
            <span className="mx-2 text-white/20">·</span>
            <span className="font-mono text-teal-300 tabular-nums">
              {summary.enclosingCidr}
            </span>
          </p>
          <p className="mt-1 text-[12px] text-[#7a928f]">
            Computers compare IPs left-to-right in 1s and 0s: more teal matching blocks mean the addresses sit in a smaller, closer network neighborhood.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#96aba8]">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-teal-400/80" />
            Shared prefix
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-[#e4c177]" />
            First divergence
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-white/15" />
            Host bits
          </span>
          {!isV4 && (
            <button
              type="button"
              onClick={() => setShowFullV6((v) => !v)}
              className="text-teal-300 hover:text-teal-200 underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              {showFullV6 ? 'Compact /64 view' : 'Show all 128 bits'}
            </button>
          )}
        </div>
      </div>

      {/* Interactive bit ruler readout */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-y border-white/[0.07] py-2.5 text-[12.5px] font-mono tabular-nums">
        {hoverPrefix !== null ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#d7eae7]">
            <span>
              Bit <span className="text-teal-300 font-semibold">{hoverPrefix}</span>/{totalBits}
            </span>
            <span className="text-white/20">·</span>
            <span>
              Prefix <span className="text-teal-300">/{hoverPrefix}</span>
            </span>
            <span className="text-white/20">·</span>
            <span>
              Block size <span className="text-[#e4c177]">{hoverSize}</span> addresses
            </span>
            <span className="text-white/20">·</span>
            <span className={hoverPrefix <= commonPrefix ? 'text-teal-300' : 'text-[#8ea3a0]'}>
              {hoverPrefix <= commonPrefix ? 'All entries match' : 'Entries diverge'}
            </span>
          </div>
        ) : (
          <span className="text-[#7f9694]">
            Hover any bit position to inspect its exact CIDR prefix boundary and subnet size.
          </span>
        )}
        {effectiveTarget !== null && (
          <span className="text-[#9bb2af]">
            Target mask: <span className="text-[#eef6f5]">/{effectiveTarget}</span>
          </span>
        )}
      </div>

      {/* Horizontal scroll guard for narrow screens */}
      <div className="overflow-x-auto pb-1">
        <div className="min-w-[680px] space-y-2.5">
          {/* Group header indices */}
          <div className="grid grid-cols-[185px_1fr] items-center gap-4 text-[11px] font-mono text-[#768c8a] tabular-nums">
            <div>Endpoint</div>
            <div className="flex items-center gap-2.5">
              {Array.from({ length: groupCount }).map((_, gIdx) => {
                const startBit = gIdx * groupSize + 1;
                const endBit = Math.min(visibleBits, (gIdx + 1) * groupSize);
                return (
                  <div
                    key={gIdx}
                    className="flex-1 flex items-center justify-between px-1"
                  >
                    <span>{isV4 ? `Octet ${gIdx + 1}` : `Hextet ${gIdx + 1}`}</span>
                    <span>
                      {startBit}–{endBit}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Entry bit rows */}
          {entries.map((entry, idx) => {
            const bin = getBinaryString(entry);
            const isHighlighted = highlightedIds.length === 0 || highlightedIds.includes(entry.id);
            return (
              <div
                key={entry.id}
                className={`grid grid-cols-[185px_1fr] items-center gap-4 rounded-lg py-1.5 px-2 -mx-2 transition-opacity duration-150 ${
                  isHighlighted ? 'opacity-100' : 'opacity-40'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] text-[#7c9492] shrink-0 tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className="font-mono text-[12.5px] font-medium text-[#eaf4f2] truncate">
                      {entry.normalizedIp}
                    </span>
                  </div>
                  {entry.label && (
                    <div className="pl-6 text-[11px] text-[#839997] truncate">
                      {entry.label}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  {Array.from({ length: groupCount }).map((_, gIdx) => {
                    const start = gIdx * groupSize;
                    const slice = bin.slice(start, start + groupSize);
                    return (
                      <div key={gIdx} className="flex flex-1 items-center gap-[2px]">
                        {slice.split('').map((bit, offset) => {
                          const bitIdx = start + offset;
                          const isShared = bitIdx < commonPrefix;
                          const isFirstDiff = bitIdx === commonPrefix && commonPrefix < totalBits;
                          const isTargetBoundary =
                            effectiveTarget !== null && bitIdx === effectiveTarget - 1;
                          const isHover = hoveredBit === bitIdx;

                          let cellClass =
                            'bg-white/[0.045] text-[#7f9694] border-white/[0.04]';
                          if (isShared) {
                            cellClass =
                              bit === '1'
                                ? 'bg-teal-400/26 text-teal-100 border-teal-300/35'
                                : 'bg-emerald-500/12 text-teal-200/80 border-teal-400/20';
                          } else if (isFirstDiff) {
                            cellClass =
                              'bg-[#e4c177]/28 text-[#fff3d2] border-[#e4c177]/65 font-semibold';
                          }

                          return (
                            <div
                              key={bitIdx}
                              onMouseEnter={() => setHoveredBit(bitIdx)}
                              onMouseLeave={() => setHoveredBit(null)}
                              className={`relative flex-1 h-7 rounded-[4px] border flex items-center justify-center font-mono text-[11px] tabular-nums select-none transition-transform duration-100 cursor-crosshair ${cellClass} ${
                                isHover ? 'scale-110 z-20 ring-1 ring-white/70' : ''
                              }`}
                            >
                              {bit}
                              {isTargetBoundary && (
                                <span
                                  aria-hidden="true"
                                  className="absolute -right-[2px] -top-1 -bottom-1 w-[2px] rounded-full bg-amber-200/85 z-10 pointer-events-none"
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Shared prefix progress strip */}
          <div className="grid grid-cols-[185px_1fr] items-center gap-4 pt-2 border-t border-white/[0.06]">
            <div className="text-[11.5px] font-medium text-[#8ba3a0]">
              Common Mask ({commonPrefix}/{totalBits})
            </div>
            <div className="relative h-2 w-full rounded-full bg-white/[0.07] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, (commonPrefix / visibleBits) * 100)}%`,
                  background:
                    'linear-gradient(90deg, #10b981 0%, #2dd4bf 75%, #e4c177 100%)',
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
