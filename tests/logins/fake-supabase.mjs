// A stand-in for Supabase's login service, so these tests never touch the real one or send an email.
// It answers in the same shapes. GET /_links shows the links it would have emailed.
import http from "node:http";
import crypto from "node:crypto";

const users = new Map(); // email -> { id, password, confirmed }
const tokens = new Map(); // access token -> email
const links = [];
const send = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(body === undefined ? "" : JSON.stringify(body)); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost:3111");
  let raw = "";
  for await (const c of req) raw += c;
  const b = raw ? JSON.parse(raw) : {};
  const path = url.pathname.replace("/auth/v1", "");
  const to = url.searchParams.get("redirect_to");
  if (path === "/_links") return send(res, 200, links);
  if (path === "/_confirm") { users.get(url.searchParams.get("email")).confirmed = true; res.writeHead(303, { Location: `${to}#access_token=unused&type=signup` }); return res.end(); }
  if (req.headers.apikey !== "sb_publishable_test") return send(res, 401, { message: "Invalid API key" });
  const token = (req.headers.authorization ?? "").replace("Bearer ", "");
  const u = users.get(b.email);
  if (path === "/signup") {
    if (u?.confirmed) return send(res, 200, { id: crypto.randomUUID(), email: b.email, identities: [] }); // hides that the email is taken
    const id = u?.id ?? crypto.randomUUID();
    users.set(b.email, { id, password: u?.password ?? b.password, confirmed: false });
    links.push({ kind: "confirm", email: b.email, url: `http://localhost:3111/_confirm?email=${encodeURIComponent(b.email)}&redirect_to=${encodeURIComponent(to)}` });
    return send(res, 200, { id, email: b.email });
  }
  if (path === "/token") {
    if (!u || u.password !== b.password) return send(res, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
    if (!u.confirmed) return send(res, 400, { code: 400, error_code: "email_not_confirmed", msg: "Email not confirmed" });
    const t = crypto.randomUUID(); tokens.set(t, b.email);
    return send(res, 200, { access_token: t, user: { id: u.id, email: b.email } });
  }
  if (path === "/recover") {
    if (u) { const t = crypto.randomUUID(); tokens.set(t, b.email); links.push({ kind: "reset", email: b.email, url: `${to}#access_token=${t}&type=recovery` }); }
    return send(res, 200, {});
  }
  if (path === "/resend") return send(res, 200, {});
  if (!tokens.has(token)) return send(res, 403, { code: 403, error_code: "bad_jwt", msg: "invalid JWT" });
  if (path === "/user" && req.method === "PUT") { const me = users.get(tokens.get(token)); me.password = b.password; return send(res, 200, { id: me.id, email: tokens.get(token) }); }
  if (path === "/rest/v1/rpc/delete_my_login") { users.delete(tokens.get(token)); tokens.delete(token); return send(res, 204); }
  if (path === "/logout") { tokens.delete(token); return send(res, 204); }
  send(res, 404, {});
}).listen(3111);
