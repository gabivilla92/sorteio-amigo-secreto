import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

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

interface GeneratedMessage {
  index: number;
  message: string;
}

async function generateChristmasMessages(
  groupTitle: string,
  pairs: Array<{ index: number; giverName: string; receiverName: string }>,
): Promise<Map<number, string>> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('Chave da API Gemini não configurada no servidor.');
  }

  const promptLines = pairs.map(
    (p) => `${p.index}. Quem abre o bilhete: "${p.giverName}" | Pessoa sorteada: "${p.receiverName}"`,
  );

  const systemInstruction =
    'Você é um calígrafo caloroso e criativo escrevendo bilhetinhos artesanais de Amigo Secreto de Natal em português brasileiro. ' +
    'Para cada par informado, escreva uma mensagem natalina ÚNICA, acolhedora, leve e espirituosa (entre 18 e 38 palavras, sem emojis exagerados — no máximo nenhum ou 1 bem discreto — e sem revelar o nome de outras pessoas do grupo). ' +
    'Mencione o clima de Natal e celebre de forma carinhosa o momento de presentear a pessoa sorteada. Cada mensagem deve soar diferente das demais.';

  const userPrompt =
    `Grupo de Amigo Secreto: "${groupTitle}".\n` +
    'Escreva uma mensagem personalizada para cada bilhete abaixo, retornando estritamente um array JSON com { index, message }:\n' +
    promptLines.join('\n');

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: userPrompt,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                index: { type: 'integer', description: 'Índice numérico do bilhete informado.' },
                message: {
                  type: 'string',
                  description: 'Mensagem natalina única em português brasileiro (até 320 caracteres).',
                },
              },
              required: ['index', 'message'],
            },
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('A IA não retornou mensagens para os bilhetes.');
      }

      const parsed = JSON.parse(rawText) as GeneratedMessage[];
      if (!Array.isArray(parsed)) {
        throw new Error('Formato de resposta inválido recebido da IA.');
      }

      const messageMap = new Map<number, string>();
      for (const item of parsed) {
        if (typeof item?.index === 'number' && typeof item?.message === 'string' && item.message.trim()) {
          messageMap.set(item.index, item.message.trim().slice(0, 480));
        }
      }

      if (messageMap.size < pairs.length) {
        throw new Error('A IA retornou menos mensagens do que participantes.');
      }

      return messageMap;
    } catch (err) {
      lastError = err;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Não foi possível gerar as mensagens natalinas.');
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

      const pairsForAI = sanitizedNames.map((giverName, idx) => ({
        index: idx,
        giverName,
        receiverName: sanitizedNames[receiverIndices[idx]],
      }));

      // 3. Generate unique handcrafted Christmas messages via Gemini Interactions API
      const aiMessages = await generateChristmasMessages(groupTitle, pairsForAI);

      // 4. Construct sealed payloads (client persists directly to Firestore and discards pairings immediately)
      const shareLinks = sanitizedNames.map((name, idx) => ({
        name,
        token: revealTokens[idx],
      }));

      const sealedReveals = sanitizedNames.map((giverName, idx) => {
        const recIdx = receiverIndices[idx];
        const receiverName = sanitizedNames[recIdx];
        const message = aiMessages.get(idx);
        if (!message) {
          throw new Error('Mensagem natalina ausente para um dos bilhetes.');
        }
        return {
          token: revealTokens[idx],
          drawId,
          groupTitle,
          giverName,
          receiverName,
          aiMessage: message,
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
          : 'Ocorreu um erro ao gerar o sorteio com a IA. Tente novamente.';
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
