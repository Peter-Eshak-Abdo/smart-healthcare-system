/**
 * The assistant without internet: the red-flag rules of the server, topics written by hand and the Egyptian medicine
 * list, all from one file (`public/offline/kit.json`, built by `npm run offline:build`). No network, no AI, and the same
 * question always gets the same answer. `mobile-app/lib/core/offline/offline_assistant.dart` is its twin; both are
 * tested against `packages/offline-kit/cases.json`, which holds the server's own answers.
 */
type Text = { ar: string; en: string };
type List = { ar: string[]; en: string[] };

export interface Medicine {
  k: string[];
  en: string;
  ar: string;
  g: string;
  s: string;
  f: string;
  t: number;
  i: number[];
  rx: 0 | 1;
}
export interface Topic {
  id: string;
  specialty: string;
  title: Text;
  words: string[];
  answer: Text;
  steps: List;
  warn: Text;
}
export interface Kit {
  rules: Array<{ id: string; level: 'emergency' | 'urgent'; specialty: string; crisis: boolean; all: string[]; ar: string; en: string }>;
  negated: string;
  asking: string;
  topics: Topic[];
  timings: Text[];
  medicines: Medicine[];
  interactions: Array<{ a: number; b: number; level: string; ar: string; en: string }>;
}

export interface OfflineAnswer {
  kind: 'emergency' | 'urgent' | 'topic' | 'medicine' | 'unknown';
  crisis: boolean;
  /** Ids of the red-flag rules that matched. */
  rules: string[];
  topic: string | null;
  specialty: string | null;
  text: Text;
  steps: List;
  warn: Text | null;
  medicines: Medicine[];
}

export function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/['’‘`]/g, '')
    .replace(/(\p{L})\1{2,}/gu, '$1')
    .replace(/\b(3ndy|3andy|3andi|andi)\b/g, 'عندي')
    .replace(/\b(sadry|sadri|sedry)\b/g, 'صدري')
    .replace(/\b(alam|waga3|wag3)\b/g, 'وجع');
}

const words = (text: string) => normalize(text).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

const UNKNOWN: Text = {
  ar: 'انت من غير إنترنت، فبرد من المعلومات المحفوظة على جهازك ومعنديش إجابة مضبوطة للسؤال ده. جرّب كلمة أبسط زي «صداع» أو اسم دوا، أو اسأل الصيدلي أو دكتورك.',
  en: 'You are offline, so I answer from what is saved on this device, and I have no exact answer to this. Try a simpler word such as “headache” or a medicine name, or ask your pharmacist or doctor.',
};

export class OfflineAssistant {
  private readonly rules: Array<Kit['rules'][number] & { tests: RegExp[] }>;
  private readonly negated: RegExp;
  private readonly asking: RegExp;

  constructor(private readonly kit: Kit) {
    this.rules = kit.rules.map((r) => ({ ...r, tests: r.all.map((source) => new RegExp(source, 'gu')) }));
    this.negated = new RegExp(kit.negated);
    this.asking = new RegExp(kit.asking, 'u');
  }

  redFlags(message: string): Kit['rules'] {
    const parts = normalize(message)
      .split(/[.,،؛;!?؟\n]+|\s(?:بس|لكن|but|however)\s/u)
      .map((c) => c.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    const present = (re: RegExp) =>
      parts.some((part) =>
        [...part.matchAll(re)].some((m) => {
          const before = part.slice(0, m.index);
          return !this.negated.test(before) && !this.asking.test(before);
        }),
      );
    return this.rules.filter((rule) => rule.tests.every(present));
  }

  /** The topic with the most matching words; the earlier topic wins a draw. */
  topic(message: string): Topic | null {
    const text = ` ${words(message)} `;
    const score = (t: Topic) =>
      t.words.reduce((sum, w) => {
        const found = [' ', ' ال', ' بال', ' لل', ' و', ' وال', ' ل', ' ب', ' في '].some((p) => text.includes(`${p}${w} `));
        // Longer phrases say more than single words.
        return sum + (found ? w.split(' ').length * 2 - 1 : 0);
      }, 0);
    let best: Topic | null = null;
    let top = 0;
    for (const t of this.kit.topics) {
      const s = score(t);
      if (s > top) [best, top] = [t, s];
    }
    return best;
  }

  /** One entry per brand name that the message mentions. */
  medicines(message: string): Medicine[] {
    const said = words(message).split(' ');
    const keys = new Set(said.flatMap((w) => [w, w.replace(/^(?:و|ب|ل)?(?:ال)?/, '')]).filter((w) => w.length >= 4));
    const seen = new Set<string>();
    return this.kit.medicines
      .filter((m) => m.k.some((k) => keys.has(k)))
      .sort((a, b) => closeness(b, said) - closeness(a, said))
      .filter((m) => (seen.has(m.k[0]!) ? false : seen.add(m.k[0]!)))
      .slice(0, 3);
  }

  interactions(found: Medicine[]): Kit['interactions'] {
    return this.kit.interactions.filter((x) =>
      found.some((m, at) => found.some((n, other) => at !== other && m.i.includes(x.a) && n.i.includes(x.b))),
    );
  }

  answer(message: string, earlier: string[] = []): OfflineAnswer {
    let hits = this.redFlags(message);
    if (!hits.some((h) => h.level === 'emergency') && earlier.length > 0) {
      const before = earlier.slice(-3).join('\n');
      const together = this.redFlags(`${before}\n${message}`);
      const raised = this.redFlags(before).some((h) => h.level === 'emergency');
      if (together.some((h) => h.level === 'emergency') && !raised) hits = together;
    }
    const flag = hits.find((h) => h.level === 'emergency') ?? hits[0];
    const topic = this.topic(message);
    const medicines = this.medicines(message);
    const base = { crisis: hits.some((h) => h.crisis), rules: hits.map((h) => h.id), topic: topic?.id ?? null, medicines };
    if (flag) {
      return { ...base, kind: flag.level, specialty: flag.specialty, text: { ar: flag.ar, en: flag.en }, steps: { ar: [], en: [] }, warn: null };
    }
    const clash = this.interactions(medicines)[0];
    const facts = medicines.map((m) => this.describe(m));
    const text = (l: 'ar' | 'en') =>
      [...(clash ? [clash[l]] : []), ...facts.map((f) => f[l]), ...(topic ? [topic.answer[l]] : [])].join('\n\n');
    if (topic || medicines.length > 0) {
      return {
        ...base,
        kind: topic ? 'topic' : 'medicine',
        specialty: topic?.specialty ?? 'pharmacy',
        text: { ar: text('ar'), en: text('en') },
        steps: topic?.steps ?? { ar: [], en: [] },
        warn: topic?.warn ?? null,
      };
    }
    return { ...base, kind: 'unknown', specialty: null, text: UNKNOWN, steps: { ar: [], en: [] }, warn: null };
  }

  private describe(m: Medicine): Text {
    const when = this.kit.timings[m.t]!;
    const strength = m.s ? ` ${m.s}` : '';
    return {
      ar: `${m.ar || m.en}${strength}: المادة الفعالة ${m.g}. ميعاده: ${when.ar}. ${m.rx ? 'بيتصرف بروشتة.' : ''} الجرعة يحددها الدكتور أو الصيدلي.`.replace(/\s+/g, ' '),
      en: `${m.en}${strength}: contains ${m.g}. When: ${when.en}. ${m.rx ? 'Needs a prescription.' : ''} Your doctor or pharmacist sets the dose.`.replace(/\s+/g, ' '),
    };
  }
}

function closeness(m: Medicine, said: string[]): number {
  const name = `${words(m.en)} ${words(m.ar)}`.split(' ');
  return said.filter((w) => name.includes(w)).length;
}

let loading: Promise<OfflineAssistant> | null = null;

/** The service worker keeps the file, so this works with no connection too. */
export function loadAssistant(): Promise<OfflineAssistant> {
  loading ??= fetch('/offline/kit.json')
    .then((res) => {
      if (!res.ok) throw new Error(`kit_${res.status}`);
      return res.json() as Promise<Kit>;
    })
    .then((kit) => new OfflineAssistant(kit))
    .catch((err: unknown) => {
      loading = null;
      throw err;
    });
  return loading;
}
