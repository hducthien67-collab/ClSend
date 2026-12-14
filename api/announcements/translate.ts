import { GoogleGenAI, Type } from '@google/genai';

const ANNOUNCEMENT_LANG_NAMES: Record<string, string> = {
  vi: 'Vietnamese',
  en: 'English',
  'zh-CN': 'Simplified Chinese',
  'zh-TW': 'Traditional Chinese',
  ja: 'Japanese',
  ko: 'Korean',
  fr: 'French',
  de: 'German',
  es: 'Spanish',
  pt: 'Portuguese',
  ru: 'Russian',
  ar: 'Arabic',
  hi: 'Hindi',
  id: 'Indonesian',
  th: 'Thai',
  it: 'Italian',
  nl: 'Dutch',
  tr: 'Turkish',
  pl: 'Polish',
  uk: 'Ukrainian',
  fa: 'Persian (Farsi)',
  he: 'Hebrew',
  ur: 'Urdu',
  bn: 'Bengali',
  ms: 'Malay',
  fil: 'Filipino (Tagalog)',
  sw: 'Swahili',
  el: 'Greek',
  cs: 'Czech',
  sv: 'Swedish',
  da: 'Danish',
  no: 'Norwegian',
  fi: 'Finnish',
};

function toGoogleTranslateCode(lang: string): string {
  if (lang === 'fil') return 'tl';
  if (lang === 'he') return 'iw';
  return lang;
}

async function translateViaGoogleCloudApi(text: string, targetLang: string, apiKey: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          q: text,
          target: toGoogleTranslateCode(targetLang),
          format: 'text',
        }),
      }
    );
    if (!res.ok) return null;
    const data: any = await res.json();
    const translated = data?.data?.translations?.[0]?.translatedText;
    return typeof translated === 'string' && translated.trim() ? translated.trim() : null;
  } catch {
    return null;
  }
}

async function translateViaGoogleGtx(text: string, targetLang: string): Promise<string | null> {
  try {
    const tl = encodeURIComponent(toGoogleTranslateCode(targetLang));
    const q = encodeURIComponent(text);
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${tl}&dt=t&q=${q}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0',
      },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
    const translated = data[0]
      .map((seg: unknown) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('')
      .trim();
    return translated || null;
  } catch {
    return null;
  }
}

async function translateSingleItem(cleanText: string, requestedLangs: string[]): Promise<Record<string, string>> {
  const resultMap: Record<string, string> = {};
  if (!cleanText || requestedLangs.length === 0) return resultMap;

  const cloudTranslateKey = process.env.GOOGLE_TRANSLATE_API_KEY;
  const geminiTranslateKey = process.env.TRANSLATE_GEMINI_API_KEY || process.env.GEMINI_API_KEY;

  // 1. Fast zero-token primary path: Official Google Cloud Translation API (if configured) or fast GTX
  const CONCURRENCY = 10;
  for (let i = 0; i < requestedLangs.length; i += CONCURRENCY) {
    const batch = requestedLangs.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (lang) => {
        let tr: string | null = null;
        if (cloudTranslateKey) {
          tr = await translateViaGoogleCloudApi(cleanText, lang, cloudTranslateKey);
        }
        if (!tr) {
          tr = await translateViaGoogleGtx(cleanText, lang);
        }
        if (tr) {
          resultMap[lang] = tr;
        }
      })
    );
  }

  // 2. Fallback only for any missing languages using dedicated TRANSLATE_GEMINI_API_KEY (or GEMINI_API_KEY) + fastest lite model
  const stillMissing = requestedLangs.filter((lang) => !resultMap[lang]);
  if (stillMissing.length > 0 && geminiTranslateKey) {
    try {
      const ai = new GoogleGenAI({
        apiKey: geminiTranslateKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const CHUNK_SIZE = 11;
      const chunks: string[][] = [];
      for (let i = 0; i < stillMissing.length; i += CHUNK_SIZE) {
        chunks.push(stillMissing.slice(i, i + CHUNK_SIZE));
      }

      await Promise.all(
        chunks.map(async (chunkLangs) => {
          const langSpec = chunkLangs
            .map((code) => `- "${code}": ${ANNOUNCEMENT_LANG_NAMES[code]}`)
            .join('\n');

          const prompt = `Translate the message accurately and naturally into each target language code. Keep URLs, brand names ("ClSend"), emojis, markdown, and version numbers intact. If already in that language, return unchanged.\n\nTargets:\n${langSpec}\n\nText:\n"""\n${cleanText}\n"""`;

          try {
            const response = await ai.models.generateContent({
              model: 'gemini-3.1-flash-lite',
              contents: prompt,
              config: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    translations: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          lang: { type: Type.STRING },
                          text: { type: Type.STRING },
                        },
                        required: ['lang', 'text'],
                      },
                    },
                  },
                  required: ['translations'],
                },
              },
            });

            const rawJson = response?.text;
            if (!rawJson) return;
            const parsed = JSON.parse(rawJson);
            const items = Array.isArray(parsed?.translations) ? parsed.translations : [];
            for (const item of items) {
              const langCode = String(item?.lang || '').trim();
              const translated = String(item?.text || '').trim();
              if (langCode && translated && chunkLangs.includes(langCode)) {
                resultMap[langCode] = translated;
              }
            }
          } catch (chunkErr) {
            console.warn('Vercel announcement Gemini fallback error:', chunkErr);
          }
        })
      );
    } catch (aiErr) {
      console.warn('Vercel Gemini translation error:', aiErr);
    }
  }

  return resultMap;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});

    // Batch multi-message mode for instant language switch across visible messages
    if (Array.isArray(body.items) && body.items.length > 0) {
      const batchItems = body.items.slice(0, 40);
      const results = await Promise.all(
        batchItems.map(async (item: any) => {
          const cleanText = String(item?.text || '').trim();
          const requestedLangs: string[] =
            Array.isArray(item?.targetLangs) && item.targetLangs.length > 0
              ? Array.from(
                  new Set(
                    item.targetLangs
                      .map((l: unknown) => String(l || '').trim())
                      .filter((l: string) => Boolean(ANNOUNCEMENT_LANG_NAMES[l]))
                  )
                )
              : Object.keys(ANNOUNCEMENT_LANG_NAMES);
          return translateSingleItem(cleanText, requestedLangs);
        })
      );
      return res.status(200).json({
        success: true,
        results,
      });
    }

    const cleanText = String(body.text || '').trim();
    if (!cleanText) {
      return res.status(200).json({ success: true, translations: {} });
    }

    const requestedLangs: string[] =
      Array.isArray(body.targetLangs) && body.targetLangs.length > 0
        ? Array.from(
            new Set(
              body.targetLangs
                .map((l: unknown) => String(l || '').trim())
                .filter((l: string) => Boolean(ANNOUNCEMENT_LANG_NAMES[l]))
            )
          )
        : Object.keys(ANNOUNCEMENT_LANG_NAMES);

    if (requestedLangs.length === 0) {
      return res.status(200).json({ success: true, translations: {} });
    }

    const resultMap = await translateSingleItem(cleanText, requestedLangs);

    return res.status(200).json({
      success: Object.keys(resultMap).length > 0,
      translations: resultMap,
    });
  } catch (err: any) {
    console.warn('Vercel announcement translate error:', err);
    return res.status(500).json({
      success: false,
      translations: {},
      error: err?.message || 'Không thể dịch thông báo.',
    });
  }
}
