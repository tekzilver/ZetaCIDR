import type {
  ComparisonPreset,
  EnrichmentData,
  GroupSummary,
  IpVersion,
  PairAnalysis,
  ParsedEntry,
  ScopeKind,
} from './types';

const MASK32 = (1n << 32n) - 1n;
const MASK128 = (1n << 128n) - 1n;
const V4_MAPPED_PREFIX = 0xffffn << 32n;

export const IPV4_MASK_OPTIONS = [8, 12, 16, 20, 22, 24, 25, 26, 27, 28, 29, 30, 32];
export const IPV6_MASK_OPTIONS = [32, 48, 56, 64, 80, 96, 112, 128];

export const COMPARISON_PRESETS: ComparisonPreset[] = [
  {
    id: 'cloudflare',
    name: 'Cloudflare DNS',
    summary: 'Different /24s, same AS13335',
    targetMask: '24',
    entries: [
      { value: '1.1.1.1', label: 'Primary DNS' },
      { value: '1.0.0.1', label: 'Secondary DNS' },
      { value: '1.1.1.2', label: 'Malware Block' },
    ],
  },
  {
    id: 'google-dns',
    name: 'Google Public DNS',
    summary: 'Same /16 and AS15169',
    targetMask: '24',
    entries: [
      { value: '8.8.8.8', label: 'Resolver A' },
      { value: '8.8.4.4', label: 'Resolver B' },
    ],
  },
  {
    id: 'lan-subnet',
    name: 'Office LAN Audit',
    summary: 'Mixed /24 containment check',
    targetMask: '24',
    entries: [
      { value: '192.168.1.10', label: 'Gateway' },
      { value: '192.168.1.42', label: 'Workstation' },
      { value: '192.168.1.250/24', label: 'Printer CIDR' },
      { value: '192.168.2.15', label: 'Guest VLAN' },
    ],
  },
  {
    id: 'mixed-stack',
    name: 'Dual-Stack Bridge',
    summary: 'IPv4 + IPv4-mapped IPv6',
    targetMask: '24',
    entries: [
      { value: '10.24.0.12', label: 'IPv4 Node' },
      { value: '::ffff:10.24.0.12', label: 'Mapped v6' },
      { value: '10.24.1.200', label: 'Adjacent Pod' },
    ],
  },
  {
    id: 'ipv6-pair',
    name: 'IPv6 Anycast',
    summary: 'Compare /48 vs /32 prefixes',
    targetMask: '48',
    entries: [
      { value: '2606:4700:4700::1111', label: 'Cloudflare v6' },
      { value: '2606:4700:4700::1001', label: 'Cloudflare Alt' },
      { value: '2001:4860:4860::8888', label: 'Google v6' },
    ],
  },
];

export function maskBits(version: IpVersion, prefix: number): bigint {
  const max = version === 4 ? 32 : 128;
  const full = version === 4 ? MASK32 : MASK128;
  if (prefix <= 0) return 0n;
  if (prefix >= max) return full;
  const shift = BigInt(max - prefix);
  return (full << shift) & full;
}

export function parseIPv4(input: string): bigint | null {
  const parts = input.split('.');
  if (parts.length !== 4) return null;
  let value = 0n;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith('0')) return null;
    const num = Number(part);
    if (num < 0 || num > 255) return null;
    value = (value << 8n) | BigInt(num);
  }
  return value;
}

export function formatIPv4(value: bigint): string {
  const v = value & MASK32;
  return [
    Number((v >> 24n) & 0xffn),
    Number((v >> 16n) & 0xffn),
    Number((v >> 8n) & 0xffn),
    Number(v & 0xffn),
  ].join('.');
}

export function parseIPv6(rawInput: string): bigint | null {
  const cleaned = rawInput.split('%')[0].trim().toLowerCase();
  if (!cleaned || !cleaned.includes(':')) return null;
  if (cleaned.includes(':::')) return null;

  const doubleColonParts = cleaned.split('::');
  if (doubleColonParts.length > 2) return null;

  const parseSegmentList = (segStr: string): number[] | null => {
    if (!segStr) return [];
    const tokens = segStr.split(':');
    const out: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.includes('.')) {
        if (i !== tokens.length - 1) return null;
        const v4 = parseIPv4(tok);
        if (v4 === null) return null;
        out.push(Number((v4 >> 16n) & 0xffffn));
        out.push(Number(v4 & 0xffffn));
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
        out.push(parseInt(tok, 16));
      }
    }
    return out;
  };

  let groups: number[];
  if (doubleColonParts.length === 2) {
    const left = parseSegmentList(doubleColonParts[0]);
    const right = parseSegmentList(doubleColonParts[1]);
    if (!left || !right) return null;
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    groups = [...left, ...new Array<number>(missing).fill(0), ...right];
  } else {
    const parsed = parseSegmentList(cleaned);
    if (!parsed || parsed.length !== 8) return null;
    groups = parsed;
  }

  let value = 0n;
  for (const g of groups) {
    value = (value << 16n) | BigInt(g);
  }
  return value & MASK128;
}

export function formatIPv6(value: bigint): string {
  const v = value & MASK128;
  const groups: number[] = [];
  for (let i = 7; i >= 0; i--) {
    groups.push(Number((v >> BigInt(i * 16)) & 0xffffn));
  }

  // RFC 5952 longest zero-run compression
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;

  for (let i = 0; i < 8; i++) {
    if (groups[i] === 0) {
      if (curStart === -1) curStart = i;
      curLen++;
      if (curLen > bestLen) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }

  if (bestLen < 2) {
    return groups.map((g) => g.toString(16)).join(':');
  }

  const left = groups.slice(0, bestStart).map((g) => g.toString(16)).join(':');
  const right = groups.slice(bestStart + bestLen).map((g) => g.toString(16)).join(':');
  return `${left}::${right}`;
}

export function formatIp(version: IpVersion, value: bigint): string {
  return version === 4 ? formatIPv4(value) : formatIPv6(value);
}

export function toBinary(version: IpVersion, value: bigint): string {
  const bits = version === 4 ? 32 : 128;
  return (value & (version === 4 ? MASK32 : MASK128)).toString(2).padStart(bits, '0');
}

function inCidr(version: IpVersion, value: bigint, base: string, prefix: number): boolean {
  const baseVal = version === 4 ? parseIPv4(base) : parseIPv6(base);
  if (baseVal === null) return false;
  const m = maskBits(version, prefix);
  return (value & m) === (baseVal & m);
}

export function classifyScope(
  version: IpVersion,
  value: bigint
): { scope: ScopeKind; label: string; isPublicRoutable: boolean; isV4Mapped: boolean; mappedV4Value?: bigint } {
  if (version === 4) {
    if (inCidr(4, value, '0.0.0.0', 8)) {
      return { scope: 'unspecified', label: 'Unspecified (0.0.0.0/8)', isPublicRoutable: false, isV4Mapped: false };
    }
    if (inCidr(4, value, '10.0.0.0', 8)) {
      return { scope: 'private', label: 'Private RFC 1918 (10/8)', isPublicRoutable: false, isV4Mapped: false };
    }
    if (inCidr(4, value, '100.64.0.0', 10)) {
      return { scope: 'cgnat', label: 'CGNAT RFC 6598', isPublicRoutable: false, isV4Mapped: false };
    }
    if (inCidr(4, value, '127.0.0.0', 8)) {
      return { scope: 'loopback', label: 'Loopback (127/8)', isPublicRoutable: false, isV4Mapped: false };
    }
    if (inCidr(4, value, '169.254.0.0', 16)) {
      return { scope: 'link-local', label: 'Link-Local (169.254/16)', isPublicRoutable: false, isV4Mapped: false };
    }
    if (inCidr(4, value, '172.16.0.0', 12)) {
      return { scope: 'private', label: 'Private RFC 1918 (172.16/12)', isPublicRoutable: false, isV4Mapped: false };
    }
    if (inCidr(4, value, '192.0.2.0', 24) || inCidr(4, value, '198.51.100.0', 24) || inCidr(4, value, '203.0.113.0', 24)) {
      return { scope: 'documentation', label: 'Documentation (TEST-NET)', isPublicRoutable: false, isV4Mapped: false };
    }
    if (inCidr(4, value, '192.168.0.0', 16)) {
      return { scope: 'private', label: 'Private RFC 1918 (192.168/16)', isPublicRoutable: false, isV4Mapped: false };
    }
    if (inCidr(4, value, '224.0.0.0', 4)) {
      return { scope: 'multicast', label: 'Multicast (224/4)', isPublicRoutable: false, isV4Mapped: false };
    }
    if (value === MASK32) {
      return { scope: 'broadcast', label: 'Limited Broadcast', isPublicRoutable: false, isV4Mapped: false };
    }
    if (inCidr(4, value, '240.0.0.0', 4)) {
      return { scope: 'reserved', label: 'Reserved (240/4)', isPublicRoutable: false, isV4Mapped: false };
    }
    return { scope: 'public', label: 'Public Global IPv4', isPublicRoutable: true, isV4Mapped: false };
  }

  // IPv6
  if (value === 0n) {
    return { scope: 'unspecified', label: 'Unspecified (::)', isPublicRoutable: false, isV4Mapped: false };
  }
  if (value === 1n) {
    return { scope: 'loopback', label: 'Loopback (::1)', isPublicRoutable: false, isV4Mapped: false };
  }
  if ((value >> 32n) === 0xffffn) {
    const mappedV4 = value & MASK32;
    const inner = classifyScope(4, mappedV4);
    return {
      scope: 'v4-mapped',
      label: `IPv4-Mapped (${inner.scope === 'public' ? 'Public' : 'Private'})`,
      isPublicRoutable: inner.isPublicRoutable,
      isV4Mapped: true,
      mappedV4Value: mappedV4,
    };
  }
  if (inCidr(6, value, 'fc00::', 7)) {
    return { scope: 'ula', label: 'Unique Local IPv6 (fc00::/7)', isPublicRoutable: false, isV4Mapped: false };
  }
  if (inCidr(6, value, 'fe80::', 10)) {
    return { scope: 'link-local', label: 'Link-Local IPv6 (fe80::/10)', isPublicRoutable: false, isV4Mapped: false };
  }
  if (inCidr(6, value, '2001:db8::', 32)) {
    return { scope: 'documentation', label: 'Documentation IPv6', isPublicRoutable: false, isV4Mapped: false };
  }
  if (inCidr(6, value, 'ff00::', 8)) {
    return { scope: 'multicast', label: 'Multicast IPv6 (ff00::/8)', isPublicRoutable: false, isV4Mapped: false };
  }
  return { scope: 'public', label: 'Public Global IPv6', isPublicRoutable: true, isV4Mapped: false };
}

export function parseIpEntry(id: string, rawInput: string, label = ''): ParsedEntry | { error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { error: 'Enter an IP address or CIDR block.' };
  }

  // Strip optional brackets around IPv6 like [2606::1]
  const unwrapped = trimmed.replace(/^\[([^\]]+)\]/, '$1');
  const slashParts = unwrapped.split('/');
  if (slashParts.length > 2) {
    return { error: 'Invalid CIDR notation.' };
  }

  const ipPart = slashParts[0].trim();
  const hasExplicitPrefix = slashParts.length === 2 && slashParts[1].trim() !== '';

  let version: IpVersion;
  let value: bigint | null;

  if (ipPart.includes(':')) {
    version = 6;
    value = parseIPv6(ipPart);
  } else {
    version = 4;
    value = parseIPv4(ipPart);
  }

  if (value === null) {
    return { error: `Unrecognized IP address: ${ipPart}` };
  }

  const maxBits = version === 4 ? 32 : 128;
  let prefix = maxBits;

  if (hasExplicitPrefix) {
    const pStr = slashParts[1].trim();
    if (!/^\d{1,3}$/.test(pStr)) {
      return { error: `Invalid prefix length: /${pStr}` };
    }
    prefix = Number(pStr);
    if (prefix < 0 || prefix > maxBits) {
      return { error: `Prefix /${prefix} is out of range for IPv${version} (0–${maxBits}).` };
    }
  }

  const m = maskBits(version, prefix);
  const full = version === 4 ? MASK32 : MASK128;
  const networkValue = value & m;
  const broadcastValue = networkValue | (~m & full);

  const normalizedIp = formatIp(version, value);
  const networkIp = formatIp(version, networkValue);
  const broadcastIp = formatIp(version, broadcastValue);
  const scopeInfo = classifyScope(version, value);

  return {
    id,
    raw: trimmed,
    label: label.trim(),
    normalizedIp,
    canonicalCidr: hasExplicitPrefix ? `${networkIp}/${prefix}` : `${normalizedIp}/${prefix}`,
    version,
    prefix,
    hasExplicitPrefix,
    value,
    networkValue,
    broadcastValue,
    networkIp,
    broadcastIp,
    scope: scopeInfo.scope,
    scopeLabel: scopeInfo.label,
    isPublicRoutable: scopeInfo.isPublicRoutable,
    isV4Mapped: scopeInfo.isV4Mapped,
    mappedV4Ip: scopeInfo.mappedV4Value !== undefined ? formatIPv4(scopeInfo.mappedV4Value) : undefined,
    mappedV4Value: scopeInfo.mappedV4Value,
    binary: toBinary(version, value),
  };
}

export function commonPrefixLength(version: IpVersion, a: bigint, b: bigint): number {
  const maxBits = version === 4 ? 32 : 128;
  const diff = (a ^ b) & (version === 4 ? MASK32 : MASK128);
  if (diff === 0n) return maxBits;
  const diffBin = diff.toString(2).padStart(maxBits, '0');
  const firstOne = diffBin.indexOf('1');
  return firstOne === -1 ? maxBits : firstOne;
}

export function formatBigIntCount(count: bigint): string {
  if (count < 1_000_000_000n) {
    return count.toLocaleString('en-US');
  }
  const str = count.toString();
  const digits = str.length;
  const lead = `${str[0]}.${str.slice(1, 3)}`;
  if (digits > 18) {
    return `~${lead} × 10^${digits - 1}`;
  }
  return count.toLocaleString('en-US');
}

export function getRangeMetrics(version: IpVersion, prefix: number, baseValue: bigint) {
  const maxBits = version === 4 ? 32 : 128;
  const full = version === 4 ? MASK32 : MASK128;
  const m = maskBits(version, prefix);
  const networkValue = baseValue & m;
  const broadcastValue = networkValue | (~m & full);
  const totalAddresses = 1n << BigInt(maxBits - prefix);
  const wildcardValue = ~m & full;

  let firstUsable = formatIp(version, networkValue);
  let lastUsable = formatIp(version, broadcastValue);
  let usableFormatted = formatBigIntCount(totalAddresses);

  if (version === 4) {
    if (prefix <= 30) {
      firstUsable = formatIPv4(networkValue + 1n);
      lastUsable = formatIPv4(broadcastValue - 1n);
      usableFormatted = formatBigIntCount(totalAddresses - 2n);
    } else if (prefix === 31) {
      usableFormatted = '2 (RFC 3021 point-to-point)';
    } else {
      usableFormatted = '1 (single host)';
    }
  } else {
    usableFormatted = prefix === 128 ? '1 (single host)' : formatBigIntCount(totalAddresses);
  }

  return {
    networkIp: formatIp(version, networkValue),
    broadcastIp: formatIp(version, broadcastValue),
    networkValue,
    broadcastValue,
    enclosingCidr: `${formatIp(version, networkValue)}/${prefix}`,
    subnetMask: formatIp(version, m),
    wildcardMask: formatIp(version, wildcardValue),
    firstUsable,
    lastUsable,
    totalAddresses,
    totalAddressesFormatted: formatBigIntCount(totalAddresses),
    usableAddressesFormatted: usableFormatted,
  };
}

export function extractIpsFromText(text: string): string[] {
  const tokens = text
    .split(/[\s,;|\t\r\n"']+/)
    .map((t) => t.trim().replace(/^\[|\]$/g, ''))
    .filter(Boolean);

  const seen = new Set<string>();
  const valid: string[] = [];

  for (const token of tokens) {
    const cleaned = token.replace(/[.)]+$/, '');
    const parsed = parseIpEntry('tmp', cleaned);
    if (!('error' in parsed) && !seen.has(parsed.raw)) {
      seen.add(parsed.raw);
      valid.push(parsed.raw);
    }
  }
  return valid;
}

function getEffectiveIp(entry: ParsedEntry): { version: IpVersion; value: bigint; prefix: number } | null {
  if (entry.version === 4) {
    return { version: 4, value: entry.value, prefix: entry.prefix };
  }
  if (entry.isV4Mapped && entry.mappedV4Value !== undefined) {
    return { version: 4, value: entry.mappedV4Value, prefix: Math.max(0, entry.prefix - 96) };
  }
  return null;
}

export function comparePair(
  a: ParsedEntry,
  b: ParsedEntry,
  aIndex: number,
  bIndex: number,
  targetMask: number | null,
  enrichment: Record<string, EnrichmentData>
): PairAnalysis {
  const eA = enrichment[a.id];
  const eB = enrichment[b.id];

  const sameAsn = Boolean(eA?.asn && eB?.asn && eA.asn === eB.asn);
  const sameBgpPrefix = Boolean(eA?.bgpPrefix && eB?.bgpPrefix && eA.bgpPrefix === eB.bgpPrefix);
  const sameRdapBlock = Boolean(eA?.rdapCidr && eB?.rdapCidr && eA.rdapCidr === eB.rdapCidr);

  // Check IPv4-mapped bridge across v4 and v6
  const v4A = getEffectiveIp(a);
  const v4B = getEffectiveIp(b);
  const v4MappedBridge = a.version !== b.version && v4A !== null && v4B !== null;

  if (a.version !== b.version && !v4MappedBridge) {
    return {
      aId: a.id,
      bId: b.id,
      aIndex,
      bIndex,
      versionMatch: false,
      commonPrefix: 0,
      maxBits: 128,
      enclosingCidr: 'Cross-family',
      sameTargetSubnet: false,
      targetMask,
      aContainsB: false,
      bContainsA: false,
      exactSameIp: false,
      v4MappedMatch: false,
      sameBgpPrefix,
      sameAsn,
      sameRdapBlock,
      samePrivateScope: false,
      distance: null,
      distanceFormatted: 'N/A',
      level: sameAsn ? 'same-asn' : 'mixed-family',
      headline: sameAsn ? `Mixed IPv4/IPv6 · Same ${eA?.asn}` : 'Different IP Families (v4 vs v6)',
      shortLabel: sameAsn ? 'Same ASN' : 'v4 ↔ v6',
      reason: sameAsn
        ? `Different address families, yet live BGP confirms both announce from ${eA?.asn}${eA?.org ? ` (${eA.org})` : ''}.`
        : 'IPv4 and IPv6 use separate address spaces and cannot share a native subnet without tunneling or mapping.',
    };
  }

  const version: IpVersion = v4MappedBridge ? 4 : a.version;
  const valA = v4MappedBridge ? v4A!.value : a.value;
  const valB = v4MappedBridge ? v4B!.value : b.value;
  const preA = v4MappedBridge ? v4A!.prefix : a.prefix;
  const preB = v4MappedBridge ? v4B!.prefix : b.prefix;
  const maxBits = version === 4 ? 32 : 128;

  const commonPrefix = commonPrefixLength(version, valA, valB);
  const enclosingRange = getRangeMetrics(version, commonPrefix, valA);
  const distance = valA >= valB ? valA - valB : valB - valA;
  const distanceFormatted = formatBigIntCount(distance);

  const exactSameIp = valA === valB;
  const mA = maskBits(version, preA);
  const mB = maskBits(version, preB);
  const aContainsB = a.hasExplicitPrefix && (valB & mA) === (valA & mA);
  const bContainsA = b.hasExplicitPrefix && (valA & mB) === (valB & mB);

  const effectiveTarget =
    targetMask !== null && targetMask >= 0 && targetMask <= maxBits ? targetMask : null;
  const sameTargetSubnet =
    effectiveTarget !== null
      ? (valA & maskBits(version, effectiveTarget)) === (valB & maskBits(version, effectiveTarget))
      : false;

  const samePrivateScope =
    a.scope === 'private' && b.scope === 'private' && a.scopeLabel === b.scopeLabel;

  let level: PairAnalysis['level'] = 'unrelated';
  let headline = 'Separate Networks';
  let shortLabel = `/${commonPrefix}`;
  let reason = `Diverges at bit ${commonPrefix + 1}; minimal enclosing block is ${enclosingRange.enclosingCidr}.`;

  if (exactSameIp && !v4MappedBridge) {
    level = 'exact';
    headline = 'Identical Address';
    shortLabel = 'Exact';
    reason = 'Both entries resolve to the exact same binary address.';
  } else if (v4MappedBridge && exactSameIp) {
    level = 'mapped';
    headline = 'Identical via IPv4-Mapped IPv6';
    shortLabel = 'Mapped';
    reason = `Both entries refer to the same underlying IPv4 endpoint (${formatIPv4(valA)}).`;
  } else if (aContainsB || bContainsA) {
    level = 'contains';
    headline = aContainsB ? 'Entry A Contains Entry B' : 'Entry B Contains Entry A';
    shortLabel = 'Contains';
    reason = aContainsB
      ? `${a.canonicalCidr} fully encompasses ${b.normalizedIp}.`
      : `${b.canonicalCidr} fully encompasses ${a.normalizedIp}.`;
  } else if (sameTargetSubnet && effectiveTarget !== null) {
    level = 'same-target';
    headline = `Same /${effectiveTarget} Subnet`;
    shortLabel = `Same /${effectiveTarget}`;
    reason = `Both addresses share the first ${commonPrefix} bits and sit inside ${getRangeMetrics(version, effectiveTarget, valA).enclosingCidr}.`;
  } else if (sameBgpPrefix) {
    level = 'same-bgp';
    headline = `Same BGP Prefix (${eA?.bgpPrefix})`;
    shortLabel = 'Same BGP';
    reason = `Live routing tables show both IPs are announced together in ${eA?.bgpPrefix} by ${eA?.asn ?? 'the same AS'}.`;
  } else if (sameAsn) {
    level = 'same-asn';
    headline = `Same Organization (${eA?.asn})`;
    shortLabel = 'Same ASN';
    reason = `Separate /${effectiveTarget ?? commonPrefix} subnets, yet both belong to ${eA?.asn}${eA?.org ? ` (${eA.org})` : ''}.`;
  } else if (sameRdapBlock) {
    level = 'same-subnet';
    headline = `Same Registry Block (${eA?.rdapCidr})`;
    shortLabel = 'Same RIR';
    reason = `Authoritative RDAP records place both endpoints inside ${eA?.rdapCidr}.`;
  } else if (samePrivateScope) {
    level = 'same-private';
    headline = `Same Private Space (${a.scopeLabel})`;
    shortLabel = `Priv /${commonPrefix}`;
    reason = `Both are non-routable private addresses inside ${a.scopeLabel}, separated by ${distanceFormatted} addresses.`;
  } else if ((version === 4 && commonPrefix >= 24) || (version === 6 && commonPrefix >= 48)) {
    level = 'same-subnet';
    headline = `Close Proximity (/${commonPrefix} block)`;
    shortLabel = `Same /${commonPrefix}`;
    reason = `Shares ${commonPrefix} leading bits inside ${enclosingRange.enclosingCidr}.`;
  } else if ((version === 4 && commonPrefix >= 16) || (version === 6 && commonPrefix >= 32)) {
    level = 'same-subnet';
    headline = `Shared /${commonPrefix} Supernet`;
    shortLabel = `/${commonPrefix}`;
    reason = `No shared /${effectiveTarget ?? (version === 4 ? 24 : 64)} subnet, but they sit within the same /${commonPrefix} region (${enclosingRange.enclosingCidr}).`;
  }

  return {
    aId: a.id,
    bId: b.id,
    aIndex,
    bIndex,
    versionMatch: !v4MappedBridge,
    commonPrefix,
    maxBits,
    enclosingCidr: enclosingRange.enclosingCidr,
    sameTargetSubnet,
    targetMask: effectiveTarget,
    aContainsB,
    bContainsA,
    exactSameIp,
    v4MappedMatch: v4MappedBridge,
    sameBgpPrefix,
    sameAsn,
    sameRdapBlock,
    samePrivateScope,
    distance,
    distanceFormatted,
    level,
    headline,
    shortLabel,
    reason,
  };
}

export function buildGroupSummary(
  entries: ParsedEntry[],
  targetMask: number | null,
  enrichment: Record<string, EnrichmentData>
): GroupSummary {
  if (entries.length === 0) {
    return {
      version: 'empty',
      maxBits: 32,
      effectiveMask: targetMask,
      commonPrefix: null,
      enclosingCidr: null,
      networkIp: null,
      broadcastIp: null,
      firstUsable: null,
      lastUsable: null,
      subnetMask: null,
      wildcardMask: null,
      totalAddresses: null,
      totalAddressesFormatted: '—',
      usableAddressesFormatted: '—',
      allSameTargetSubnet: false,
      allExact: false,
      allSameAsn: false,
      sharedAsn: null,
      sharedOrg: null,
      distinctAsnCount: 0,
      allSameBgpPrefix: false,
      sharedBgpPrefix: null,
      allPrivate: false,
      hasV4MappedBridge: false,
      verdictTitle: 'Add two or more IP addresses',
      verdictDetail: 'Enter IPv4, IPv6, or CIDR blocks to analyze subnet overlap and registry ties.',
      plainEnglish:
        'Once you enter at least two IP addresses, ZetaCIDR explains whether they share the same network neighborhood, internet provider, or exact address — in plain language.',
      attributionCaveat:
        'IP address grouping reveals technical network infrastructure only and never identifies an individual without provider logs or lawful authority.',
      verdictTone: 'neutral',
    };
  }

  const versions = new Set(entries.map((e) => e.version));
  const v4Effective = entries.map(getEffectiveIp);
  const canBridgeAsV4 = versions.size === 2 && v4Effective.every((x) => x !== null);
  const hasV4MappedBridge = canBridgeAsV4;

  const asns = new Map<string, string | undefined>();
  const bgpPrefixes = new Set<string>();
  let enrichedCount = 0;

  for (const e of entries) {
    const data = enrichment[e.id];
    if (data?.status === 'ok' && data.asn) {
      enrichedCount++;
      asns.set(data.asn, data.org ?? data.isp ?? data.rdapName);
      if (data.bgpPrefix) bgpPrefixes.add(data.bgpPrefix);
    }
  }

  const allEnriched = enrichedCount === entries.length && entries.length >= 2;
  const allSameAsn = allEnriched && asns.size === 1;
  const sharedAsn = allSameAsn ? Array.from(asns.keys())[0] : null;
  const sharedOrg = sharedAsn ? (asns.get(sharedAsn) ?? null) : null;
  const allSameBgpPrefix = allEnriched && bgpPrefixes.size === 1;
  const sharedBgpPrefix = allSameBgpPrefix ? Array.from(bgpPrefixes)[0] : null;
  const allPrivate = entries.every((e) => !e.isPublicRoutable);

  if (versions.size > 1 && !canBridgeAsV4) {
    return {
      version: 'mixed',
      maxBits: 128,
      effectiveMask: targetMask,
      commonPrefix: null,
      enclosingCidr: null,
      networkIp: null,
      broadcastIp: null,
      firstUsable: null,
      lastUsable: null,
      subnetMask: null,
      wildcardMask: null,
      totalAddresses: null,
      totalAddressesFormatted: '—',
      usableAddressesFormatted: '—',
      allSameTargetSubnet: false,
      allExact: false,
      allSameAsn,
      sharedAsn,
      sharedOrg,
      distinctAsnCount: asns.size,
      allSameBgpPrefix,
      sharedBgpPrefix,
      allPrivate,
      hasV4MappedBridge: false,
      verdictTitle: allSameAsn
        ? `Mixed IPv4 & IPv6, Same Organization (${sharedAsn})`
        : 'Mixed IPv4 & IPv6 Address Families',
      verdictDetail: allSameAsn
        ? `These addresses use different IP versions, yet live BGP confirms they all originate from ${sharedAsn}${sharedOrg ? ` · ${sharedOrg}` : ''}.`
        : 'IPv4 and IPv6 addresses cannot share a native subnet. Compare same-family pairs or inspect live ASN ownership below.',
      plainEnglish: allSameAsn
        ? `Think of IPv4 and IPv6 like two different phone numbering formats. These addresses use different formats, but both are operated by the same company or provider (${sharedOrg ?? sharedAsn}).`
        : 'One address uses the older IPv4 format and another uses the newer IPv6 format. They cannot sit in the same subnet range directly, though live registry checks can still reveal whether the same provider owns both.',
      attributionCaveat:
        'Sharing an ASN or internet provider means the addresses sit on the same company’s network — it does not confirm they belong to the same subscriber or device.',
      verdictTone: allSameAsn ? 'moderate' : 'info',
    };
  }

  const version: IpVersion = canBridgeAsV4 ? 4 : entries[0].version;
  const maxBits = version === 4 ? 32 : 128;
  const values = canBridgeAsV4 ? v4Effective.map((x) => x!.value) : entries.map((e) => e.value);

  let commonPrefix = maxBits;
  for (let i = 1; i < values.length; i++) {
    const p = commonPrefixLength(version, values[0], values[i]);
    if (p < commonPrefix) commonPrefix = p;
  }

  const effectiveMask =
    targetMask !== null && targetMask >= 0 && targetMask <= maxBits
      ? targetMask
      : null;

  const enclosing = getRangeMetrics(version, commonPrefix, values[0]);
  const allExact = values.every((v) => v === values[0]);
  const allSameTargetSubnet = effectiveMask !== null && commonPrefix >= effectiveMask;

  let verdictTitle = 'Unrelated Public Networks';
  let verdictDetail = `Enclosing supernet spans ${enclosing.enclosingCidr} (${enclosing.totalAddressesFormatted} addresses) with ${commonPrefix} matching leading bits.`;
  let plainEnglish = `These addresses only overlap across a very broad slice of the internet (${enclosing.totalAddressesFormatted} addresses). In everyday terms, they are in different cities or managed by separate networks.`;
  let attributionCaveat =
    'Even when IP addresses appear numerically close, always verify ownership through provider records, timestamps, and session logs before drawing conclusions.';
  let verdictTone: GroupSummary['verdictTone'] = 'neutral';

  if (allExact) {
    verdictTitle = hasV4MappedBridge
      ? 'Identical Endpoints (via IPv4-Mapped IPv6)'
      : 'Identical IP Addresses';
    verdictDetail = hasV4MappedBridge
      ? `All entries resolve to the same IPv4 endpoint ${formatIPv4(values[0])}.`
      : `All compared entries represent the exact same address: ${formatIp(version, values[0])}.`;
    plainEnglish = hasV4MappedBridge
      ? `Although written differently, every entry points to the exact same internet address (${formatIPv4(values[0])}).`
      : 'Every entry you entered is the exact same numeric IP address.';
    attributionCaveat =
      'An identical IP proves the same public endpoint was recorded — however, NAT, shared Wi-Fi, VPNs, or dynamic ISP leases mean multiple people can share one IP over time.';
    verdictTone = 'strong';
  } else if (allSameTargetSubnet && effectiveMask !== null) {
    verdictTitle = `Same /${effectiveMask} Subnet`;
    verdictDetail = `Every address shares the first ${commonPrefix} bits and falls cleanly inside ${getRangeMetrics(version, effectiveMask, values[0]).enclosingCidr}.`;
    plainEnglish = `These addresses are immediate neighbors inside the same small network block (${enclosing.totalAddressesFormatted} possible addresses in the shared block). They are typically assigned by the same office, home router, ISP region, or server rack.`;
    attributionCaveat =
      'Being in the same subnet indicates close network proximity, NOT necessarily the same individual. Cloud hosts, mobile carriers, and apartments routinely place unrelated customers side by side.';
    verdictTone = 'strong';
  } else if (allSameBgpPrefix && sharedBgpPrefix) {
    verdictTitle = `Same Live BGP Prefix (${sharedBgpPrefix})`;
    verdictDetail = `Different /${effectiveMask ?? (version === 4 ? 24 : 64)} boundaries, yet live routing confirms all IPs sit inside the same announced prefix operated by ${sharedAsn}${sharedOrg ? ` · ${sharedOrg}` : ''}.`;
    plainEnglish = `Think of a BGP prefix like a large postal ZIP code owned by ${sharedOrg ?? sharedAsn}. These two addresses are NOT in the same small street block (subnet), yet they ARE both delivered inside the same routed network block (${sharedBgpPrefix}).`;
    attributionCaveat =
      'Important: Two IPs in the same BGP prefix share the same network operator — such as a cloud host or ISP — which often serves thousands of unrelated customers. Correlate with access logs, timestamps, or formal provider records before attributing both IPs to the same person or actor.';
    verdictTone = 'strong';
  } else if (allSameAsn && sharedAsn) {
    verdictTitle = `Related by Organization (${sharedAsn})`;
    verdictDetail = `Not inside the same /${effectiveMask ?? (version === 4 ? 24 : 64)} subnet, but live BGP links every IP to ${sharedAsn}${sharedOrg ? ` · ${sharedOrg}` : ''}.`;
    plainEnglish = `These addresses are managed by the same parent organization or internet provider (${sharedOrg ?? sharedAsn}), even though they sit in different address blocks.`;
    attributionCaveat =
      'Sharing an organization/ASN does NOT prove the same end user operates both endpoints. Large cloud providers and telecoms assign separate IPs to unrelated customers under one ASN.';
    verdictTone = 'moderate';
  } else if (allPrivate) {
    verdictTitle =
      (version === 4 && commonPrefix >= 16) || (version === 6 && commonPrefix >= 48)
        ? `Shared Private Space (${enclosing.enclosingCidr})`
        : 'Private Non-Routable Addresses';
    verdictDetail =
      effectiveMask !== null
        ? `These private addresses do not all share a /${effectiveMask} subnet. Smallest common CIDR is ${enclosing.enclosingCidr}.`
        : `Smallest common CIDR block encompassing these private addresses is ${enclosing.enclosingCidr}.`;
    plainEnglish =
      'These are internal, local-network addresses (like home Wi-Fi or corporate office LANs). They cannot be reached directly from the public internet, and millions of separate homes and offices reuse the exact same numbers.';
    attributionCaveat =
      'Private RFC 1918 addresses are reused globally and only identify a device inside a specific local network at a specific time.';
    verdictTone = 'info';
  } else if (asns.size > 1 && allEnriched) {
    verdictTitle = `Distinct Networks (${asns.size} ASNs)`;
    verdictDetail = `These addresses belong to ${asns.size} separate autonomous systems. Smallest enclosing CIDR is ${enclosing.enclosingCidr}.`;
    plainEnglish = `Live internet routing confirms these addresses are operated by ${asns.size} completely different companies or internet providers. They are technically separate networks.`;
    attributionCaveat =
      'A single person can still use separate networks via VPNs, mobile data, or multiple hosting providers — confirm with behavioral evidence or logs if investigating an incident.';
    verdictTone = 'neutral';
  } else if ((version === 4 && commonPrefix >= 20) || (version === 6 && commonPrefix >= 48)) {
    verdictTitle = `Same /${commonPrefix} Supernet Block`;
    verdictDetail = `All compared entries reside inside ${enclosing.enclosingCidr} (${enclosing.totalAddressesFormatted} addresses).`;
    plainEnglish = `These addresses fall inside the same broader address block (${enclosing.enclosingCidr}, covering ${enclosing.totalAddressesFormatted} addresses). That usually means they come from the same ISP or cloud provider region.`;
    attributionCaveat =
      'A shared supernet alone only suggests shared infrastructure — not identical ownership. Request subscriber records from the registered operator when formal attribution is required.';
    verdictTone = 'moderate';
  }

  return {
    version,
    maxBits,
    effectiveMask,
    commonPrefix,
    enclosingCidr: enclosing.enclosingCidr,
    networkIp: enclosing.networkIp,
    broadcastIp: enclosing.broadcastIp,
    firstUsable: enclosing.firstUsable,
    lastUsable: enclosing.lastUsable,
    subnetMask: enclosing.subnetMask,
    wildcardMask: enclosing.wildcardMask,
    totalAddresses: enclosing.totalAddresses,
    totalAddressesFormatted: enclosing.totalAddressesFormatted,
    usableAddressesFormatted: enclosing.usableAddressesFormatted,
    allSameTargetSubnet,
    allExact,
    allSameAsn,
    sharedAsn,
    sharedOrg,
    distinctAsnCount: asns.size,
    allSameBgpPrefix,
    sharedBgpPrefix,
    allPrivate,
    hasV4MappedBridge,
    verdictTitle,
    verdictDetail,
    plainEnglish,
    attributionCaveat,
    verdictTone,
  };
}
