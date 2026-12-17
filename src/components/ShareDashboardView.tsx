import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  Lock,
  MessageCircle,
  Plus,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  buildInviteUrl,
  buildWhatsAppShareUrl,
  getSentTokensForDraw,
  setSentTokensForDraw,
  type DrawRecord,
  type ShareLinkEntry,
} from '../lib/drawService';

interface ShareDashboardViewProps {
  draw: DrawRecord;
  onCreateNew: () => void;
  onOpenOwnInvite: (token: string) => void;
}

export const ShareDashboardView: React.FC<ShareDashboardViewProps> = ({
  draw,
  onCreateNew,
  onOpenOwnInvite,
}) => {
  const [sentTokens, setSentTokens] = useState<Set<string>>(() =>
    getSentTokensForDraw(draw.drawId),
  );
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [copiedDashboard, setCopiedDashboard] = useState(false);
  const [confirmOpenParticipant, setConfirmOpenParticipant] =
    useState<ShareLinkEntry | null>(null);

  useEffect(() => {
    setSentTokens(getSentTokensForDraw(draw.drawId));
  }, [draw.drawId]);

  const markAsSent = (token: string) => {
    setSentTokens((prev) => {
      const next = new Set(prev);
      next.add(token);
      setSentTokensForDraw(draw.drawId, next);
      return next;
    });
  };

  const toggleSent = (token: string) => {
    setSentTokens((prev) => {
      const next = new Set(prev);
      if (next.has(token)) {
        next.delete(token);
      } else {
        next.add(token);
      }
      setSentTokensForDraw(draw.drawId, next);
      return next;
    });
  };

  const handleCopyInvite = async (entry: ShareLinkEntry) => {
    const url = buildInviteUrl(entry.token);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedToken(entry.token);
      setTimeout(() => {
        setCopiedToken((curr) => (curr === entry.token ? null : curr));
      }, 2200);
    } catch {
      // Fallback selection copy not required in modern browsers, show link cleanly if blocked
    }
  };

  const handleCopyDashboardLink = async () => {
    const dashboardUrl = `${window.location.origin}/sorteio/${encodeURIComponent(draw.drawId)}`;
    try {
      await navigator.clipboard.writeText(dashboardUrl);
      setCopiedDashboard(true);
      setTimeout(() => setCopiedDashboard(false), 2200);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const sentCount = sentTokens.size;

  return (
    <main className="max-w-5xl mx-auto px-5 sm:px-8 py-10 lg:py-14 space-y-8">
      {/* Header Banner */}
      <section className="paper-sheet border border-[#DDD5C7] rounded-2xl p-6 sm:p-9">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs tracking-widest uppercase text-[#1B3B2B] mb-2">
              Sorteio selado · Ninguém tirou a si mesmo
            </p>
            <h1 className="text-3xl sm:text-4xl font-semibold text-[#1A211D] leading-tight mb-3">
              {draw.groupTitle}
            </h1>
            <p className="text-sm sm:text-base text-[#57605A] leading-relaxed">
              Os pares estão protegidos e ocultos nesta tela. Envie abaixo o link secreto de
              cada participante pelo WhatsApp — e quando chegar no seu próprio nome, abra seu
              bilhete para descobrir quem você tirou.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleCopyDashboardLink}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-[#DDD5C7] bg-white text-sm font-medium text-[#1A211D] hover:border-[#1B3B2B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedDashboard ? (
                <>
                  <Check className="w-4 h-4 text-[#1B3B2B]" />
                  <span>Painel copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#57605A]" />
                  <span>Salvar link do painel</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-[#1B3B2B] text-[#FBF9F5] text-sm font-medium hover:bg-[#132B1F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Novo sorteio</span>
            </button>
          </div>
        </div>

        {/* Clean Unboxed Metadata Strip */}
        <div className="mt-7 pt-5 border-t border-[#E7E0D4] flex flex-wrap items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-2.5 text-[#57605A]">
            <Lock className="w-4 h-4 text-[#8B2635] shrink-0" />
            <span>
              Modo organizador cego ativo · pares ocultos neste painel
            </span>
          </div>
          <div className="text-[#1A211D] font-medium tabular-nums">
            {sentCount} de {draw.participantCount} enviados
          </div>
        </div>
      </section>

      {/* Participant Links Table / Rows */}
      <section className="paper-sheet border border-[#DDD5C7] rounded-2xl overflow-hidden">
        <div className="px-6 sm:px-8 py-4 border-b border-[#E7E0D4] flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#1A211D]">
            Convites individuais
          </h2>
          <span className="text-xs text-[#57605A] tabular-nums">
            {draw.participantCount} bilhetes lacrados
          </span>
        </div>

        <ul className="divide-y divide-[#E7E0D4]">
          {draw.participants.map((entry, idx) => {
            const isSent = sentTokens.has(entry.token);
            const isCopied = copiedToken === entry.token;
            const inviteUrl = buildInviteUrl(entry.token);
            const whatsappUrl = buildWhatsAppShareUrl(
              entry.name,
              draw.groupTitle,
              inviteUrl,
            );

            return (
              <li
                key={entry.token}
                className="px-5 sm:px-8 py-4 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F7F4EE]/60 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => toggleSent(entry.token)}
                    title={isSent ? 'Marcar como pendente' : 'Marcar como enviado'}
                    aria-label={
                      isSent
                        ? `Marcar convite de ${entry.name} como pendente`
                        : `Marcar convite de ${entry.name} como enviado`
                    }
                    className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                      isSent
                        ? 'bg-[#1B3B2B] border-[#1B3B2B] text-[#FBF9F5]'
                        : 'bg-white border-[#D6CEBE] text-transparent hover:border-[#1B3B2B]'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                  </button>

                  <div className="min-w-0">
                    <p className="font-display text-lg font-medium text-[#1A211D] truncate">
                      {entry.name}
                    </p>
                    <p className="text-xs text-[#57605A] tabular-nums">
                      Bilhete {String(idx + 1).padStart(2, '0')} ·{' '}
                      <span className={isSent ? 'text-[#1B3B2B] font-medium' : ''}>
                        {isSent ? 'Enviado' : 'Aguardando envio'}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:justify-end shrink-0">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => markAsSent(entry.token)}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#1B3B2B] text-[#FBF9F5] text-sm font-medium hover:bg-[#132B1F] transition-colors whitespace-nowrap shrink-0"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => handleCopyInvite(entry)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-[#DDD5C7] bg-white text-sm font-medium text-[#1A211D] hover:border-[#1B3B2B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-4 h-4 text-[#1B3B2B]" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-[#57605A]" />
                        <span>Copiar link</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmOpenParticipant(entry)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-medium text-[#57605A] hover:text-[#8B2635] hover:bg-[#8B2635]/8 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    <span>Abrir</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Anti-Spoiler Confirmation Modal when opening a link directly from the dashboard */}
      {confirmOpenParticipant && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-open-title"
          className="fixed inset-0 z-50 bg-[#1A211D]/55 backdrop-blur-xs flex items-center justify-center p-5"
        >
          <div className="max-w-md w-full paper-sheet border border-[#DDD5C7] rounded-2xl p-7 shadow-xl">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="w-10 h-10 rounded-xl bg-[#8B2635]/10 text-[#8B2635] flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpenParticipant(null)}
                aria-label="Fechar aviso"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#57605A] hover:text-[#1A211D] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <h3
              id="confirm-open-title"
              className="text-2xl font-semibold text-[#1A211D] mb-2"
            >
              Você é {confirmOpenParticipant.name}?
            </h3>
            <p className="text-sm text-[#57605A] leading-relaxed mb-6">
              Este link abre o bilhete secreto de <strong>{confirmOpenParticipant.name}</strong>.
              Se não for você, feche este aviso e use o botão <strong>WhatsApp</strong> ou{' '}
              <strong>Copiar link</strong> para manter a surpresa intacta.
            </p>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmOpenParticipant(null)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#DDD5C7] bg-white text-sm font-medium text-[#1A211D] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmOpenParticipant.token;
                  setConfirmOpenParticipant(null);
                  onOpenOwnInvite(target);
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#8B2635] text-[#FBF9F5] text-sm font-medium hover:bg-[#701D2A] transition-colors cursor-pointer"
              >
                Sim, abrir meu bilhete
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
