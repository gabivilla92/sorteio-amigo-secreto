import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface ShareLinkEntry {
  name: string;
  token: string;
}

export interface DrawRecord {
  drawId: string;
  groupTitle: string;
  participantCount: number;
  participants: ShareLinkEntry[];
}

export interface RevealRecord {
  token: string;
  drawId: string;
  groupTitle: string;
  giverName: string;
  receiverName: string;
  ownWishlistId: string;
  targetWishlistId: string;
}

export interface WishlistRecord {
  wishlistId: string;
  drawId: string;
  participantName: string;
  items: string[];
  notes: string;
}

export interface SavedOrganizerDraw {
  drawId: string;
  groupTitle: string;
  participantCount: number;
  createdAtIso: string;
}

const ORGANIZER_DRAWS_STORAGE_KEY = 'papelzinho_natal_organizer_draws_v1';
const SENT_TRACKING_PREFIX = 'papelzinho_natal_sent_';
const OPENED_ENVELOPE_PREFIX = 'papelzinho_natal_opened_';

export const ID_REGEX = /^[a-zA-Z0-9_-]{10,128}$/;

export function isValidCapabilityId(value: string): boolean {
  return ID_REGEX.test(value);
}

function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const maxUint32 = 0xffffffff;
  const limit = maxUint32 - ((maxUint32 + 1) % maxExclusive);
  const buf = new Uint32Array(1);
  let value = 0;
  do {
    window.crypto.getRandomValues(buf);
    value = buf[0];
  } while (value > limit);
  return value % maxExclusive;
}

function createBrowserToken(prefix: string): string {
  const bytes = new Uint8Array(18);
  window.crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64url = btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${prefix}_${base64url}`;
}

function generateBlindDerangement(n: number): number[] {
  if (n < 3) {
    throw new Error('Adicione pelo menos 3 participantes diferentes para realizar o sorteio.');
  }

  for (let attempt = 0; attempt < 1000; attempt++) {
    const arr = Array.from({ length: n }, (_, idx) => idx);
    for (let i = n - 1; i > 0; i--) {
      const j = secureRandomInt(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    if (arr.every((receiverIdx, giverIdx) => receiverIdx !== giverIdx)) {
      return arr;
    }
  }

  // Fallback Sattolo cycle (also guaranteed derangement)
  const arr = Array.from({ length: n }, (_, idx) => idx);
  for (let i = n - 1; i > 0; i--) {
    const j = secureRandomInt(i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Performs a cryptographically fair blind derangement directly with Web Crypto
 * (works both in AI Studio and statically on GitHub Pages), commits everything
 * atomically to Firestore, and returns ONLY non-spoiler metadata for the organizer.
 */
export async function createBlindDraw(
  rawGroupTitle: string,
  rawParticipants: string[],
): Promise<DrawRecord> {
  const groupTitle = rawGroupTitle.trim().slice(0, 80) || 'Amigo Secreto de Natal';

  const sanitizedNames: string[] = [];
  const seenNormalized = new Set<string>();

  for (const entry of rawParticipants) {
    const clean = entry.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!clean) continue;
    const key = clean.toLocaleLowerCase('pt-BR');
    if (seenNormalized.has(key)) {
      throw new Error(
        `O nome "${clean}" está repetido. Use nomes ou apelidos únicos para cada participante.`,
      );
    }
    seenNormalized.add(key);
    sanitizedNames.push(clean);
  }

  if (sanitizedNames.length < 3) {
    throw new Error('Adicione pelo menos 3 participantes diferentes para realizar o sorteio.');
  }
  if (sanitizedNames.length > 40) {
    throw new Error('O limite máximo é de 40 participantes por sorteio.');
  }

  const receiverIndices = generateBlindDerangement(sanitizedNames.length);
  if (!receiverIndices.every((recIdx, giverIdx) => recIdx !== giverIdx)) {
    throw new Error('Falha na verificação do sorteio. Tente novamente.');
  }

  const drawId = createBrowserToken('drw');
  const revealTokens = sanitizedNames.map(() => createBrowserToken('rev'));
  const wishlistIds = sanitizedNames.map(() => createBrowserToken('wsh'));

  const shareLinks: ShareLinkEntry[] = sanitizedNames.map((name, idx) => ({
    name,
    token: revealTokens[idx],
  }));

  const batch = writeBatch(db);
  const ts = serverTimestamp();

  const drawRef = doc(db, 'draws', drawId);
  batch.set(drawRef, {
    groupTitle,
    participantCount: sanitizedNames.length,
    participants: shareLinks,
    createdAt: ts,
  });

  for (let idx = 0; idx < sanitizedNames.length; idx++) {
    const recIdx = receiverIndices[idx];
    const revealRef = doc(db, 'reveals', revealTokens[idx]);
    batch.set(revealRef, {
      drawId,
      groupTitle,
      giverName: sanitizedNames[idx],
      receiverName: sanitizedNames[recIdx],
      ownWishlistId: wishlistIds[idx],
      targetWishlistId: wishlistIds[recIdx],
      createdAt: ts,
    });

    const wlRef = doc(db, 'wishlists', wishlistIds[idx]);
    batch.set(wlRef, {
      drawId,
      participantName: sanitizedNames[idx],
      items: [],
      notes: '',
      createdAt: ts,
      updatedAt: ts,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `draws/${drawId}`);
  }

  // Persist ONLY non-spoiler organizer dashboard reference locally
  saveOrganizerDrawHistory({
    drawId,
    groupTitle,
    participantCount: sanitizedNames.length,
    createdAtIso: new Date().toISOString(),
  });

  return {
    drawId,
    groupTitle,
    participantCount: sanitizedNames.length,
    participants: shareLinks,
  };
}

export async function fetchDrawById(drawId: string): Promise<DrawRecord | null> {
  if (!isValidCapabilityId(drawId)) return null;
  const path = `draws/${drawId}`;
  try {
    const snap = await getDoc(doc(db, 'draws', drawId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      drawId: snap.id,
      groupTitle: String(d.groupTitle ?? 'Amigo Secreto de Natal'),
      participantCount: Number(d.participantCount ?? 0),
      participants: Array.isArray(d.participants)
        ? d.participants.map((p: { name?: string; token?: string }) => ({
            name: String(p.name ?? ''),
            token: String(p.token ?? ''),
          }))
        : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchRevealByToken(token: string): Promise<RevealRecord | null> {
  if (!isValidCapabilityId(token)) return null;
  const path = `reveals/${token}`;
  try {
    const snap = await getDoc(doc(db, 'reveals', token));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      token: snap.id,
      drawId: String(d.drawId ?? ''),
      groupTitle: String(d.groupTitle ?? 'Amigo Secreto de Natal'),
      giverName: String(d.giverName ?? ''),
      receiverName: String(d.receiverName ?? ''),
      ownWishlistId: String(d.ownWishlistId ?? ''),
      targetWishlistId: String(d.targetWishlistId ?? ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeWishlist(
  wishlistId: string,
  onData: (wishlist: WishlistRecord | null) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  if (!isValidCapabilityId(wishlistId)) {
    onData(null);
    return () => {};
  }

  const path = `wishlists/${wishlistId}`;
  return onSnapshot(
    doc(db, 'wishlists', wishlistId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        wishlistId: snap.id,
        drawId: String(d.drawId ?? ''),
        participantName: String(d.participantName ?? ''),
        items: Array.isArray(d.items) ? d.items.map((x: unknown) => String(x)) : [],
        notes: typeof d.notes === 'string' ? d.notes : '',
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function updateParticipantWishlist(
  wishlistId: string,
  items: string[],
  notes: string,
): Promise<void> {
  if (!isValidCapabilityId(wishlistId)) {
    throw new Error('Identificador de lista inválido.');
  }

  const sanitizedItems = items
    .map((item) => item.trim().slice(0, 120))
    .filter((item) => item.length > 0)
    .slice(0, 10);

  const sanitizedNotes = notes.trim().slice(0, 400);
  const path = `wishlists/${wishlistId}`;

  try {
    await updateDoc(doc(db, 'wishlists', wishlistId), {
      items: sanitizedItems,
      notes: sanitizedNotes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function getSavedOrganizerDraws(): SavedOrganizerDraw[] {
  try {
    const raw = localStorage.getItem(ORGANIZER_DRAWS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 15);
  } catch {
    return [];
  }
}

export function saveOrganizerDrawHistory(entry: SavedOrganizerDraw): void {
  try {
    const current = getSavedOrganizerDraws().filter((item) => item.drawId !== entry.drawId);
    const updated = [entry, ...current].slice(0, 15);
    localStorage.setItem(ORGANIZER_DRAWS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota issues
  }
}

export function getSentTokensForDraw(drawId: string): Set<string> {
  try {
    const raw = localStorage.getItem(`${SENT_TRACKING_PREFIX}${drawId}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

export function setSentTokensForDraw(drawId: string, tokens: Set<string>): void {
  try {
    localStorage.setItem(`${SENT_TRACKING_PREFIX}${drawId}`, JSON.stringify(Array.from(tokens)));
  } catch {
    // Ignore storage quota issues
  }
}

export function hasOpenedEnvelopeLocally(token: string): boolean {
  try {
    return localStorage.getItem(`${OPENED_ENVELOPE_PREFIX}${token}`) === '1';
  } catch {
    return false;
  }
}

export function markEnvelopeOpenedLocally(token: string): void {
  try {
    localStorage.setItem(`${OPENED_ENVELOPE_PREFIX}${token}`, '1');
  } catch {
    // Ignore storage quota issues
  }
}

function getBaseAppUrl(): string {
  const { origin, pathname } = window.location;
  const cleanPath = pathname
    .replace(/\/(convite|sorteio)\/[^/]+\/?$/, '/')
    .replace(/index\.html$/, '');
  const normalized = cleanPath.endsWith('/') ? cleanPath : `${cleanPath}/`;
  return `${origin}${normalized}`;
}

export function buildInviteUrl(token: string): string {
  return `${getBaseAppUrl()}#/convite/${encodeURIComponent(token)}`;
}

export function buildDashboardUrl(drawId: string): string {
  return `${getBaseAppUrl()}#/sorteio/${encodeURIComponent(drawId)}`;
}

export function buildWhatsAppShareUrl(
  participantName: string,
  groupTitle: string,
  inviteUrl: string,
): string {
  const text =
    `Oi, ${participantName}! 🎄\n\n` +
    `O sorteio do nosso Amigo Secreto (${groupTitle}) já foi feito!\n` +
    `Abra seu papelzinho dobrado neste link secreto para descobrir quem você tirou e colocar o que gostaria de ganhar:\n\n` +
    `${inviteUrl}`;
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
}
