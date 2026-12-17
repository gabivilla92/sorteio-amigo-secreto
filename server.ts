import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function createToken(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(18).toString('base64url')}`;
}

/**
 * Generates a uniformly random derangement of [0..n-1] using cryptographic randomness.
 * Strictly guarantees result[i] !== i for every index i.
 */
function generateCryptographicDerangement(n: number): number[] {
  if (n < 3) {
    throw new Error('São necessários pelo menos 3 participantes para o sorteio.');
  }

  for (let attempt = 0; attempt < 1000; attempt++) {
    const arr = Array.from({ length: n }, (_, idx) => idx);
    for (let i = n - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    if (arr.every((receiverIdx, giverIdx) => receiverIdx !== giverIdx)) {
      return arr;
    }
  }

  // Fallback Sattolo cycle (also guaranteed derangement using crypto.randomInt)
  const arr = Array.from({ length: n }, (_, idx) => idx);
  for (let i = n - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/draw', async (req, res) => {
    try {
      const rawTitle = typeof req.body?.groupTitle === 'string' ? req.body.groupTitle.trim() : '';
      const groupTitle = rawTitle.slice(0, 80) || 'Amigo Secreto de Natal';

      const rawParticipants = Array.isArray(req.body?.participants) ? req.body.participants : [];
      const sanitizedNames: string[] = [];
      const seenNormalized = new Set<string>();

      for (const entry of rawParticipants) {
        if (typeof entry !== 'string') continue;
        const clean = entry.trim().replace(/\s+/g, ' ').slice(0, 60);
        if (!clean) continue;
        const key = clean.toLocaleLowerCase('pt-BR');
        if (seenNormalized.has(key)) {
          return res.status(400).json({
            error: `O nome "${clean}" está repetido. Use nomes ou apelidos únicos para cada participante.`,
          });
        }
        seenNormalized.add(key);
        sanitizedNames.push(clean);
      }

      if (sanitizedNames.length < 3) {
        return res.status(400).json({
          error: 'Adicione pelo menos 3 participantes diferentes para realizar o sorteio.',
        });
      }

      if (sanitizedNames.length > 40) {
        return res.status(400).json({
          error: 'O limite máximo é de 40 participantes por sorteio.',
        });
      }

      // 1. Cryptographically fair blind derangement (guarantees giver !== receiver)
      const receiverIndices = generateCryptographicDerangement(sanitizedNames.length);

      // Double-check mathematical invariant
      const validNoSelfDraw = receiverIndices.every((recIdx, giverIdx) => recIdx !== giverIdx);
      if (!validNoSelfDraw) {
        return res.status(500).json({ error: 'Falha na verificação do sorteio. Tente novamente.' });
      }

      // 2. Generate high-entropy 144-bit capability tokens
      const drawId = createToken('drw');
      const revealTokens = sanitizedNames.map(() => createToken('rev'));
      const wishlistIds = sanitizedNames.map(() => createToken('wsh'));

      // 3. Construct sealed payloads (client persists directly to Firestore and discards pairings immediately)
      const shareLinks = sanitizedNames.map((name, idx) => ({
        name,
        token: revealTokens[idx],
      }));

      const sealedReveals = sanitizedNames.map((giverName, idx) => {
        const recIdx = receiverIndices[idx];
        const receiverName = sanitizedNames[recIdx];
        return {
          token: revealTokens[idx],
          drawId,
          groupTitle,
          giverName,
          receiverName,
          ownWishlistId: wishlistIds[idx],
          targetWishlistId: wishlistIds[recIdx],
        };
      });

      const initialWishlists = sanitizedNames.map((participantName, idx) => ({
        wishlistId: wishlistIds[idx],
        drawId,
        participantName,
      }));

      return res.json({
        drawId,
        groupTitle,
        participantCount: sanitizedNames.length,
        verifiedNoSelfDraw: true,
        shareLinks,
        sealedReveals,
        initialWishlists,
      });
    } catch (error) {
      console.error('[POST /api/draw] Error:', error);
      const message =
        error instanceof Error
          ? error.message
          : 'Ocorreu um erro ao realizar o sorteio. Tente novamente.';
      return res.status(500).json({ error: message });
    }
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Papelzinho de Natal server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
