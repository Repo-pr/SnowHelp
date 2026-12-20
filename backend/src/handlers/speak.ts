import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { PollyClient, SynthesizeSpeechCommand } from '@aws-sdk/client-polly';
import { findDistrict } from '../lib/districts';
import { json } from '../lib/http';
import { guideText, verdictText, type SpeechLang } from '../lib/speech';
import { buildStatus } from '../lib/status';
import { loadDistrict } from '../lib/store';
import { isValidSlug, todayIst } from '../lib/time';

/**
 * GET /api/speak?what=guide&id=<topic>&lang=en|hi
 * GET /api/speak?what=verdict&district=<slug>&lang=en|hi
 * Reads a fixed SnowHelp text aloud with Amazon Polly (voice Kajal, neural, bilingual Hindi and
 * Indian English) and returns MP3. Guide audio never changes, so phones may keep it for a week.
 */
const polly = new PollyClient({});

export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const q = event.queryStringParameters ?? {};
  const lang: SpeechLang | null = q.lang === 'hi' ? 'hi' : q.lang === 'en' ? 'en' : null;
  if (!lang) return json(400, { error: 'lang must be en or hi' });

  let text: string | null = null;
  let maxAge = 0;
  if (q.what === 'guide') {
    text = guideText(String(q.id ?? ''), lang);
    if (!text) return json(404, { error: 'Unknown guide topic' });
    maxAge = 7 * 24 * 60 * 60;
  } else if (q.what === 'verdict') {
    const slug = String(q.district ?? '').toLowerCase();
    const d = isValidSlug(slug) ? findDistrict(slug) : undefined;
    if (!d) return json(404, { error: 'Unknown district' });
    const s = buildStatus(d, todayIst(), await loadDistrict(slug));
    text = verdictText(s.district, s.verdict, s.headline, s.demo_data, lang, s.avalanche?.danger_level ?? null);
    maxAge = 300;
  } else {
    return json(400, { error: 'what must be guide or verdict' });
  }

  let bytes: Uint8Array;
  try {
    const out = await polly.send(
      new SynthesizeSpeechCommand({
        Text: text,
        VoiceId: 'Kajal',
        Engine: 'neural',
        LanguageCode: lang === 'hi' ? 'hi-IN' : 'en-IN',
        OutputFormat: 'mp3',
      }),
    );
    if (!out.AudioStream) throw new Error('Polly returned no audio');
    bytes = await out.AudioStream.transformToByteArray();
  } catch (err) {
    console.error('polly failed', err);
    return json(502, { error: 'The voice is not available right now. The same words are on screen.' });
  }
  console.log(JSON.stringify({ msg: 'speak', what: q.what, lang, chars: text.length, bytes: bytes.length }));
  return {
    statusCode: 200,
    isBase64Encoded: true,
    headers: {
      'content-type': 'audio/mpeg',
      'x-content-type-options': 'nosniff',
      'cache-control': `public, max-age=${maxAge}`,
    },
    body: Buffer.from(bytes).toString('base64'),
  };
}
