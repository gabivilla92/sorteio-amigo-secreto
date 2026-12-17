import React, { useRef, useState } from 'react';
import { ArrowRight, Loader2, Plus, Trash2, Users } from 'lucide-react';
import {
  createBlindDraw,
  type DrawRecord,
  type SavedOrganizerDraw,
} from '../lib/drawService';

const HERO_IMAGE_PATH = '/src/assets/images/kraft_stationery_hero_1797549101447.jpg';

interface CreateDrawViewProps {
  savedDraws: SavedOrganizerDraw[];
  onDrawCreated: (draw: DrawRecord) => void;
  onOpenSavedDraw: (drawId: string) => void;
}

export const CreateDrawView: React.FC<CreateDrawViewProps> = ({
  savedDraws,
  onDrawCreated,
  onOpenSavedDraw,
}) => {
  const [groupTitle, setGroupTitle] = useState('Natal em Família');
  const [participants, setParticipants] = useState<string[]>([]);
  const [singleName, setSingleName] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [entryMode, setEntryMode] = useState<'single' | 'bulk'>('single');
  const [formError, setFormError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);

  const addNames = (rawNames: string[]) => {
    setFormError(null);
    const existingKeys = new Set(participants.map((n) => n.toLocaleLowerCase('pt-BR')));
    const next = [...participants];
    const duplicates: string[] = [];

    for (const raw of rawNames) {
      const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 60);
      if (!cleaned) continue;
      if (next.length >= 40) {
        setFormError('O limite máximo é de 40 participantes por sorteio.');
        break;
      }
      const key = cleaned.toLocaleLowerCase('pt-BR');
      if (existingKeys.has(key)) {
        duplicates.push(cleaned);
        continue;
      }
      existingKeys.add(key);
      next.push(cleaned);
    }

    setParticipants(next);

    if (duplicates.length > 0) {
      setFormError(
        `Nomes repetidos foram ignorados (${duplicates.slice(0, 3).join(', ')}). Use apelidos se houver homônimos.`,
      );
    }
  };

  const handleAddSingle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleName.trim()) return;
    addNames([singleName]);
    setSingleName('');
    nameInputRef.current?.focus();
  };

  const handleAddBulk = () => {
    if (!bulkText.trim()) return;
    const pieces = bulkText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    addNames(pieces);
    setBulkText('');
    setEntryMode('single');
  };

  const handleRemoveParticipant = (index: number) => {
    setParticipants((prev) => prev.filter((_, idx) => idx !== index));
    setFormError(null);
  };

  const handleRunDraw = async () => {
    setFormError(null);

    const trimmedTitle = groupTitle.trim() || 'Amigo Secreto de Natal';
    if (participants.length < 3) {
      setFormError('Adicione pelo menos 3 participantes para que ninguém tire a si mesmo.');
      return;
    }

    setIsGenerating(true);
    try {
      const created = await createBlindDraw(trimmedTitle, participants);
      onDrawCreated(created);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir o sorteio agora. Tente novamente.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(new Date(iso));
    } catch {
      return '';
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-5 sm:px-8 py-10 lg:py-16 space-y-20">
      {/* Split 2-Column Hero & Draw Creation Workspace */}
      <section
        id="criar-sorteio"
        className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch"
      >
        {/* Left: Editorial Form Workspace */}
        <div className="lg:col-span-7 flex flex-col justify-between paper-sheet border border-[#DDD5C7] rounded-2xl p-6 sm:p-10">
          <div>
            <p className="text-xs tracking-widest uppercase text-[#57605A] mb-3">
              Amigo Secreto · Sorteio Cego com IA
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-semibold leading-[1.12] tracking-tight text-[#1A211D] mb-4">
              Sorteie o Natal sem estragar a sua surpresa
            </h1>
            <p className="text-[15px] sm:text-base text-[#57605A] leading-relaxed max-w-prose mb-8">
              Adicione todos os participantes — inclusive você. O sorteio garante que ninguém
              tire a si mesmo, gera mensagens natalinas exclusivas com IA e cria um link de
              papelzinho dobrado para enviar pelo WhatsApp sem revelar nenhum par.
            </p>

            {/* Group Title Field */}
            <div className="mb-7">
              <label
                htmlFor="group-title"
                className="block text-sm font-medium text-[#1A211D] mb-2"
              >
                Nome do grupo
              </label>
              <input
                id="group-title"
                type="text"
                maxLength={80}
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder="Ex.: Natal da Família Silva"
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-white border border-[#DDD5C7] text-[#1A211D] placeholder:text-[#8E968F] text-sm focus:outline-none focus:border-[#1B3B2B] focus:ring-2 focus:ring-[#1B3B2B]/15 transition-colors"
              />
            </div>

            {/* Participant Entry Header + Segmented Mode Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2 text-sm font-medium text-[#1A211D]">
                <span>Participantes</span>
                <span aria-hidden="true" className="text-[#A67C37]">·</span>
                <span className="text-[#57605A] font-normal tabular-nums">
                  {participants.length} de 40 (mínimo 3)
                </span>
              </div>

              <div className="inline-flex items-center p-1 rounded-xl bg-[#EFEAE0] border border-[#DDD5C7]">
                <button
                  type="button"
                  onClick={() => setEntryMode('single')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    entryMode === 'single'
                      ? 'bg-[#FBF9F5] text-[#1A211D] shadow-xs'
                      : 'text-[#57605A] hover:text-[#1A211D]'
                  }`}
                >
                  Um por vez
                </button>
                <button
                  type="button"
                  onClick={() => setEntryMode('bulk')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    entryMode === 'bulk'
                      ? 'bg-[#FBF9F5] text-[#1A211D] shadow-xs'
                      : 'text-[#57605A] hover:text-[#1A211D]'
                  }`}
                >
                  Colar lista
                </button>
              </div>
            </div>

            {entryMode === 'single' ? (
              <form onSubmit={handleAddSingle} className="flex gap-2.5 mb-5">
                <input
                  ref={nameInputRef}
                  type="text"
                  maxLength={60}
                  value={singleName}
                  onChange={(e) => setSingleName(e.target.value)}
                  placeholder="Digite o nome de um participante (ex.: Maria)"
                  className="flex-1 min-w-0 min-h-[46px] px-4 py-2.5 rounded-xl bg-white border border-[#DDD5C7] text-[#1A211D] placeholder:text-[#8E968F] text-sm focus:outline-none focus:border-[#1B3B2B] focus:ring-2 focus:ring-[#1B3B2B]/15 transition-colors"
                />
                <button
                  type="submit"
                  disabled={!singleName.trim()}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-5 py-2.5 rounded-xl border border-[#1B3B2B] text-[#1B3B2B] text-sm font-medium hover:bg-[#1B3B2B] hover:text-[#FBF9F5] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Adicionar</span>
                </button>
              </form>
            ) : (
              <div className="space-y-3 mb-5">
                <textarea
                  rows={4}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={'Cole os nomes separados por linha ou vírgula:\nAna\nBruno\nCarlos\nFernanda'}
                  className="w-full p-4 rounded-xl bg-white border border-[#DDD5C7] text-[#1A211D] placeholder:text-[#8E968F] text-sm leading-relaxed focus:outline-none focus:border-[#1B3B2B] focus:ring-2 focus:ring-[#1B3B2B]/15 transition-colors"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAddBulk}
                    disabled={!bulkText.trim()}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-5 py-2 rounded-xl border border-[#1B3B2B] text-[#1B3B2B] text-sm font-medium hover:bg-[#1B3B2B] hover:text-[#FBF9F5] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Incluir nomes na lista</span>
                  </button>
                </div>
              </div>
            )}

            {/* Participant List */}
            {participants.length > 0 ? (
              <ul className="divide-y divide-[#E7E0D4] border-y border-[#E7E0D4] mb-6 max-h-64 overflow-y-auto">
                {participants.map((name, idx) => (
                  <li
                    key={`${name}-${idx}`}
                    className="flex items-center justify-between gap-4 py-2.5 px-1"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xs text-[#8E968F] tabular-nums w-5 text-right shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-sm font-medium text-[#1A211D] truncate">
                        {name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveParticipant(idx)}
                      aria-label={`Remover ${name}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#57605A] hover:text-[#8B2635] hover:bg-[#8B2635]/8 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="py-7 px-4 border border-dashed border-[#D6CEBE] rounded-xl text-center mb-6">
                <Users className="w-5 h-5 text-[#8E968F] mx-auto mb-2" />
                <p className="text-sm text-[#57605A]">
                  Nenhum participante ainda. Adicione pelo menos 3 pessoas (incluindo você).
                </p>
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="mb-6 p-4 rounded-xl bg-[#8B2635]/8 border border-[#8B2635]/25 text-sm text-[#701D2A]"
              >
                {formError}
              </div>
            )}
          </div>

          {/* Primary Draw Action */}
          <div className="pt-2">
            <button
              type="button"
              onClick={handleRunDraw}
              disabled={isGenerating || participants.length < 3}
              className="w-full min-h-[52px] px-6 py-3.5 rounded-xl bg-[#1B3B2B] text-[#FBF9F5] text-sm sm:text-base font-medium hover:bg-[#132B1F] disabled:opacity-45 disabled:pointer-events-none transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Embaralhando nomes e selando bilhetes com IA...</span>
                </>
              ) : (
                <>
                  <span>Realizar sorteio e gerar links</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
            <p className="text-xs text-[#57605A] text-center mt-3">
              Os pares são selados automaticamente — você receberá apenas os links para enviar no WhatsApp.
            </p>
          </div>
        </div>

        {/* Right: Handcrafted Editorial Visual & Blind Guarantee */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-6">
          <div className="relative flex-1 min-h-[280px] rounded-2xl overflow-hidden border border-[#DDD5C7] bg-[#1B3B2B]">
            {!heroImgFailed ? (
              <img
                src={HERO_IMAGE_PATH}
                alt="Envelope artesanal de papel algodão amarrado com barbante e selo de cera bordô sobre linho verde pinho"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-[#FBF9F5]">
                <p className="font-display text-2xl mb-2">Papelzinho de Natal</p>
                <p className="text-sm text-[#EFEAE0]/80">
                  Bilhetes lacrados em papel algodão e verde pinho
                </p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#132B1F]/90 via-[#132B1F]/45 to-transparent p-6 sm:p-7">
              <p className="text-xs tracking-widest uppercase text-[#EFEAE0]/85 mb-1.5">
                Experiência do participante
              </p>
              <p className="font-display text-xl text-[#FBF9F5] leading-snug">
                Cada pessoa rompe um selo de cera e vê o papel dobrado abrir revelando seu amigo secreto.
              </p>
            </div>
          </div>

          <div className="paper-sheet border border-[#DDD5C7] rounded-2xl p-6">
            <p className="text-xs tracking-widest uppercase text-[#8B2635] mb-2">
              Segredo preservado
            </p>
            <p className="text-sm text-[#1A211D] leading-relaxed">
              Diferente de planilhas ou sorteadores comuns, o painel de compartilhamento exibe
              somente o nome e o link individual de cada participante — nunca quem tirou quem.
            </p>
          </div>
        </div>
      </section>

      {/* Editorial 3-Step Overview */}
      <section
        id="como-funciona"
        className="border-t border-[#DDD5C7] pt-14 grid grid-cols-1 md:grid-cols-3 gap-10"
      >
        <div>
          <p className="text-xs tracking-widest uppercase text-[#A67C37] tabular-nums mb-2">
            01 / Sorteio verificado
          </p>
          <h2 className="text-xl font-semibold text-[#1A211D] mb-2">
            Ninguém tira a si mesmo
          </h2>
          <p className="text-sm text-[#57605A] leading-relaxed">
            O sorteio usa embaralhamento criptográfico verificado para impedir repetições e
            gera uma mensagem natalina exclusiva com IA para cada bilhete.
          </p>
        </div>

        <div>
          <p className="text-xs tracking-widest uppercase text-[#A67C37] tabular-nums mb-2">
            02 / Envio sem spoilers
          </p>
          <h2 className="text-xl font-semibold text-[#1A211D] mb-2">
            Um clique para o WhatsApp
          </h2>
          <p className="text-sm text-[#57605A] leading-relaxed">
            Compartilhe cada link direto no WhatsApp com a mensagem pronta. Os participantes
            abrem sem precisar criar conta ou digitar senha.
          </p>
        </div>

        <div>
          <p className="text-xs tracking-widest uppercase text-[#A67C37] tabular-nums mb-2">
            03 / Lista de desejos ao vivo
          </p>
          <h2 className="text-xl font-semibold text-[#1A211D] mb-2">
            Dicas de presente no mesmo link
          </h2>
          <p className="text-sm text-[#57605A] leading-relaxed">
            Cada participante escreve no próprio link o que gostaria de ganhar — e as sugestões
            aparecem automaticamente na página de quem o tirou.
          </p>
        </div>
      </section>

      {/* Saved Organizer Draws History */}
      {savedDraws.length > 0 && (
        <section id="meus-sorteios" className="border-t border-[#DDD5C7] pt-14">
          <div className="flex flex-wrap items-baseline justify-between gap-4 mb-6">
            <div>
              <p className="text-xs tracking-widest uppercase text-[#57605A] mb-1">
                Salvos neste navegador
              </p>
              <h2 className="text-2xl font-semibold text-[#1A211D]">
                Meus sorteios recentes
              </h2>
            </div>
            <p className="text-sm text-[#57605A]">
              Reabra o painel para reenviar links perdidos no WhatsApp.
            </p>
          </div>

          <div className="paper-sheet border border-[#DDD5C7] rounded-2xl divide-y divide-[#E7E0D4]">
            {savedDraws.map((item) => (
              <div
                key={item.drawId}
                className="flex flex-wrap items-center justify-between gap-4 p-5 sm:px-7"
              >
                <div className="min-w-0">
                  <p className="font-display text-lg font-medium text-[#1A211D] truncate">
                    {item.groupTitle}
                  </p>
                  <p className="text-xs text-[#57605A] mt-0.5 tabular-nums">
                    {item.participantCount} participantes
                    {item.createdAtIso ? ` · ${formatDate(item.createdAtIso)}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenSavedDraw(item.drawId)}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-[#DDD5C7] bg-white text-sm font-medium text-[#1A211D] hover:border-[#1B3B2B] hover:text-[#1B3B2B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Abrir links de envio</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
};
