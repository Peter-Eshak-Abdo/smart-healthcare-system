import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { loadEnv } from '../../config/env.js';
import { HybridRagKnowledgeBase } from './retriever.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(__dirname, '../datasets/rag-embeddings.json');

function loadExistingEmbeddings(): Record<string, number[]> {
  if (!fs.existsSync(OUT_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(OUT_PATH, 'utf8')) as Record<string, number[]>;
  } catch {
    return {};
  }
}

async function main(): Promise<void> {
  const env = loadEnv();
  const kb = new HybridRagKnowledgeBase();
  const apiKey = env.GEMINI_API_KEY;
  const includeAll = process.argv.includes('--all');
  const maxArg = process.argv.find((a) => a.startsWith('--max='));
  const maxNew = Number(maxArg?.slice(6) ?? (includeAll ? kb.documents.length : 80));

  process.stdout.write(
    `Loaded BM25 hybrid index: ${kb.drugs.length} drugs, ${kb.ddiRules.length} DDI rules, ${kb.triageEntries.length} triage entries (${kb.documents.length} total docs).\n`,
  );

  if (!apiKey) {
    process.stdout.write(
      'GEMINI_API_KEY not set — skipping remote vector generation; BM25 hybrid index remains active.\n',
    );
    return;
  }

  const embeddings = loadExistingEmbeddings();
  // Prioritize core curated drugs, DDI rules, and triage entries so Gemini Free Tier (100 req/min) is respected.
  const priorityDocs = includeAll
    ? kb.documents
    : kb.documents.filter((d) => d.kind !== 'drug' || !d.id.startsWith('drug-eg-'));

  const missing = priorityDocs.filter((d) => !embeddings[d.id]).slice(0, maxNew);
  if (missing.length === 0) {
    process.stdout.write(
      `All ${priorityDocs.length} priority documents already have cached embeddings (${Object.keys(embeddings).length} total). BM25 covers all ${kb.documents.length} docs.\n`,
    );
    return;
  }

  const ai = new GoogleGenAI({ apiKey });
  let added = 0;
  let rateLimited = false;

  for (const doc of missing) {
    try {
      const res = await ai.models.embedContent({
        model: env.GEMINI_EMBEDDING_MODEL,
        contents: `${doc.title}\n${doc.text}`.slice(0, 2000),
      });
      const vec = res.embeddings?.[0]?.values;
      if (vec && vec.length > 0) {
        embeddings[doc.id] = vec;
        added += 1;
      }
    } catch (err) {
      const msg = String(err);
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        rateLimited = true;
        process.stdout.write(
          `Gemini free-tier embedding rate limit hit after adding ${added} vectors — saving progress; BM25 hybrid index remains active for all ${kb.documents.length} docs.\n`,
        );
        break;
      }
      throw err;
    }
  }

  if (added > 0) {
    fs.writeFileSync(OUT_PATH, JSON.stringify(embeddings), 'utf8');
  }
  process.stdout.write(
    `RAG index ready: ${Object.keys(embeddings).length} vector embeddings cached (+${added} new${rateLimited ? ', paused at quota' : ''}), ${kb.documents.length} BM25 docs active -> ${OUT_PATH}\n`,
  );
}

main().catch((err) => {
  process.stderr.write(`ai:index failed: ${String(err)}\n`);
  process.exit(1);
});
