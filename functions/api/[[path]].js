// Cloudflare Pages Function. Datos en KV (binding "LG"); clave de admin en la variable ADMIN_PASSWORD.
const PUBLIC_READ = ["config", "availability"];   // lo ven todos
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const okPath = p => /^(config|availability|bookings)\/[a-z0-9-]{1,40}$/.test(p);

function same(a, b) { // comparación sin cortar temprano
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function isAdmin(req, env) {
  const t = req.headers.get("x-admin") || "";
  return !!env.ADMIN_PASSWORD && same(t, env.ADMIN_PASSWORD);
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const route = url.pathname.replace(/^\/api\/?/, "");
  const admin = isAdmin(request, env);

  if (route === "login" && request.method === "POST") return admin ? json({ ok: true }) : json({ error: "clave incorrecta" }, 401);

  if (route === "doc" && request.method === "GET") {
    const path = url.searchParams.get("path") || "";
    if (!okPath(path)) return json({ error: "ruta" }, 400);
    if (!PUBLIC_READ.includes(path.split("/")[0]) && !admin) return json({ error: "no autorizado" }, 401);
    const v = await env.LG.get("d:" + path);
    return json({ exists: v !== null, data: v ? JSON.parse(v) : null });
  }

  if (route === "col" && request.method === "GET") {
    const c = url.searchParams.get("c") || "";
    if (!["config", "availability", "bookings"].includes(c)) return json({ error: "ruta" }, 400);
    if (!PUBLIC_READ.includes(c) && !admin) return json({ error: "no autorizado" }, 401);
    const list = await env.LG.list({ prefix: "d:" + c + "/" });
    const docs = await Promise.all(list.keys.map(async k => ({ id: k.name.split("/").pop(), data: JSON.parse((await env.LG.get(k.name)) || "null") })));
    return json({ docs });
  }

  if (route === "doc" && request.method === "PUT") {
    if (!admin) return json({ error: "no autorizado" }, 401);
    const path = url.searchParams.get("path") || "";
    if (!okPath(path)) return json({ error: "ruta" }, 400);
    const body = await request.text();
    if (body.length > 50000) return json({ error: "muy grande" }, 413);
    try { JSON.parse(body); } catch (e) { return json({ error: "json" }, 400); }
    await env.LG.put("d:" + path, body);
    return json({ ok: true });
  }
  return json({ error: "no existe" }, 404);
}
