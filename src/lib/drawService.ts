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

interface ServerDrawResponse {
  drawId: string;
  groupTitle: string;
  participantCount: number;
  verifiedNoSelfDraw: boolean;
  shareLinks: ShareLinkEntry[];
  sealedReveals: Array<{
    token: string;
    drawId: string;
    groupTitle: string;
    giverName: string;
    receiverName: string;
    ownWishlistId: string;
    targetWishlistId: string;
  }>;
  initialWishlists: Array<{
    wishlistId: string;
    drawId: string;
    participantName: string;
  }>;
}

const ORGANIZER_DRAWS_STORAGE_KEY = 'papelzinho_natal_organizer_draws_v1';
const SENT_TRACKING_PREFIX = 'papelzinho_natal_sent_';
const OPENED_ENVELOPE_PREFIX = 'papelzinho_natal_opened_';

export const ID_REGEX = /^[a-zA-Z0-9_-]{10,128}$/;

export function isValidCapabilityId(value: string): boolean {
  return ID_REGEX.test(value);
}

/**
 * Calls the server to perform a cryptographically fair blind derangement + Gemini AI
 * Christmas message generation, then commits everything atomically to Firestore and
 * immediately returns ONLY non-spoiler metadata for the organizer.
 */
export async function createBlindDraw(
  groupTitle: string,
  participants: string[],
): Promise<DrawRecord> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 25000);

  let response: Response;
  try {
    response = await fetch('/api/draw', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ groupTitle, participants }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'A geração das mensagens demorou mais do que o esperado. Clique novamente para tentar de novo.',
      );
    }
    throw new Error('Falha de conexão com o servidor. Verifique sua internet e tente novamente.');
  } finally {
    window.clearTimeout(timeoutId);
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof payload?.error === 'string'
        ? payload.error
        : 'Não foi possível realizar o sorteio agora. Tente novamente.',
    );
  }

  const data = payload as ServerDrawResponse;
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  const drawRef = doc(db, 'draws', data.drawId);
  batch.set(drawRef, {
    groupTitle: data.groupTitle.slice(0, 80),
    participantCount: data.participantCount,
    participants: data.shareLinks.map((entry) => ({
      name: entry.name.slice(0, 60),
      token: entry.token,
    })),
    createdAt: ts,
  });

  for (const rev of data.sealedReveals) {
    const revealRef = doc(db, 'reveals', rev.token);
    batch.set(revealRef, {
      drawId: rev.drawId,
      groupTitle: rev.groupTitle.slice(0, 80),
      giverName: rev.giverName.slice(0, 60),
      receiverName: rev.receiverName.slice(0, 60),
      ownWishlistId: rev.ownWishlistId,
      targetWishlistId: rev.targetWishlistId,
      createdAt: ts,
    });
  }

  for (const wl of data.initialWishlists) {
    const wlRef = doc(db, 'wishlists', wl.wishlistId);
    batch.set(wlRef, {
      drawId: wl.drawId,
      participantName: wl.participantName.slice(0, 60),
      items: [],
      notes: '',
      createdAt: ts,
      updatedAt: ts,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `draws/${data.drawId}`);
  }

  // Persist ONLY non-spoiler organizer dashboard reference locally
  saveOrganizerDrawHistory({
    drawId: data.drawId,
    groupTitle: data.groupTitle,
    participantCount: data.participantCount,
    createdAtIso: new Date().toISOString(),
  });

  return {
    drawId: data.drawId,
    groupTitle: data.groupTitle,
    participantCount: data.participantCount,
    participants: data.shareLinks,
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

export function buildInviteUrl(token: string): string {
  const origin = window.location.origin;
  return `${origin}/convite/${encodeURIComponent(token)}`;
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
