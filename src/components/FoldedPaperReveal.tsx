import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { RevealRecord } from '../lib/drawService';

const WAX_SEAL_IMAGE = '/src/assets/images/wax_seal_pine_1797549102156.jpg';

type AnimationStage = 'sealed' | 'cracking' | 'unfolding-h' | 'unfolding-v' | 'revealed';

interface FoldedPaperRevealProps {
  reveal: RevealRecord;
  initiallyOpened: boolean;
  onFirstReveal: () => void;
}

export const FoldedPaperReveal: React.FC<FoldedPaperRevealProps> = ({
  reveal,
  initiallyOpened,
  onFirstReveal,
}) => {
  const [stage, setStage] = useState<AnimationStage>(
    initiallyOpened ? 'revealed' : 'sealed',
  );
  const [sealImgFailed, setSealImgFailed] = useState(false);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const handleOpenPaper = () => {
    if (stage !== 'sealed') return;
    clearTimers();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setStage('revealed');
      onFirstReveal();
      return;
    }

    setStage('cracking');

    const t1 = window.setTimeout(() => {
      setStage('unfolding-h');
    }, 340);

    const t2 = window.setTimeout(() => {
      setStage('unfolding-v');
    }, 880);

    const t3 = window.setTimeout(() => {
      setStage('revealed');
      onFirstReveal();
    }, 1480);

    timersRef.current = [t1, t2, t3];
  };

  const handleReplay = () => {
    clearTimers();
    setStage('sealed');
  };

  const isUnfolding =
    stage === 'cracking' || stage === 'unfolding-h' || stage === 'unfolding-v';

  if (stage === 'revealed') {
    return (
      <section
        aria-live="polite"
        className="w-full max-w-2xl mx-auto animate-letter-reveal"
      >
        <div className="relative paper-sheet paper-creases border border-[#D8CEBE] rounded-2xl shadow-sm p-7 sm:p-11 text-center overflow-hidden">
          {/* Delicate brass stationery frame */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-3 sm:inset-4 rounded-xl border border-[#B58938]/30"
          />

          <div className="relative z-10">
            <p className="text-xs tracking-widest uppercase text-[#57605A] mb-3">
              {reveal.groupTitle} · Para {reveal.giverName}
            </p>

            <p className="text-sm font-medium text-[#8B2635] mb-2">
              Você tirou
            </p>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-semibold text-[#1B3B2B] leading-[1.08] tracking-tight mb-6">
              {reveal.receiverName}
            </h1>

            <div
              aria-hidden="true"
              className="w-16 h-px bg-[#B58938]/55 mx-auto mb-6"
            />

            <blockquote className="font-display italic text-lg sm:text-xl text-[#1A211D] leading-relaxed max-w-lg mx-auto mb-7">
              “{reveal.aiMessage}”
            </blockquote>

            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-medium text-[#57605A] hover:text-[#1B3B2B] hover:bg-[#EFEAE0]/80 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Dobrar e rever abertura</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Folded / Unfolding Interactive Paper Parcel
  const wingsOpen = stage === 'unfolding-h' || stage === 'unfolding-v';
  const flapsOpen = stage === 'unfolding-v';
  const sealBroken = stage !== 'sealed';

  return (
    <section className="w-full max-w-xl mx-auto text-center py-4 sm:py-6">
      <p className="text-xs tracking-widest uppercase text-[#57605A] mb-2">
        {reveal.groupTitle}
      </p>
      <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1A211D] mb-2">
        Olá, {reveal.giverName}
      </h1>
      <p className="text-sm sm:text-base text-[#57605A] mb-8 max-w-md mx-auto">
        Seu papelzinho de Amigo Secreto chegou dobrado e lacrado. Toque no selo de cera
        para abrir e descobrir quem você tirou.
      </p>

      {/* Interactive 3D Folded Paper Stage */}
      <div className="paper-stage relative mx-auto w-full max-w-[360px] sm:max-w-[410px] aspect-[4/3]">
        {/* Subtle Desk Shadow beneath folded parcel */}
        <div
          aria-hidden="true"
          className={`absolute inset-4 rounded-2xl bg-[#1B3B2B]/14 blur-xl transition-transform duration-700 ${
            flapsOpen ? 'scale-110 opacity-45' : 'scale-95 opacity-70'
          }`}
        />

        {/* Inner Paper Base (partially revealed as flaps unfold) */}
        <div
          className={`absolute inset-0 paper-sheet paper-creases rounded-2xl border border-[#D8CEBE] flex flex-col items-center justify-center px-6 transition-transform duration-700 ${
            flapsOpen ? 'scale-105' : 'scale-100'
          }`}
        >
          <p className="text-xs tracking-widest uppercase text-[#8B2635] mb-1">
            Você tirou
          </p>
          <p
            className={`font-display text-3xl sm:text-4xl font-semibold text-[#1B3B2B] transition-opacity duration-500 ${
              flapsOpen ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {reveal.receiverName}
          </p>
        </div>

        {/* Top Folded Flap */}
        <div
          aria-hidden="true"
          className="paper-flap paper-flap-top absolute inset-x-0 top-0 h-1/2 rounded-t-2xl border border-[#D4C8B4] bg-gradient-to-b from-[#F4EFE4] to-[#EAE2D2] shadow-inner"
          style={{
            transform: flapsOpen ? 'rotateX(165deg)' : 'rotateX(0deg)',
            opacity: flapsOpen ? 0.15 : 1,
          }}
        >
          {/* Subtle crumpled paper crease diagonal */}
          <div className="absolute inset-0 bg-gradient-to-br from-white/35 via-transparent to-[#8B7659]/12 rounded-t-2xl" />
        </div>

        {/* Bottom Folded Flap */}
        <div
          aria-hidden="true"
          className="paper-flap paper-flap-bottom absolute inset-x-0 bottom-0 h-1/2 rounded-b-2xl border border-[#D4C8B4] bg-gradient-to-t from-[#F2ECE0] to-[#E6DEC9] shadow-inner"
          style={{
            transform: flapsOpen ? 'rotateX(-165deg)' : 'rotateX(0deg)',
            opacity: flapsOpen ? 0.15 : 1,
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-tl from-white/30 via-transparent to-[#8B7659]/12 rounded-b-2xl" />
        </div>

        {/* Left Outer Folded Wing */}
        <div
          aria-hidden="true"
          className="paper-flap paper-flap-left absolute inset-y-0 left-0 w-1/2 rounded-l-2xl border border-[#D0C4AE] bg-gradient-to-r from-[#EFE9DB] to-[#E5DBC8]"
          style={{
            transform: wingsOpen ? 'rotateY(-160deg)' : 'rotateY(0deg)',
            opacity: wingsOpen ? 0.1 : 1,
          }}
        >
          {/* Natural crease fold line */}
          <div className="absolute inset-y-0 right-0 w-px bg-[#8B7659]/25" />
          <div className="absolute inset-0 bg-gradient-to-tr from-[#8B7659]/10 via-transparent to-white/40 rounded-l-2xl" />
        </div>

        {/* Right Outer Folded Wing */}
        <div
          aria-hidden="true"
          className="paper-flap paper-flap-right absolute inset-y-0 right-0 w-1/2 rounded-r-2xl border border-[#D0C4AE] bg-gradient-to-l from-[#EFE9DB] to-[#E3D8C3]"
          style={{
            transform: wingsOpen ? 'rotateY(160deg)' : 'rotateY(0deg)',
            opacity: wingsOpen ? 0.1 : 1,
          }}
        >
          <div className="absolute inset-y-0 left-0 w-px bg-[#8B7659]/25" />
          <div className="absolute inset-0 bg-gradient-to-bl from-[#8B7659]/10 via-transparent to-white/35 rounded-r-2xl" />
        </div>

        {/* Jute Twine Cross Ribbon (loosens & fades on crack) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 transition-all duration-300 ${
            sealBroken ? 'opacity-0 scale-105' : 'opacity-100 scale-100'
          }`}
        >
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[3px] bg-gradient-to-r from-[#B79D78]/70 via-[#A3875F] to-[#B79D78]/70 shadow-xs" />
          <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[3px] bg-gradient-to-b from-[#B79D78]/70 via-[#A3875F] to-[#B79D78]/70 shadow-xs" />
        </div>

        {/* Embossed Crimson Wax Seal Interactive Trigger */}
        <button
          type="button"
          onClick={handleOpenPaper}
          disabled={isUnfolding}
          aria-label="Romper selo de cera e abrir papelzinho"
          className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-24 h-24 sm:w-28 sm:h-28 rounded-full shadow-lg border-2 border-[#6B1A26]/60 overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#8B2635]/40 transition-all duration-300 ${
            sealBroken
              ? 'opacity-0 scale-125 -rotate-12 pointer-events-none'
              : 'opacity-100 hover:scale-105 active:scale-95'
          }`}
        >
          {!sealImgFailed ? (
            <img
              src={WAX_SEAL_IMAGE}
              alt="Selo de cera bordô com ramo de pinheiro"
              referrerPolicy="no-referrer"
              onError={() => setSealImgFailed(true)}
              className="w-full h-full object-cover scale-125"
            />
          ) : (
            <div className="w-full h-full bg-[#8B2635] flex items-center justify-center text-[#FBF9F5]">
              <svg
                viewBox="0 0 48 48"
                className="w-10 h-10"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M24 8v32M24 14l-7 7M24 14l7 7M24 22l-9 9M24 22l9 9M24 30l-6 6M24 30l6 6" />
              </svg>
            </div>
          )}
        </button>
      </div>

      {/* Explicit Accessible CTA below the folded parcel */}
      <div className="mt-8">
        <button
          type="button"
          onClick={handleOpenPaper}
          disabled={isUnfolding}
          className="inline-flex items-center justify-center min-h-[48px] px-7 py-3 rounded-xl bg-[#8B2635] text-[#FBF9F5] text-sm sm:text-base font-medium hover:bg-[#701D2A] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {isUnfolding ? 'Desdobrando papelzinho...' : 'Romper selo e abrir bilhete'}
        </button>
      </div>
    </section>
  );
};
