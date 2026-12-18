# ZetaCIDR

**Compare two or more IPv4, IPv6, or CIDR addresses to reveal subnet overlap, enclosing supernets, bitwise prefix alignment, and live network ownership — with plain-English explanations and forensic-grade PDF exports.**

*Powered by Tekzilver*

---

## Key Features

- **Exact IPv4 & IPv6 CIDR Engine (100% Client-Side):** Native `BigInt` bitwise math calculates enclosing supernets, shared prefix lengths, subnet/wildcard masks, usable host ranges, RFC special-purpose classification, and IPv4-mapped IPv6 (`::ffff:a.b.c.d`) bridging.
- **Plain-English Verdict & Attribution Guidance:** Translates technical prefix and BGP findings into clear everyday language and explicitly notes when a shared prefix or ASN indicates a shared ISP/cloud host rather than proof of identical ownership.
- **Interactive Visualizers:**
  - **Bitwise Prefix Alignment:** Interactive binary ruler showing shared prefix bits, the exact diverging bit, and target mask boundaries.
  - **Pairwise Relationship Matrix:** Compare every pair of IPs side by side with numeric distance and shared registry ownership.
  - **Network Map:** Visual supernet axis with interactive `/N` prefix slicing and ASN cluster views.
- **Built-in User Guide & Glossary:** Searchable plain-English definitions covering CIDR, subnets, BGP prefixes, ASNs, RDAP, NAT/VPNs, and SHA-256 report hashes.
- **Zero-Key Live Registry Lookups:** Queries free, CORS-friendly public APIs — [RIPEstat](https://stat.ripe.net/), [RDAP](https://rdap.org/), and [ipwho.is](https://ipwho.is/) — directly from the browser. No API keys or backend servers required.
- **Branded Forensic Exports (Police & Cybersecurity Ready):** Export **PDF Forensic Reports**, **Markdown**, **JSON**, and **CSV** — every report includes:
  - **ZetaCIDR** & **Powered by Tekzilver** branding
  - Unique Report Reference ID (`ZETA-YYYYMMDD-HHMMSS-XXXX`)
  - UTC and local generation timestamps
  - Client-side **SHA-256 integrity digest**
  - Plain-English summary and evidentiary attribution caveat

---

## Important Note on IP Attribution

Sharing a CIDR prefix or Autonomous System Number (ASN) indicates **shared network infrastructure** (such as the same ISP, cloud hosting provider, or regional block) — it does **not** independently prove that two IP addresses belong to the same individual or organization. For cybersecurity investigations or law enforcement matters, always corroborate findings with logs, UTC timestamps, and formal provider records.

---

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

---

## Deploy to GitHub Pages

This repository includes `.github/workflows/deploy.yml` for automated deployment.

1. Push the project files to the **`main`** branch of your `ZetaCIDR` repository on GitHub.
2. Open **`vite.config.ts`** and add your repository name as `base` inside `defineConfig`:
   ```ts
   base: '/ZetaCIDR/',
   ```
   *(If you use a custom domain, you can leave `base` unset.)*
3. On GitHub, go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
4. Push a commit (or manually trigger the workflow under the **Actions** tab). Your site will publish at:
   `https://<your-username>.github.io/ZetaCIDR/`

---

## Privacy

All IP comparisons, report generation, and SHA-256 hashing happen **locally inside your browser**. No entered IP addresses are stored on a ZetaCIDR server. Optional recent snapshots are saved only in your browser's `localStorage`.

## License

Released under the [MIT License](LICENSE). Copyright (c) 2026 Tekzilver.

---

**ZetaCIDR** · *Powered by Tekzilver*
