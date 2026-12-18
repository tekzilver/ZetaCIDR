import { useState } from 'react';
import obsidianBackdrop from '../assets/images/zetacidr_obsidian_glass_1797627125630.jpg';

export function GlossBackdrop() {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {/* Base obsidian canvas */}
      <div className="absolute inset-0 bg-[#05090d]" />

      {/* Generated exotic smoked-glass optical backdrop bundled cleanly for subpath hosting */}
      {!imgFailed && (
        <img
          src={obsidianBackdrop}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-[0.44] scale-[1.03]"
        />
      )}

      {/* Subtle caustic atmospheric orbs */}
      <div
        className="animate-drift-a absolute -top-40 -left-32 h-[540px] w-[540px] rounded-full blur-[120px]"
        style={{
          background:
            'radial-gradient(circle, rgba(20, 184, 166, 0.24) 0%, rgba(16, 185, 129, 0.08) 48%, transparent 74%)',
        }}
      />
      <div
        className="animate-drift-b absolute top-1/4 -right-40 h-[560px] w-[560px] rounded-full blur-[130px]"
        style={{
          background:
            'radial-gradient(circle, rgba(228, 193, 119, 0.16) 0%, rgba(13, 148, 136, 0.09) 46%, transparent 74%)',
        }}
      />

      {/* Measured contrast scrim so text stays crystal clear */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 65% at 50% 18%, rgba(5, 9, 13, 0.34) 0%, rgba(5, 9, 13, 0.82) 72%, rgba(5, 9, 13, 0.94) 100%)',
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.035]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(226, 246, 242, 0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(226, 246, 242, 0.5) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />
    </div>
  );
}
