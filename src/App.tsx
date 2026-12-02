// Exemple : api/verify-code.ts (Serverless / Edge)
export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await req.json();
    const rawCode = typeof body?.code === 'string' ? body.code.trim().toUpperCase() : '';

    if (!rawCode || rawCode.length > 64) {
      return new Response(JSON.stringify({ valid: false, modules: [] }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Variable d'environnement côté serveur :
    // {"PACK-COMPLET-2026":[1,2,3,4,5,6,7],"ASTRO-MOD1":[1]}
    const rawMap = process.env.ASTROBERB_ACCESS_CODES_JSON || '{}';
    const codeMap = JSON.parse(rawMap) as Record<string, number[]>;

    const matchedModules = Array.isArray(codeMap[rawCode])
      ? codeMap[rawCode].filter((m) => Number.isInteger(m) && m >= 1 && m <= 7)
      : [];

    if (matchedModules.length === 0) {
      return new Response(JSON.stringify({ valid: false, modules: [] }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ valid: true, modules: matchedModules }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response(JSON.stringify({ error: 'Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
