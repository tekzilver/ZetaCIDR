import { Check, Copy, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import type { EnrichmentData, ParsedEntry } from '../lib/types';

interface EndpointTableProps {
  entries: ParsedEntry[];
  enrichment: Record<string, EnrichmentData>;
  liveLookupEnabled: boolean;
  onRetryLookup: (entry: ParsedEntry) => void;
}

export function EndpointTable({
  entries,
  enrichment,
  liveLookupEnabled,
  onRetryLookup,
}: EndpointTableProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (entries.length === 0) return null;

  const copyAddress = (id: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1400);
  };

  return (
    <section className="glass-panel specular-edge rounded-2xl p-5 sm:p-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-4">
        <div>
          <h3 className="font-display text-[17px] font-semibold tracking-tight text-[#eef6f5]">
            Endpoint &amp; Registry Ledger
          </h3>
          <p className="mt-1 text-[13px] text-[#8fa4a2]">
            Shows whether each IP is private or public, which live network block (BGP Prefix) carries its traffic, and which company or provider registered it.
          </p>
        </div>
        <div className="text-[12px] text-[#7f9694]">
          Sources: Local Math · RIPEstat · RDAP · ipwho.is
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-left border-collapse">
          <thead>
            <tr className="border-b border-white/[0.08] text-[11.5px] font-medium text-[#819896]">
              <th className="py-2.5 pr-4">Endpoint</th>
              <th className="py-2.5 pr-4">Scope</th>
              <th className="py-2.5 pr-4">BGP Prefix</th>
              <th className="py-2.5 pr-4">ASN / Organization</th>
              <th className="py-2.5 pr-4">RDAP Block</th>
              <th className="py-2.5 pr-4">Location</th>
              <th className="py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.055] text-[13px]">
            {entries.map((entry, idx) => {
              const data = enrichment[entry.id];
              const isLoading = data?.status === 'loading';
              const isPrivate = !entry.isPublicRoutable;
              const hasError = data?.status === 'error';

              return (
                <tr
                  key={entry.id}
                  className="hover:bg-white/[0.025] transition-colors duration-150"
                >
                  <td className="py-3 pr-4 align-middle">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-[#6d8482] tabular-nums">
                        #{idx + 1}
                      </span>
                      <span className="font-mono font-medium text-[#eef6f5] tabular-nums">
                        {entry.canonicalCidr}
                      </span>
                    </div>
                    {entry.label && (
                      <div className="pl-6 text-[11.5px] text-[#839997] mt-0.5">
                        {entry.label}
                      </div>
                    )}
                  </td>

                  <td className="py-3 pr-4 align-middle">
                    <span className="text-[#c5d8d6] text-[12.5px] whitespace-nowrap">
                      IPv{entry.version}
                      <span className="mx-1.5 text-white/20">·</span>
                      <span className={entry.isPublicRoutable ? 'text-teal-300' : 'text-[#e4c177]'}>
                        {entry.scopeLabel}
                      </span>
                    </span>
                  </td>

                  <td className="py-3 pr-4 align-middle font-mono text-[12.5px] tabular-nums">
                    {isPrivate ? (
                      <span className="text-[#6f8684]">Local only</span>
                    ) : !liveLookupEnabled ? (
                      <span className="text-[#6f8684]">Paused</span>
                    ) : isLoading ? (
                      <div className="h-4 w-24 rounded bg-white/[0.07] animate-shimmer" />
                    ) : data?.bgpPrefix ? (
                      <span className="text-[#e1f1ef]">{data.bgpPrefix}</span>
                    ) : (
                      <span className="text-[#6f8684]">—</span>
                    )}
                  </td>

                  <td className="py-3 pr-4 align-middle max-w-[230px]">
                    {isPrivate ? (
                      <span className="text-[#7c9391] text-[12.5px]">Non-routable range</span>
                    ) : !liveLookupEnabled ? (
                      <span className="text-[#6f8684] text-[12.5px]">Lookup disabled</span>
                    ) : isLoading ? (
                      <div className="h-4 w-36 rounded bg-white/[0.07] animate-shimmer" />
                    ) : hasError ? (
                      <button
                        type="button"
                        onClick={() => onRetryLookup(entry)}
                        className="inline-flex items-center gap-1.5 text-[12px] text-[#e4c177] hover:underline cursor-pointer"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Lookup unavailable · Retry
                      </button>
                    ) : data?.asn || data?.org ? (
                      <div className="min-w-0">
                        <div className="truncate text-[#eaf4f2]">
                          {data.asn && (
                            <span className="font-mono text-teal-300 mr-1.5 tabular-nums">
                              {data.asn}
                            </span>
                          )}
                          <span className="text-[12.5px] text-[#bdd0ce]">
                            {data.org ?? data.isp ?? data.rdapName ?? 'Unknown org'}
                          </span>
                        </div>
                        {data.sourceTrail.length > 0 && (
                          <div className="text-[10.5px] text-[#6e8583] mt-0.5">
                            {data.sourceTrail.join(' · ')}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-[#6f8684]">—</span>
                    )}
                  </td>

                  <td className="py-3 pr-4 align-middle font-mono text-[12.5px] tabular-nums">
                    {isPrivate ? (
                      <span className="text-[#6f8684]">—</span>
                    ) : isLoading ? (
                      <div className="h-4 w-24 rounded bg-white/[0.07] animate-shimmer" />
                    ) : data?.rdapCidr ? (
                      <div>
                        <span className="text-[#d7e8e6]">{data.rdapCidr}</span>
                        {data.rir && (
                          <div className="font-sans text-[10.5px] text-[#708785]">{data.rir}</div>
                        )}
                      </div>
                    ) : (
                      <span className="text-[#6f8684]">—</span>
                    )}
                  </td>

                  <td className="py-3 pr-4 align-middle text-[12.5px] text-[#b4c8c6]">
                    {isPrivate ? (
                      <span className="text-[#6f8684]">—</span>
                    ) : isLoading ? (
                      <div className="h-4 w-20 rounded bg-white/[0.07] animate-shimmer" />
                    ) : data?.city || data?.country ? (
                      <span className="whitespace-nowrap">
                        {[data.city, data.countryCode ?? data.country].filter(Boolean).join(', ')}
                      </span>
                    ) : data?.countryCode ? (
                      <span className="font-mono">{data.countryCode}</span>
                    ) : (
                      <span className="text-[#6f8684]">—</span>
                    )}
                  </td>

                  <td className="py-3 text-right align-middle">
                    <button
                      type="button"
                      onClick={() => copyAddress(entry.id, entry.canonicalCidr)}
                      className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-white/[0.03] px-2.5 py-1 text-[11.5px] text-[#c7dad8] hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {copiedId === entry.id ? (
                        <>
                          <Check className="h-3 w-3 text-teal-300" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
