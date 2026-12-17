import React, { useEffect, useState } from 'react';
import { Check, Gift, Loader2, Plus, Trash2 } from 'lucide-react';
import {
  fetchRevealByToken,
  hasOpenedEnvelopeLocally,
  markEnvelopeOpenedLocally,
  subscribeWishlist,
  updateParticipantWishlist,
  type RevealRecord,
  type WishlistRecord,
} from '../lib/drawService';
import { FoldedPaperReveal } from './FoldedPaperReveal';

interface ParticipantRevealViewProps {
  token: string;
  onNavigateHome: () => void;
}

export const ParticipantRevealView: React.FC<ParticipantRevealViewProps> = ({
  token,
  onNavigateHome,
}) => {
  const [reveal, setReveal] = useState<RevealRecord | null>(null);
  const [loadingReveal, setLoadingReveal] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isEnvelopeRevealed, setIsEnvelopeRevealed] = useState<boolean>(() =>
    hasOpenedEnvelopeLocally(token),
  );

  // Target (drawn person) wishlist synced live via onSnapshot
  const [targetWishlist, setTargetWishlist] = useState<WishlistRecord | null>(null);
  const [targetWishlistReady, setTargetWishlistReady] = useState(false);

  // Participant's own wishlist editor state (saved explicitly on button click)
  const [ownItems, setOwnItems] = useState<string[]>([]);
  const [ownNotes, setOwnNotes] = useState('');
  const [newItemText, setNewItemText] = useState('');
  const [hasLoadedOwnWishlist, setHasLoadedOwnWishlist] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingReveal(true);
    setLoadError(null);
    setIsEnvelopeRevealed(hasOpenedEnvelopeLocally(token));

    fetchRevealByToken(token)
      .then((record) => {
        if (cancelled) return;
        setReveal(record);
        setLoadingReveal(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error
            ? 'Não foi possível abrir este bilhete. Verifique sua conexão e tente novamente.'
            : 'Erro ao carregar bilhete.',
        );
        setLoadingReveal(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  // Real-time subscription to the drawn person's wishlist
  useEffect(() => {
    if (!reveal?.targetWishlistId) return;

    const unsubscribe = subscribeWishlist(
      reveal.targetWishlistId,
      (data) => {
        setTargetWishlist(data);
        setTargetWishlistReady(true);
      },
      () => {
        setTargetWishlistReady(true);
      },
    );

    return unsubscribe;
  }, [reveal?.targetWishlistId]);

  // Initial sync of own wishlist (hydrates editor once, and refreshes when clean)
  useEffect(() => {
    if (!reveal?.ownWishlistId) return;

    const unsubscribe = subscribeWishlist(
      reveal.ownWishlistId,
      (data) => {
        if (data && (!hasLoadedOwnWishlist || !isDirty)) {
          setOwnItems(data.items);
          setOwnNotes(data.notes);
          setHasLoadedOwnWishlist(true);
        } else if (!hasLoadedOwnWishlist) {
          setHasLoadedOwnWishlist(true);
        }
      },
      () => {
        setHasLoadedOwnWishlist(true);
      },
    );

    return unsubscribe;
  }, [reveal?.ownWishlistId, hasLoadedOwnWishlist, isDirty]);

  const handleFirstReveal = () => {
    markEnvelopeOpenedLocally(token);
    setIsEnvelopeRevealed(true);
  };

  const handleAddOwnItem = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newItemText.trim().slice(0, 120);
    if (!cleaned) return;
    if (ownItems.length >= 10) {
      setSaveError('Você pode adicionar até 10 sugestões de presentes.');
      return;
    }
    setOwnItems((prev) => [...prev, cleaned]);
    setNewItemText('');
    setIsDirty(true);
    setSaveMessage(null);
    setSaveError(null);
  };

  const handleRemoveOwnItem = (index: number) => {
    setOwnItems((prev) => prev.filter((_, idx) => idx !== index));
    setIsDirty(true);
    setSaveMessage(null);
    setSaveError(null);
  };

  const handleSaveOwnWishlist = async () => {
    if (!reveal?.ownWishlistId) return;

    // Also include anything currently typed in the add-item box so user never loses text!
    const pendingItem = newItemText.trim().slice(0, 120);
    const itemsToSave =
      pendingItem && ownItems.length < 10 ? [...ownItems, pendingItem] : ownItems;

    setIsSaving(true);
    setSaveError(null);
    setSaveMessage(null);

    try {
      await updateParticipantWishlist(reveal.ownWishlistId, itemsToSave, ownNotes);
      if (pendingItem && ownItems.length < 10) {
        setOwnItems(itemsToSave);
        setNewItemText('');
      }
      setIsDirty(false);
      setSaveMessage('Lista salva! Quem tirou você já consegue ver suas sugestões.');
    } catch {
      setSaveError('Não foi possível salvar sua lista agora. Tente novamente.');
    } finally {
      setIsSaving(false);
    }
  };

  if (loadingReveal) {
    return (
      <main className="max-w-3xl mx-auto px-5 sm:px-8 py-20 text-center">
        <Loader2 className="w-6 h-6 text-[#1B3B2B] animate-spin mx-auto mb-3" />
        <p className="text-sm text-[#57605A]">Buscando seu papelzinho lacrado...</p>
      </main>
    );
  }

  if (loadError || !reveal) {
    return (
      <main className="max-w-lg mx-auto px-5 sm:px-8 py-20 text-center">
        <div className="paper-sheet border border-[#DDD5C7] rounded-2xl p-8">
          <p className="text-xs tracking-widest uppercase text-[#8B2635] mb-2">
            Bilhete não encontrado
          </p>
          <h1 className="text-2xl font-semibold text-[#1A211D] mb-3">
            Este link não pôde ser aberto
          </h1>
          <p className="text-sm text-[#57605A] leading-relaxed mb-6">
            {loadError ??
              'Verifique se o link foi copiado por completo do WhatsApp ou peça ao organizador para enviar novamente.'}
          </p>
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1B3B2B] text-[#FBF9F5] text-sm font-medium hover:bg-[#132B1F] transition-colors cursor-pointer"
          >
            Criar um novo Amigo Secreto
          </button>
        </div>
      </main>
    );
  }

  const targetItems = targetWishlist?.items ?? [];
  const targetNotes = targetWishlist?.notes ?? '';
  const hasTargetWishes = targetItems.length > 0 || targetNotes.trim().length > 0;

  return (
    <main className="max-w-5xl mx-auto px-5 sm:px-8 py-8 sm:py-12 space-y-12">
      {/* Hero Focal Anchor: Folded Paper Animation & Reveal */}
      <FoldedPaperReveal
        reveal={reveal}
        initiallyOpened={isEnvelopeRevealed}
        onFirstReveal={handleFirstReveal}
      />

      {/* Live Wishlists Section — Revealed cleanly once the folded paper opens */}
      {isEnvelopeRevealed && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start animate-letter-reveal">
          {/* Card 1: Drawn Person's Live Wishlist */}
          <div className="paper-sheet border border-[#DDD5C7] rounded-2xl p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <p className="text-xs tracking-widest uppercase text-[#1B3B2B] mb-1.5">
                  Lista de desejos · Atualiza ao vivo
                </p>
                <h2 className="text-2xl font-semibold text-[#1A211D]">
                  O que {reveal.receiverName} gostaria de ganhar
                </h2>
              </div>
              <Gift className="w-5 h-5 text-[#A67C37] shrink-0 mt-1" />
            </div>

            {!targetWishlistReady ? (
              <div className="py-8 flex items-center gap-3 text-sm text-[#57605A]">
                <Loader2 className="w-4 h-4 animate-spin text-[#1B3B2B]" />
                <span>Carregando sugestões de {reveal.receiverName}...</span>
              </div>
            ) : hasTargetWishes ? (
              <div className="space-y-6">
                {targetItems.length > 0 && (
                  <ul className="divide-y divide-[#E7E0D4] border-y border-[#E7E0D4]">
                    {targetItems.map((item, idx) => (
                      <li
                        key={`${item}-${idx}`}
                        className="py-3 flex items-baseline gap-3.5"
                      >
                        <span className="text-xs text-[#A67C37] tabular-nums w-5 shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="text-[15px] text-[#1A211D] leading-snug">
                          {item}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {targetNotes.trim().length > 0 && (
                  <div className="pt-1">
                    <p className="text-xs tracking-widest uppercase text-[#57605A] mb-2">
                      Preferências e observações
                    </p>
                    <p className="text-sm text-[#1A211D] leading-relaxed whitespace-pre-wrap bg-[#F7F4EE] border border-[#E7E0D4] rounded-xl p-4">
                      {targetNotes}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-8 px-5 border border-dashed border-[#D6CEBE] rounded-xl text-center">
                <p className="text-sm font-medium text-[#1A211D] mb-1.5">
                  Ainda sem sugestões por aqui
                </p>
                <p className="text-sm text-[#57605A] leading-relaxed">
                  {reveal.receiverName} ainda não preencheu o que quer ganhar. Salve este
                  link — assim que {reveal.receiverName} escrever, as dicas aparecem aqui
                  automaticamente.
                </p>
              </div>
            )}
          </div>

          {/* Card 2: Participant's Own Wishlist Editor */}
          <div className="paper-sheet border border-[#DDD5C7] rounded-2xl p-6 sm:p-8">
            <p className="text-xs tracking-widest uppercase text-[#8B2635] mb-1.5">
              Suas dicas · Visível para quem tirou você
            </p>
            <h2 className="text-2xl font-semibold text-[#1A211D] mb-2">
              O que você quer ganhar, {reveal.giverName}?
            </h2>
            <p className="text-sm text-[#57605A] leading-relaxed mb-6">
              Adicione ideias de presente ou observações úteis. Somente a pessoa que tirou
              você verá esta lista.
            </p>

            {/* Add Gift Idea Input */}
            <form onSubmit={handleAddOwnItem} className="flex gap-2.5 mb-5">
              <input
                type="text"
                maxLength={120}
                value={newItemText}
                onChange={(e) => {
                  setNewItemText(e.target.value);
                  setSaveMessage(null);
                }}
                placeholder="Ex.: Livro de romance, caneca artesanal..."
                className="flex-1 min-w-0 min-h-[46px] px-4 py-2.5 rounded-xl bg-white border border-[#DDD5C7] text-[#1A211D] placeholder:text-[#8E968F] text-sm focus:outline-none focus:border-[#1B3B2B] focus:ring-2 focus:ring-[#1B3B2B]/15 transition-colors"
              />
              <button
                type="submit"
                disabled={!newItemText.trim() || ownItems.length >= 10}
                className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 py-2.5 rounded-xl border border-[#1B3B2B] text-[#1B3B2B] text-sm font-medium hover:bg-[#1B3B2B] hover:text-[#FBF9F5] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Incluir</span>
              </button>
            </form>

            {/* Own Wishlist Items */}
            {ownItems.length > 0 && (
              <ul className="divide-y divide-[#E7E0D4] border-y border-[#E7E0D4] mb-6">
                {ownItems.map((item, idx) => (
                  <li
                    key={`${item}-${idx}`}
                    className="py-2 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-baseline gap-3 min-w-0">
                      <span className="text-xs text-[#8E968F] tabular-nums w-5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-sm text-[#1A211D] break-words">{item}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveOwnItem(idx)}
                      aria-label={`Remover sugestão ${item}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#57605A] hover:text-[#8B2635] hover:bg-[#8B2635]/8 transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {/* Preferences / Sizes Note */}
            <div className="mb-6">
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <label
                  htmlFor="own-notes"
                  className="text-sm font-medium text-[#1A211D]"
                >
                  Observações opcionais
                </label>
                <span className="text-xs text-[#8E968F] tabular-nums">
                  {ownNotes.length}/400
                </span>
              </div>
              <textarea
                id="own-notes"
                rows={3}
                maxLength={400}
                value={ownNotes}
                onChange={(e) => {
                  setOwnNotes(e.target.value);
                  setIsDirty(true);
                  setSaveMessage(null);
                  setSaveError(null);
                }}
                placeholder="Tamanho de camiseta ou calçado, cores que mais gosta, alergias..."
                className="w-full p-4 rounded-xl bg-white border border-[#DDD5C7] text-[#1A211D] placeholder:text-[#8E968F] text-sm leading-relaxed focus:outline-none focus:border-[#1B3B2B] focus:ring-2 focus:ring-[#1B3B2B]/15 transition-colors"
              />
            </div>

            {saveError && (
              <div
                role="alert"
                className="mb-4 p-3.5 rounded-xl bg-[#8B2635]/8 border border-[#8B2635]/25 text-sm text-[#701D2A]"
              >
                {saveError}
              </div>
            )}

            {saveMessage && (
              <div
                role="status"
                className="mb-4 p-3.5 rounded-xl bg-[#1B3B2B]/8 border border-[#1B3B2B]/25 text-sm text-[#1B3B2B] flex items-center gap-2"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>{saveMessage}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleSaveOwnWishlist}
              disabled={isSaving}
              className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-[#1B3B2B] text-[#FBF9F5] text-sm font-medium hover:bg-[#132B1F] disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Salvando sugestões...</span>
                </>
              ) : (
                <span>
                  {isDirty || newItemText.trim()
                    ? 'Salvar minha lista de desejos'
                    : 'Atualizar minha lista de desejos'}
                </span>
              )}
            </button>
          </div>
        </section>
      )}
    </main>
  );
};
