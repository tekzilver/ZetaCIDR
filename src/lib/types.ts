export type IpVersion = 4 | 6;

export type ScopeKind =
  | 'public'
  | 'private'
  | 'loopback'
  | 'link-local'
  | 'cgnat'
  | 'multicast'
  | 'documentation'
  | 'unspecified'
  | 'broadcast'
  | 'reserved'
  | 'ula'
  | 'v4-mapped';

export interface ParsedEntry {
  id: string;
  raw: string;
  label: string;
  normalizedIp: string;
  canonicalCidr: string;
  version: IpVersion;
  prefix: number;
  hasExplicitPrefix: boolean;
  value: bigint;
  networkValue: bigint;
  broadcastValue: bigint;
  networkIp: string;
  broadcastIp: string;
  scope: ScopeKind;
  scopeLabel: string;
  isPublicRoutable: boolean;
  isV4Mapped: boolean;
  mappedV4Ip?: string;
  mappedV4Value?: bigint;
  binary: string;
}

export interface EnrichmentData {
  ip: string;
  status: 'idle' | 'loading' | 'ok' | 'private' | 'error';
  errorMessage?: string;
  asn?: string;
  asnNumber?: number;
  org?: string;
  isp?: string;
  bgpPrefix?: string;
  rdapName?: string;
  rdapCidr?: string;
  rdapHandle?: string;
  rdapCountry?: string;
  rir?: string;
  country?: string;
  countryCode?: string;
  city?: string;
  region?: string;
  isAnycast?: boolean;
  sourceTrail: string[];
  fetchedAt?: number;
}

export type RelationLevel =
  | 'exact'
  | 'contains'
  | 'same-target'
  | 'same-bgp'
  | 'same-asn'
  | 'same-subnet'
  | 'same-private'
  | 'mapped'
  | 'mixed-family'
  | 'unrelated';

export interface PairAnalysis {
  aId: string;
  bId: string;
  aIndex: number;
  bIndex: number;
  versionMatch: boolean;
  commonPrefix: number;
  maxBits: number;
  enclosingCidr: string;
  sameTargetSubnet: boolean;
  targetMask: number | null;
  aContainsB: boolean;
  bContainsA: boolean;
  exactSameIp: boolean;
  v4MappedMatch: boolean;
  sameBgpPrefix: boolean;
  sameAsn: boolean;
  sameRdapBlock: boolean;
  samePrivateScope: boolean;
  distance: bigint | null;
  distanceFormatted: string;
  level: RelationLevel;
  headline: string;
  shortLabel: string;
  reason: string;
}

export interface GroupSummary {
  version: IpVersion | 'mixed' | 'empty';
  maxBits: number;
  effectiveMask: number | null;
  commonPrefix: number | null;
  enclosingCidr: string | null;
  networkIp: string | null;
  broadcastIp: string | null;
  firstUsable: string | null;
  lastUsable: string | null;
  subnetMask: string | null;
  wildcardMask: string | null;
  totalAddresses: bigint | null;
  totalAddressesFormatted: string;
  usableAddressesFormatted: string;
  allSameTargetSubnet: boolean;
  allExact: boolean;
  allSameAsn: boolean;
  sharedAsn: string | null;
  sharedOrg: string | null;
  distinctAsnCount: number;
  allSameBgpPrefix: boolean;
  sharedBgpPrefix: string | null;
  allPrivate: boolean;
  hasV4MappedBridge: boolean;
  verdictTitle: string;
  verdictDetail: string;
  plainEnglish: string;
  attributionCaveat: string;
  verdictTone: 'strong' | 'moderate' | 'info' | 'neutral';
}

export interface ComparisonPreset {
  id: string;
  name: string;
  summary: string;
  targetMask: string;
  entries: Array<{ value: string; label?: string }>;
}

export interface SavedComparison {
  id: string;
  timestamp: number;
  title: string;
  entries: Array<{ value: string; label: string }>;
  targetMask: string;
  verdict: string;
}

export type AppView = 'compare' | 'map' | 'guide';

export interface IpInputRow {
  id: string;
  value: string;
  label: string;
}
