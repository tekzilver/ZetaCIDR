import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import type { ExportFormat } from '../lib/exports';
import type { AppView } from '../lib/types';
import { ZetaLogo } from './ZetaLogo';

interface HeaderProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onExport: (format: ExportFormat) => void;
  canExport: boolean;
  isExporting: boolean;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'compare', label: 'Compare' },
  { id: 'map', label: 'Network Map' },
  { id: 'guide', label: 'User Guide' },
];

export function Header({
  activeView,
  onSelectView,
  onExport,
  canExport,
  isExporting,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#05090d]/75 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1220px] items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8 h-16">
        {/* Zone 1: Brand mark & single-line wordmark */}
        <button
          type="button"
          onClick={() => onSelectView('compare')}
          className="inline-flex items-center gap-3 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/60 rounded-lg cursor-pointer"
        >
          <ZetaLogo size={32} />
          <span className="font-display text-[19px] font-semibold tracking-tight text-[#f1f7f6]">
            Zeta<span className="text-teal-300">CIDR</span>
          </span>
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-8">
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative py-1 text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/60 rounded-sm ${
                  active ? 'text-[#f2f8f7]' : 'text-[#90a5a2] hover:text-[#e3efed]'
                }`}
              >
                {item.label}
                <span
                  className={`absolute left-0 right-0 -bottom-[2px] h-[1.5px] rounded-full transition-all duration-200 ${
                    active
                      ? 'opacity-100 bg-gradient-to-r from-teal-300 via-emerald-400 to-[#e4c177]'
                      : 'opacity-0 bg-white/30'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            disabled={!canExport || isExporting}
            onClick={() => setMenuOpen((prev) => !prev)}
            className={`gloss-btn inline-flex items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-semibold text-[#f3fffd] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300/70 ${
              !canExport || isExporting ? 'opacity-45 pointer-events-none' : ''
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isExporting ? 'Preparing…' : 'Export Report'}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${menuOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {menuOpen && (
            <div
              className="glass-panel absolute right-0 mt-2 w-60 rounded-xl p-1.5 z-50 animate-fade-up"
              role="menu"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onExport('pdf');
                  setMenuOpen(false);
                }}
                className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left hover:bg-teal-400/12 transition-colors cursor-pointer border border-transparent hover:border-teal-300/25"
              >
                <ShieldCheck className="h-4 w-4 text-teal-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#f1faf8] whitespace-nowrap">
                    PDF Forensic Report
                  </div>
                  <div className="text-[11px] text-[#8da3a0]">
                    Branded · SHA-256 hash · Case ready
                  </div>
                </div>
              </button>

              <div className="my-1 border-t border-white/[0.07]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onExport('markdown');
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] text-[#dbe8e6] hover:bg-white/[0.07] transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5 text-teal-300" />
                Markdown Summary
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onExport('json');
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] text-[#dbe8e6] hover:bg-white/[0.07] transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileJson className="h-3.5 w-3.5 text-emerald-300" />
                JSON Dataset
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onExport('csv');
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] text-[#dbe8e6] hover:bg-white/[0.07] transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#e4c177]" />
                CSV Table
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Compact mobile view switcher */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center gap-1 overflow-x-auto px-4 pb-2.5 border-t border-white/[0.05] pt-2"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`px-3 py-1.5 rounded-md text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-teal-400/15 text-teal-200 border border-teal-300/30'
                  : 'text-[#8ea3a0] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
