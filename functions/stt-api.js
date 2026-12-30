// 받아쓰기 시험용: 녹음을 받아 Cloudflare의 Whisper로 글로 바꿔요. (Pages 설정에 Workers AI 바인딩 'AI' 필요)
const MAX = 2 * 1024 * 1024; // 30초 녹음이면 충분한 크기
const say = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  if (request.headers.get('origin') !== new URL(request.url).origin) return say({ error: '이 앱에서만 쓸 수 있어요.' }, 403);
  if (!env.AI) return say({ error: 'Cloudflare에 AI 연결(바인딩)이 아직 없어요.' }, 500);
  if (+(request.headers.get('content-length') || 0) > MAX) return say({ error: '녹음이 너무 길어요.' }, 413);
  const b = new Uint8Array(await request.arrayBuffer());
  if (!b.length || b.length > MAX) return say({ error: '녹음이 비었거나 너무 길어요.' }, 400);
  let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  try {
    const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: btoa(s), language: 'ko', vad_filter: true });
    return say({ text: (r.text || '').trim() });
  } catch (e) { return say({ error: '받아쓰기 실패: ' + String(e && e.message || e).slice(0, 200) }, 502); }
}
