import type { EnrichmentData, ParsedEntry } from './types';

// In-memory cache keyed by normalized IP so repeated comparisons stay snappy
const lookupCache = new Map<string, EnrichmentData>();

async function fetchJsonWithTimeout(url: string, timeoutMs = 6000): Promise<unknown> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    window.clearTimeout(timer);
  }
}

interface RipeNetworkInfoResponse {
  data?: {
    asns?: string[];
    prefix?: string;
  };
}

interface IpWhoIsResponse {
  success?: boolean;
  country?: string;
  country_code?: string;
  region?: string;
  city?: string;
  connection?: {
    asn?: number;
    org?: string;
    isp?: string;
  };
}

interface RdapResponse {
  name?: string;
  handle?: string;
  country?: string;
  cidr0_cidrs?: Array<{ v4prefix?: string; v6prefix?: string; length?: number }>;
  startAddress?: string;
  endAddress?: string;
  port43?: string;
  entities?: Array<{
    roles?: string[];
    vcardArray?: [string, Array<[string, Record<string, unknown>, string, string]>];
  }>;
}

function extractRdapOrg(rdap: RdapResponse): string | undefined {
  if (!Array.isArray(rdap.entities)) return undefined;
  for (const entity of rdap.entities) {
    if (Array.isArray(entity.vcardArray?.[1])) {
      const fn = entity.vcardArray[1].find((item) => item[0] === 'fn');
      if (fn && typeof fn[3] === 'string' && fn[3].trim()) {
        return fn[3].trim();
      }
    }
  }
  return undefined;
}

function extractRdapCidr(rdap: RdapResponse): string | undefined {
  const c = rdap.cidr0_cidrs?.[0];
  if (!c) return undefined;
  const prefix = c.v4prefix ?? c.v6prefix;
  if (prefix && typeof c.length === 'number') {
    return `${prefix}/${c.length}`;
  }
  return undefined;
}

function inferRir(port43?: string): string | undefined {
  if (!port43) return undefined;
  const lower = port43.toLowerCase();
  if (lower.includes('arin')) return 'ARIN';
  if (lower.includes('ripe')) return 'RIPE NCC';
  if (lower.includes('apnic')) return 'APNIC';
  if (lower.includes('lacnic')) return 'LACNIC';
  if (lower.includes('afrinic')) return 'AFRINIC';
  return undefined;
}

export async function lookupIpEnrichment(entry: ParsedEntry): Promise<EnrichmentData> {
  const queryIp = entry.isV4Mapped && entry.mappedV4Ip ? entry.mappedV4Ip : entry.normalizedIp;

  if (!entry.isPublicRoutable) {
    return {
      ip: queryIp,
      status: 'private',
      org: entry.scopeLabel,
      sourceTrail: ['Local RFC Classifier'],
      fetchedAt: Date.now(),
    };
  }

  const cached = lookupCache.get(queryIp);
  if (cached && cached.status === 'ok') {
    return cached;
  }

  const result: EnrichmentData = {
    ip: queryIp,
    status: 'loading',
    sourceTrail: [],
  };

  const [ripeRes, ipwhoRes, rdapRes] = await Promise.allSettled([
    fetchJsonWithTimeout(
      `https://stat.ripe.net/data/network-info/data.json?resource=${encodeURIComponent(queryIp)}`,
      5500
    ) as Promise<RipeNetworkInfoResponse>,
    fetchJsonWithTimeout(`https://ipwho.is/${encodeURIComponent(queryIp)}`, 5500) as Promise<IpWhoIsResponse>,
    fetchJsonWithTimeout(`https://rdap.org/ip/${encodeURIComponent(queryIp)}`, 6000) as Promise<RdapResponse>,
  ]);

  if (ripeRes.status === 'fulfilled' && ripeRes.value?.data) {
    const firstAsn = ripeRes.value.data.asns?.[0];
    if (firstAsn) {
      result.asn = `AS${firstAsn.replace(/^AS/i, '')}`;
      result.asnNumber = Number(firstAsn.replace(/^AS/i, '')) || undefined;
    }
    if (ripeRes.value.data.prefix) {
      result.bgpPrefix = ripeRes.value.data.prefix;
    }
    if (firstAsn || ripeRes.value.data.prefix) {
      result.sourceTrail.push('RIPEstat');
    }
  }

  if (ipwhoRes.status === 'fulfilled' && ipwhoRes.value?.success !== false) {
    const d = ipwhoRes.value;
    if (!result.asn && d.connection?.asn) {
      result.asn = `AS${d.connection.asn}`;
      result.asnNumber = d.connection.asn;
    }
    result.org = d.connection?.org || result.org;
    result.isp = d.connection?.isp || result.isp;
    result.country = d.country || result.country;
    result.countryCode = d.country_code || result.countryCode;
    result.region = d.region || result.region;
    result.city = d.city || result.city;
    if (d.connection?.org || d.connection?.isp || d.country) {
      result.sourceTrail.push('ipwho.is');
    }
  }

  if (rdapRes.status === 'fulfilled' && rdapRes.value) {
    const r = rdapRes.value;
    result.rdapName = r.name || undefined;
    result.rdapHandle = r.handle || undefined;
    result.rdapCidr = extractRdapCidr(r);
    result.rdapCountry = r.country || undefined;
    result.rir = inferRir(r.port43);
    const rdapOrg = extractRdapOrg(r);
    if (!result.org && rdapOrg) {
      result.org = rdapOrg;
    }
    if (!result.countryCode && r.country) {
      result.countryCode = r.country;
    }
    if (r.name || result.rdapCidr || rdapOrg) {
      result.sourceTrail.push('RDAP');
    }
  }

  result.fetchedAt = Date.now();
  if (result.sourceTrail.length > 0) {
    result.status = 'ok';
    lookupCache.set(queryIp, result);
  } else {
    result.status = 'error';
    result.errorMessage = 'Public registry lookup unavailable or blocked in this network.';
  }

  return result;
}
