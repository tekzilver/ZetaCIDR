import { useMemo, useState } from 'react';
import { formatBigIntCount, getRangeMetrics, maskBits } from '../lib/cidr';
import type { EnrichmentData, GroupSummary, ParsedEntry } from '../lib/types';

interface NetworkMapViewProps {
  entries: ParsedEntry[];
  summary: GroupSummary;
  enrichment: Record<string, EnrichmentData>;
  onGoCompare: () => void;
}

function ratioPct(value: bigint, min: bigint, span: bigint): number {
  if (span <= 0n) return 50;
  const clamped = value < min ? min : value > min + span ? min + span : value;
  const scaled = ((clamped - min) * 10000n) / span;
  return Number(scaled) / 100;
}

export function NetworkMapView({
  entries,
  summary,
  enrichment,
  onGoCompare,
}: NetworkMapViewProps) {
  const isComparable =
    entries.length >= 2 && (summary.version === 4 || summary.version === 6);
  const version = summary.version === 6 ? 6 : 4;
  const commonPrefix = summary.commonPrefix ?? 0;
  const maxSlice = isComparable ? Math.min(summary.maxBits, commonPrefix + 4) : 24;
  const minSlice = isComparable ? Math.max(0, commonPrefix) : 0;

  const [sliceOffset, setSliceOffset] = useState(1);
  const activeSlicePrefix = Math.min(maxSlice, Math.max(minSlice, commonPrefix + sliceOffset));

  const geometry = useMemo(() => {
    if (!isComparable) return null;
    const values = entries.map((e) =>
      summary.hasV4MappedBridge && e.mappedV4Value !== undefined ? e.mappedV4Value : e.value
    );
    const range = getRangeMetrics(version, commonPrefix, values[0]);
    const span = range.broadcastValue - range.networkValue;

    const bucketCount = Math.min(16, 1 << Math.max(0, activeSlicePrefix - commonPrefix));
    const bucketMap = new Map<string, ParsedEntry[]>();
    const bucketMask = maskBits(version, activeSlicePrefix);

    const points = entries.map((entry, idx) => {
      const v =
        summary.hasV4MappedBridge && entry.mappedV4Value !== undefined
          ? entry.mappedV4Value
          : entry.value;
      const pct = ratioPct(v, range.networkValue, span);
      const bucketNet = v & bucketMask;
      const bucketKey = bucketNet.toString(16);
      const existing = bucketMap.get(bucketKey) ?? [];
      existing.push(entry);
      bucketMap.set(bucketKey, existing);
      return {
        entry,
        idx,
        pct,
        bucketKey,
        bucketCidr: getRangeMetrics(version, activeSlicePrefix, v).enclosingCidr,
      };
    });

    const buckets = Array.from(bucketMap.entries()).map(([key, members]) => ({
      key,
      cidr: getRangeMetrics(
        version,
        activeSlicePrefix,
        BigInt(`0x${key}`)
      ).enclosingCidr,
      members,
    }));

    return {
      range,
      span,
      bucketCount,
      points,
      buckets,
    };
  }, [entries, isComparable, summary.hasV4MappedBridge, version, commonPrefix, activeSlicePrefix]);

  // Group entries by live ASN / Scope for the visual constellation
  const clusters = useMemo(() => {
    const map = new Map<string, { label: string; sub: string; members: ParsedEntry[]; isAsn: boolean }>();
    for (const e of entries) {
      const d = enrichment[e.id];
      if (d?.asn) {
        const key = `asn:${d.asn}`;
        const cur = map.get(key) ?? {
          label: d.asn,
          sub: d.org ?? d.isp ?? d.rdapName ?? 'Autonomous System',
          members: [],
          isAsn: true,
        };
        cur.members.push(e);
        map.set(key, cur);
      } else if (!e.isPublicRoutable) {
        const key = `scope:${e.scopeLabel}`;
        const cur = map.get(key) ?? {
          label: e.scopeLabel,
          sub: 'Local / Non-routable space',
          members: [],
          isAsn: false,
        };
        cur.members.push(e);
        map.set(key, cur);
      } else {
        const key = `pending:${e.id}`;
        map.set(key, {
          label: e.normalizedIp,
          sub: d?.status === 'loading' ? 'Querying registry…' : 'No ASN record yet',
          members: [e],
          isAsn: false,
        });
      }
    }
    return Array.from(map.values());
  }, [entries, enrichment]);

  return (
    <div className="space-y-6 animate-fade-up">
      <section className="glass-panel specular-edge rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-[28px] sm:text-[32px] font-semibold tracking-tight text-[#f2f8f7]">
              Network Topology &amp; Span
            </h2>
            <p className="mt-1.5 text-[14.5px] text-[#95aba8] max-w-2xl">
              Inspect where each compared address lands inside its enclosing supernet, slice prefix
              boundaries in real time, and see autonomous system groupings.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoCompare}
            className="text-[13px] font-medium text-teal-300 hover:text-teal-200 underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Edit IP list
          </button>
        </div>

        {!isComparable || !geometry ? (
          <div className="mt-6 rounded-xl border border-white/[0.08] bg-white/[0.02] p-6 text-[13.5px] text-[#9bb0ad]">
            {entries.length < 2
              ? 'Add at least two valid IP addresses in Compare to visualize their enclosing supernet.'
              : 'Mixed IPv4 and IPv6 addresses cannot share a single numeric address axis. Switch to homogeneous entries or check the ASN cluster map below.'}
          </div>
        ) : (
          <div className="mt-7 space-y-6">
            {/* Slice controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-y border-white/[0.07] py-3.5">
              <div className="text-[13px] text-[#b4c8c6]">
                Enclosing supernet:{' '}
                <span className="font-mono text-teal-300 font-semibold tabular-nums">
                  {geometry.range.enclosingCidr}
                </span>
                <span className="mx-2 text-white/20">·</span>
                <span className="font-mono text-[#e4c177] tabular-nums">
                  {geometry.range.totalAddressesFormatted}
                </span>{' '}
                total addresses
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[12px] text-[#839997] mr-1 whitespace-nowrap">
                  Slice boundary:
                </span>
                {[1, 2, 3, 4].map((step) => {
                  const target = commonPrefix + step;
                  if (target > summary.maxBits) return null;
                  const active = activeSlicePrefix === target;
                  return (
                    <button
                      key={step}
                      type="button"
                      onClick={() => setSliceOffset(step)}
                      className={`px-2.5 py-1 rounded-md font-mono text-[12px] transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                        active
                          ? 'bg-teal-400/20 text-teal-200 border border-teal-300/45'
                          : 'bg-white/[0.04] text-[#90a5a2] border border-white/[0.07] hover:text-white'
                      }`}
                    >
                      /{target}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Proportional Supernet Axis */}
            <div className="pt-4 pb-2">
              <div className="relative h-28 rounded-xl border border-white/[0.08] bg-[#060b0f]/80 px-4 sm:px-6 overflow-hidden">
                {/* Subnet slice vertical dividers */}
                {Array.from({ length: geometry.bucketCount - 1 }).map((_, idx) => {
                  const left = ((idx + 1) / geometry.bucketCount) * 100;
                  return (
                    <div
                      key={idx}
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 border-l border-dashed border-teal-300/25"
                      style={{ left: `${left}%` }}
                    />
                  );
                })}

                {/* Main glowing axis line */}
                <div
                  aria-hidden="true"
                  className="absolute left-5 right-5 top-1/2 h-[2px] -translate-y-1/2 rounded-full"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(45,212,191,0.35), rgba(45,212,191,0.85), rgba(228,193,119,0.7))',
                  }}
                />

                {/* Plotted IP markers */}
                {geometry.points.map((pt, i) => {
                  const clampedLeft = Math.max(4, Math.min(96, pt.pct));
                  const rowTop = i % 2 === 0 ? 'top-3' : 'bottom-3';
                  return (
                    <div
                      key={pt.entry.id}
                      className="absolute top-0 bottom-0 -translate-x-1/2 flex flex-col items-center justify-center"
                      style={{ left: `${clampedLeft}%` }}
                    >
                      <span
                        className={`absolute whitespace-nowrap font-mono text-[11px] text-[#e8f5f3] bg-[#0b1318]/95 border border-white/[0.12] px-2 py-0.5 rounded-md tabular-nums ${rowTop}`}
                      >
                        #{pt.idx + 1} · {pt.entry.normalizedIp}
                      </span>
                      <span
                        className="relative z-10 h-3.5 w-3.5 rounded-full border-2 border-[#05090d]"
                        style={{
                          background: i % 2 === 0 ? '#2dd4bf' : '#e4c177',
                          boxShadow:
                            i % 2 === 0
                              ? '0 0 14px rgba(45,212,191,0.8)'
                              : '0 0 14px rgba(228,193,119,0.75)',
                        }}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="mt-2 flex items-center justify-between text-[11.5px] font-mono text-[#7d9593] tabular-nums">
                <span>{geometry.range.networkIp} (Network)</span>
                <span>{geometry.range.broadcastIp} (Broadcast)</span>
              </div>
            </div>

            {/* Sliced Sub-Buckets */}
            <div>
              <h3 className="text-[13.5px] font-medium text-[#d5e7e5] mb-3">
                Membership inside /{activeSlicePrefix} buckets (
                <span className="font-mono tabular-nums">
                  {formatBigIntCount(1n << BigInt(summary.maxBits - activeSlicePrefix))}
                </span>{' '}
                IPs each)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {geometry.buckets.map((bucket) => (
                  <div
                    key={bucket.key}
                    className="rounded-xl border border-white/[0.09] bg-white/[0.025] p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[13.5px] font-semibold text-teal-300 tabular-nums">
                        {bucket.cidr}
                      </span>
                      <span className="text-[11.5px] text-[#839997] tabular-nums">
                        {bucket.members.length}{' '}
                        {bucket.members.length === 1 ? 'entry' : 'entries'}
                      </span>
                    </div>
                    <ul className="mt-3 space-y-1.5 border-t border-white/[0.06] pt-2.5">
                      {bucket.members.map((m) => (
                        <li
                          key={m.id}
                          className="flex items-center justify-between gap-2 text-[12.5px]"
                        >
                          <span className="font-mono text-[#e7f3f1] truncate">
                            {m.normalizedIp}
                          </span>
                          <span className="text-[#7e9593] truncate text-[11.5px]">
                            {m.label || `IPv${m.version}`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Organization / ASN Cluster Overview */}
      <section className="glass-panel specular-edge rounded-2xl p-6 sm:p-8">
        <h3 className="font-display text-[20px] font-semibold tracking-tight text-[#f1f8f7]">
          Ownership &amp; Autonomous System Clusters
        </h3>
        <p className="mt-1 text-[13.5px] text-[#8fa4a2]">
          Even when IP addresses live in separate subnets, shared ASNs reveal common operators.
        </p>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {clusters.map((cluster, idx) => (
            <div
              key={`${cluster.label}-${idx}`}
              className={`rounded-xl border p-4 transition-colors ${
                cluster.members.length >= 2
                  ? 'border-[#e4c177]/35 bg-[#e4c177]/[0.06]'
                  : 'border-white/[0.09] bg-white/[0.025]'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className={`font-mono text-[14px] font-semibold ${
                    cluster.isAsn ? 'text-[#e4c177]' : 'text-[#eaf4f2]'
                  }`}
                >
                  {cluster.label}
                </span>
                <span className="text-[11.5px] text-[#8ca29f] whitespace-nowrap">
                  {cluster.members.length >= 2
                    ? `${cluster.members.length} linked`
                    : '1 endpoint'}
                </span>
              </div>
              <div className="mt-1 text-[12.5px] text-[#9cb1ae] truncate">{cluster.sub}</div>
              <div className="mt-3 pt-2.5 border-t border-white/[0.07] space-y-1">
                {cluster.members.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 text-[12.5px] font-mono text-[#deecea]"
                  >
                    <span className="truncate">{m.canonicalCidr}</span>
                    {m.label && (
                      <span className="font-sans text-[11px] text-[#7f9694] truncate">
                        {m.label}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
