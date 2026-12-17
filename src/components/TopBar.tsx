import React from 'react';

interface TopBarProps {
  mode: 'organizer' | 'participant';
  hasSavedDraws?: boolean;
  onNavigateHome: () => void;
  onScrollToForm?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  mode,
  hasSavedDraws = false,
  onNavigateHome,
  onScrollToForm,
}) => {
  if (mode === 'participant') {
    return (
      <header className="w-full border-b border-[#DDD5C7] bg-[#F7F4EE]/95 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 h-14 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={onNavigateHome}
            className="font-display text-lg font-semibold tracking-tight text-[#1B3B2B] whitespace-nowrap shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
          >
            Papelzinho de Natal
          </button>
          <span className="text-xs text-[#57605A] whitespace-nowrap shrink-0">
            Bilhete secreto
          </span>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 w-full border-b border-[#DDD5C7] bg-[#F7F4EE]/95 backdrop-blur-sm">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={onNavigateHome}
          className="font-display text-xl font-semibold tracking-tight text-[#1B3B2B] whitespace-nowrap shrink-0 cursor-pointer hover:opacity-85 transition-opacity"
        >
          Papelzinho de Natal
        </button>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57605A]">
          <a
            href="#criar-sorteio"
            onClick={(e) => {
              if (onScrollToForm) {
                e.preventDefault();
                onScrollToForm();
              }
            }}
            className="hover:text-[#1A211D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Novo sorteio
          </a>
          <a
            href="#como-funciona"
            className="hover:text-[#1A211D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Como funciona
          </a>
          {hasSavedDraws && (
            <a
              href="#meus-sorteios"
              className="hover:text-[#1A211D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Meus sorteios
            </a>
          )}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onScrollToForm ?? onNavigateHome}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1B3B2B] text-[#FBF9F5] text-sm font-medium hover:bg-[#132B1F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Criar sorteio
          </button>
        </div>
      </div>
    </header>
  );
};
