import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';

interface GlossaryEntry {
  term: string;
  plainTitle: string;
  definition: string;
  example?: string;
}

const GLOSSARY: GlossaryEntry[] = [
  {
    term: 'IP Address (IPv4 & IPv6)',
    plainTitle: 'A device’s street address on the internet',
    definition:
      'Every internet-connected device or server uses a numerical address to send and receive data. IPv4 uses four numbers separated by dots (like 139.99.252.99), while the newer IPv6 uses longer hexadecimal groups separated by colons (like 2606:4700::1111).',
    example: '139.99.252.99 (IPv4) · 2606:4700::1111 (IPv6)',
  },
  {
    term: 'CIDR Notation (/24, /19, /16)',
    plainTitle: 'How big the network block is',
    definition:
      'CIDR (Classless Inter-Domain Routing) adds a slash and a number to describe a group of addresses. For IPv4, a larger number means a SMALLER block: /32 is 1 single IP, /24 is 256 IPs, /19 is 8,192 IPs, and /16 is 65,536 IPs.',
    example: '139.99.224.0/19 covers 139.99.224.0 through 139.99.255.255',
  },
  {
    term: 'Prefix / Shared Prefix',
    plainTitle: 'How many leading binary bits two IPs have in common',
    definition:
      'Computers read IP addresses in binary (1s and 0s). When ZetaCIDR says two IPs share a /19 prefix, the first 19 of their 32 binary digits match identically. That tells you they sit inside the same neighborhood block — not automatically that one person owns both.',
    example: '139.99.252.99 & 139.99.238.153 share 19/32 bits → 139.99.224.0/19',
  },
  {
    term: 'Subnet & Subnet Mask',
    plainTitle: 'A smaller street inside a larger network',
    definition:
      'Organizations divide large address blocks into smaller subnets (commonly /24 for offices, homes, or server racks). The Subnet Mask marks which part of the address identifies the network and which part identifies individual devices inside it.',
    example: '255.255.255.0 is the subnet mask for /24',
  },
  {
    term: 'Enclosing Supernet',
    plainTitle: 'The smallest box that fits all compared IPs',
    definition:
      'When you enter two or more IP addresses, the enclosing supernet is the tightest single CIDR range that contains every one of them. If it is small (like /24 or /30), the IPs are close neighbors; if it is huge (like /8 or /12), they are likely far apart.',
    example: '1.1.1.1 and 1.0.0.1 fit inside 1.0.0.0/15',
  },
  {
    term: 'BGP & Announced Prefix',
    plainTitle: 'How the global internet routes traffic to that block',
    definition:
      'Border Gateway Protocol (BGP) is the internet’s global postal directory. An announced BGP prefix is the actual live block of IP addresses an internet provider or cloud company advertises to the world as belonging to its network.',
    example: '139.99.0.0/16 announced by OVHcloud (AS16276)',
  },
  {
    term: 'ASN (Autonomous System Number)',
    plainTitle: 'The ID badge of an ISP, cloud host, or large company',
    definition:
      'Every major network operator — like Cloudflare, Google, AT&T, or OVHcloud — receives a unique Autonomous System Number (e.g., AS13335). If two IPs share an ASN, the same network operator manages both, even if they belong to completely unrelated customers.',
    example: 'AS13335 (Cloudflare) · AS15169 (Google)',
  },
  {
    term: 'RIR & RDAP',
    plainTitle: 'Official public phonebooks for IP ownership',
    definition:
      'Five Regional Internet Registries (ARIN, RIPE NCC, APNIC, LACNIC, AFRINIC) officially assign IP blocks worldwide. RDAP is the modern, structured lookup protocol (replacing older WHOIS) showing who registered a block and in which country.',
    example: 'rdap.org lookup returns registered holder & block size',
  },
  {
    term: 'Private vs Public IP (RFC 1918)',
    plainTitle: 'Internal home/office addresses vs global internet addresses',
    definition:
      'Ranges like 192.168.x.x, 10.x.x.x, and 172.16.x.x are reserved for private internal networks. Millions of homes and offices reuse these exact same numbers simultaneously, so they do not appear in public BGP or RDAP records.',
    example: '192.168.1.10 is a private local address',
  },
  {
    term: 'Shared Cloud Hosting / NAT / VPN',
    plainTitle: 'Why one block (or even one IP) can serve many strangers',
    definition:
      'Hosting companies, mobile carriers, cafes, and VPN services routinely place thousands of unrelated customers inside the same prefix — or share a single public IP address among many users. Always treat IP proximity as a clue, never standalone proof of identity.',
  },
  {
    term: 'IPv4-Mapped IPv6 (::ffff:a.b.c.d)',
    plainTitle: 'An IPv4 address wearing an IPv6 wrapper',
    definition:
      'Modern dual-stack servers sometimes log an IPv4 address using the ::ffff: prefix so IPv6 software can read it consistently. ZetaCIDR recognizes this automatically and compares the underlying IPv4 addresses accurately.',
    example: '::ffff:10.24.0.12 equals 10.24.0.12',
  },
  {
    term: 'SHA-256 Report Integrity Digest',
    plainTitle: 'A tamper-evident digital fingerprint on exported reports',
    definition:
      'When you export a PDF, JSON, CSV, or Markdown report from ZetaCIDR, the app calculates a unique SHA-256 hash inside your browser. Law enforcement and cybersecurity teams can retain that hash to prove the exported findings were not altered after generation.',
  },
];

const QUICK_STEPS = [
  {
    num: '01',
    title: 'Enter two or more IPs',
    text: 'Type IPv4, IPv6, or CIDR blocks (like 192.168.1.10/24) in the Compare tab, or switch to Bulk Paste to drop in messy log lines — ZetaCIDR automatically extracts valid addresses.',
  },
  {
    num: '02',
    title: 'Choose a subnet mask to test',
    text: 'Select /24 for typical home or office subnets, /16 for large provider blocks, or Auto to focus purely on exact shared leading bits and live registry ownership.',
  },
  {
    num: '03',
    title: 'Read the plain-English verdict',
    text: 'Check the Comparison Verdict box first. It translates technical CIDR math and BGP lookups into clear everyday language and flags whether shared ownership could simply mean a shared ISP or cloud host.',
  },
  {
    num: '04',
    title: 'Verify with visualizers',
    text: 'Use Bitwise Prefix Alignment to see the exact bit where addresses split, the Pairwise Matrix to inspect any two IPs side by side, and the Network Map to slice the enclosing supernet visually.',
  },
  {
    num: '05',
    title: 'Export a branded PDF report',
    text: 'Click Export Report → PDF Forensic Report for a clean, case-ready PDF stamped with ZetaCIDR · Powered by Tekzilver, UTC timestamp, data sources, attribution caveat, and a SHA-256 integrity hash.',
  },
];

export function UserGuideView() {
  const [search, setSearch] = useState('');

  const filteredGlossary = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return GLOSSARY;
    return GLOSSARY.filter(
      (g) =>
        g.term.toLowerCase().includes(q) ||
        g.plainTitle.toLowerCase().includes(q) ||
        g.definition.toLowerCase().includes(q)
    );
  }, [search]);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Intro Hero */}
      <section className="glass-panel specular-edge rounded-2xl p-6 sm:p-8">
        <h2 className="font-display text-[28px] sm:text-[32px] font-semibold tracking-tight text-[#f2f8f7]">
          User Guide &amp; Plain-English Glossary
        </h2>
        <p className="mt-2.5 text-[15px] leading-relaxed text-[#a8bdbb] max-w-3xl">
          Designed for everyone — from non-technical readers to cybersecurity analysts and law
          enforcement investigators. Learn how to read IP comparisons safely and avoid common
          misinterpretations.
        </p>

        {/* Crucial Plain-English FAQ Callout */}
        <div
          className="mt-6 rounded-xl border border-[#e4c177]/35 bg-[#e4c177]/[0.06] p-5"
        >
          <h3 className="font-display text-[17px] font-semibold text-[#f7e3b3]">
            Key Question: If two IPs share the same prefix, does that mean they belong to the same person?
          </h3>
          <p className="mt-2 text-[14px] leading-relaxed text-[#e6e0cc] max-w-3xl">
            <strong className="text-white">No — not by itself.</strong> Think of an IP prefix like a
            neighborhood ZIP code or a large apartment building. Two addresses sharing a prefix
            (such as a <span className="font-mono text-[#fff3d2]">/19</span> covering 8,192
            addresses, or a live BGP prefix operated by one cloud host) tell you they live inside
            the <span className="underline underline-offset-4 decoration-[#e4c177]/60">same provider or network block</span>.
            They <em>could</em> belong to the same operator — or they could belong to two totally
            unrelated customers renting servers or internet service from that same company.
          </p>
          <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#c9c3af] max-w-3xl">
            For cybersecurity triage or police investigations, treat shared prefixes and ASNs as{' '}
            <strong className="text-[#f7e3b3]">infrastructure context</strong>. Always corroborate
            with access logs, precise UTC timestamps, user-agent/session details, or formal
            subscriber records requested from the registered provider.
          </p>
        </div>
      </section>

      {/* How to use ZetaCIDR */}
      <section className="glass-panel specular-edge rounded-2xl p-6 sm:p-8">
        <h3 className="font-display text-[20px] font-semibold tracking-tight text-[#f1f8f7] mb-5">
          How to Use ZetaCIDR
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {QUICK_STEPS.map((step) => (
            <div
              key={step.num}
              className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-5"
            >
              <div className="font-mono text-[12px] font-semibold text-teal-300 tabular-nums">
                Step {step.num}
              </div>
              <h4 className="mt-1.5 font-display text-[16.5px] font-semibold text-[#eef6f5]">
                {step.title}
              </h4>
              <p className="mt-2 text-[13.5px] leading-relaxed text-[#9bb1ae]">{step.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Common Prefix Size Reference */}
      <section className="glass-panel specular-edge rounded-2xl p-6 sm:p-8">
        <h3 className="font-display text-[20px] font-semibold tracking-tight text-[#f1f8f7]">
          Quick Reference: How Large Is a Prefix?
        </h3>
        <p className="mt-1 text-[13.5px] text-[#8fa4a2] mb-4">
          Smaller slash numbers represent much larger internet blocks (more unrelated people may
          share them).
        </p>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-[11.5px] font-medium text-[#829896]">
                <th className="py-2.5 pr-4">CIDR Prefix</th>
                <th className="py-2.5 pr-4">IPv4 Address Count</th>
                <th className="py-2.5 pr-4">Everyday Analogy</th>
                <th className="py-2.5">What It Usually Suggests</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.055] text-[13px]">
              <tr>
                <td className="py-3 pr-4 font-mono text-teal-300 font-semibold">/32</td>
                <td className="py-3 pr-4 font-mono tabular-nums text-[#eaf4f2]">1</td>
                <td className="py-3 pr-4 text-[#b4c8c6]">Exact single mailbox</td>
                <td className="py-3 text-[#9eb2b0]">Same endpoint (check for NAT, VPN, or dynamic IP reuse)</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-mono text-teal-300 font-semibold">/24</td>
                <td className="py-3 pr-4 font-mono tabular-nums text-[#eaf4f2]">256</td>
                <td className="py-3 pr-4 text-[#b4c8c6]">One office floor or small street</td>
                <td className="py-3 text-[#9eb2b0]">Often the same company, server rack, or local ISP pool</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-mono text-[#e4c177] font-semibold">/19</td>
                <td className="py-3 pr-4 font-mono tabular-nums text-[#eaf4f2]">8,192</td>
                <td className="py-3 pr-4 text-[#b4c8c6]">Large district or campus</td>
                <td className="py-3 text-[#9eb2b0]">Same hosting provider or ISP region; many separate customers</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-mono text-[#e4c177] font-semibold">/16</td>
                <td className="py-3 pr-4 font-mono tabular-nums text-[#eaf4f2]">65,536</td>
                <td className="py-3 pr-4 text-[#b4c8c6]">Entire mid-sized city</td>
                <td className="py-3 text-[#9eb2b0]">Major ISP or cloud allocation; weak link without logs</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-mono text-[#9eb2b0] font-semibold">/8 or less</td>
                <td className="py-3 pr-4 font-mono tabular-nums text-[#eaf4f2]">16,777,216+</td>
                <td className="py-3 pr-4 text-[#b4c8c6]">Entire country or region</td>
                <td className="py-3 text-[#9eb2b0]">No meaningful proximity relationship by itself</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Searchable Glossary */}
      <section className="glass-panel specular-edge rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h3 className="font-display text-[20px] font-semibold tracking-tight text-[#f1f8f7]">
              Key Terms Glossary
            </h3>
            <p className="mt-1 text-[13.5px] text-[#8fa4a2]">
              Plain-English definitions for every networking term used inside ZetaCIDR.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#738a88]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search terms (e.g. ASN, CIDR)…"
              className="obsidian-input w-full rounded-lg pl-9 pr-3.5 py-2 text-[13px] text-[#eef6f5] placeholder:text-[#637a78]"
            />
          </div>
        </div>

        {filteredGlossary.length === 0 ? (
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 text-[13.5px] text-[#90a5a2]">
            No glossary terms match “{search}”. Try searching for CIDR, prefix, ASN, or RDAP.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredGlossary.map((item) => (
              <article
                key={item.term}
                className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 flex flex-col"
              >
                <h4 className="font-display text-[16px] font-semibold text-teal-200">
                  {item.term}
                </h4>
                <div className="mt-0.5 text-[12.5px] font-medium text-[#e4c177]">
                  {item.plainTitle}
                </div>
                <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#a8bdbb] flex-1">
                  {item.definition}
                </p>
                {item.example && (
                  <div className="mt-3 pt-2.5 border-t border-white/[0.06] font-mono text-[11.5px] text-[#839c99]">
                    Example: <span className="text-[#d6e8e5]">{item.example}</span>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
