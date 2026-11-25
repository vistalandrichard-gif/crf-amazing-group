/**
 * Auth backend for the CRF Amazing Group Sveltia CMS editor.
 * Password sign-in and GitHub OAuth both return a token to the admin page
 * using the standard CMS postMessage handshake. Secrets stay in env bindings.
 */

const FAIL_LIMIT = 5;
const WINDOW_MS = 15 * 60 * 1000;
const attempts = new Map();

function allowedList(value) {
  return String(value || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function originAllowed(origin, env) {
  if (!origin) return false;
  return allowedList(env.ALLOWED_ORIGINS).includes(origin);
}

function domainAllowed(hostname, env) {
  if (!hostname) return false;
  const list = allowedList(env.ALLOWED_DOMAINS);
  return list.includes(hostname);
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const headers = {
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  if (originAllowed(origin, env)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "POST, GET, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, Accept";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return headers;
}

function json(request, env, body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(request, env),
      ...extra,
    },
  });
}

function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function clientIp(request) {
  return request.headers.get("CF-Connecting-IP") || "unknown";
}

function pruneAttempts(now) {
  for (const [k, v] of attempts) {
    if (now - v.start > WINDOW_MS) attempts.delete(k);
  }
}

function rateState(ip) {
  const now = Date.now();
  pruneAttempts(now);
  const rec = attempts.get(ip) || { start: now, fails: 0, lockedUntil: 0 };
  return { now, rec };
}

function isLocked(ip) {
  const { now, rec } = rateState(ip);
  return rec.lockedUntil && now < rec.lockedUntil;
}

function recordFailure(ip) {
  const { now, rec } = rateState(ip);
  if (!rec.start || now - rec.start > WINDOW_MS) {
    rec.start = now;
    rec.fails = 0;
  }
  rec.fails += 1;
  if (rec.fails >= FAIL_LIMIT) rec.lockedUntil = now + WINDOW_MS;
  attempts.set(ip, rec);
  return rec;
}

function recordSuccess(ip) {
  attempts.delete(ip);
}

function timingSafeEqualBytes(a, b) {
  if (a.byteLength !== b.byteLength) return false;
  const av = new Uint8Array(a);
  const bv = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < av.length; i += 1) diff |= av[i] ^ bv[i];
  return diff === 0;
}

function hexToBytes(hex) {
  const clean = String(hex || "");
  if (clean.length % 2 !== 0) return new Uint8Array();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function pbkdf2(password, saltBytes, iterations) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations },
    key,
    256,
  );
  return new Uint8Array(bits);
}

async function verifyPassword(password, stored) {
  if (!stored || !password) return false;
  const parts = String(stored).split("$");
  if (parts.length === 4 && parts[0] === "pbkdf2-sha256") {
    const iterations = Number(parts[1]);
    const salt = hexToBytes(parts[2]);
    const expected = hexToBytes(parts[3]);
    if (!iterations || !salt.byteLength || !expected.byteLength) return false;
    const actual = await pbkdf2(password, salt, iterations);
    return timingSafeEqualBytes(actual, expected);
  }
  // Fallback: secret is the raw password (not preferred).
  const a = new TextEncoder().encode(password);
  const b = new TextEncoder().encode(String(stored));
  return timingSafeEqualBytes(a, b);
}

async function verifyUser(username, expected) {
  if (!expected || !username) return false;
  const a = new TextEncoder().encode(username);
  const b = new TextEncoder().encode(expected);
  return timingSafeEqualBytes(a, b);
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function layout(title, inner) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root { --navy:#002868; --ivory:#f5f2ea; --gold:#d9a91d; --muted:#4a5248; }
    body { margin:0; font-family:"Segoe UI", system-ui, sans-serif; background:#00143f; color:#12161c; }
    .card { max-width:28rem; margin:8vh auto; background:var(--ivory); border:1px solid var(--gold); padding:1.4rem; }
    h1 { font-size:1.5rem; color:var(--navy); margin:0 0 .6rem; }
    p, label { color:var(--muted); }
    label { display:block; font-weight:700; color:var(--navy); margin:.7rem 0 .25rem; }
    input { width:100%; box-sizing:border-box; font:inherit; padding:.5rem .6rem; border:1px solid var(--navy); }
    button { font:inherit; font-weight:700; width:100%; margin-top:.9rem; padding:.65rem; border:1px solid var(--navy); background:var(--navy); color:var(--ivory); cursor:pointer; }
    button.line { background:transparent; color:var(--navy); }
    .or { text-align:center; margin:.8rem 0; color:var(--muted); }
    .err { color:#8b1e1e; }
  </style>
</head>
<body>
  <div class="card">${inner}</div>
</body>
</html>`;
}

function handshakePage({ token, error, provider = "github" }) {
  const payload = error
    ? { provider, error }
    : { provider, token };
  const status = error ? "error" : "success";
  const message = `authorization:${provider}:${status}:${JSON.stringify(payload)}`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Signing in…</title>
</head>
<body>
  <p>You can close this window if it does not close itself.</p>
  <script>
    (function () {
      var msg = ${JSON.stringify(message)};
      var handshake = ${JSON.stringify("authorizing:" + provider)};
      var opener = window.opener;
      if (!opener) {
        document.body.textContent = ${error ? JSON.stringify("Sign-in failed: " + error) : JSON.stringify("Signed in. You can close this window.")};
        return;
      }
      function send() {
        opener.postMessage(msg, "*");
        setTimeout(function () { window.close(); }, 300);
      }
      window.addEventListener("message", function (e) {
        if (e.data === handshake) send();
      });
      opener.postMessage(handshake, "*");
      // Also send the result after a short wait in case the opener already listened.
      setTimeout(send, 600);
    })();
  </script>
</body>
</html>`;
}

async function hmacSign(secret, data) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret || "missing-session-secret"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmacVerify(secret, data, sig) {
  const expected = await hmacSign(secret, data);
  return timingSafeEqualBytes(hexToBytes(expected), hexToBytes(sig || ""));
}

function authForm({ error, githubReady }) {
  const err = error ? `<p class="err">${escapeHtml(error)}</p>` : "";
  const gh = githubReady
    ? `<form method="get" action="/auth/github"><button type="submit">Sign in with GitHub</button></form>`
    : `<p>GitHub sign-in is not configured yet. Richard needs to register an OAuth App and add the client secrets to this Worker.</p>`;
  return layout(
    "Site editor",
    `
    <h1>Site editor</h1>
    <p>Sign in to edit news, handover releases, and the team list.</p>
    ${err}
    <form method="post" action="/login">
      <input type="hidden" name="mode" value="form" />
      <label for="username">Username</label>
      <input id="username" name="username" required autocomplete="username" />
      <label for="password">Password</label>
      <input id="password" name="password" type="password" required autocomplete="current-password" />
      <button type="submit">Sign in</button>
    </form>
    <div class="or">or</div>
    ${gh}
  `,
  );
}

async function handleLogin(request, env) {
  const ip = clientIp(request);
  if (isLocked(ip)) {
    if ((request.headers.get("Accept") || "").includes("text/html") && !(request.headers.get("Content-Type") || "").includes("application/json")) {
      return html(authForm({ error: "Too many attempts. Please wait 15 minutes and try again.", githubReady: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) }), 429);
    }
    return json(request, env, { error: "Too many attempts. Please wait 15 minutes and try again." }, 429);
  }

  const type = request.headers.get("Content-Type") || "";
  let username = "";
  let password = "";
  let formMode = false;
  try {
    if (type.includes("application/json")) {
      const body = await request.json();
      username = String(body.username || "").trim();
      password = String(body.password || "");
    } else {
      const fd = await request.formData();
      username = String(fd.get("username") || "").trim();
      password = String(fd.get("password") || "");
      formMode = true;
    }
  } catch {
    return json(request, env, { error: "Invalid request." }, 400);
  }

  const userOk = await verifyUser(username, env.EDITOR_USER);
  const passOk = await verifyPassword(password, env.EDITOR_PASS_HASH || env.EDITOR_PASS);
  if (!userOk || !passOk) {
    recordFailure(ip);
    const locked = isLocked(ip);
    const error = locked
      ? "Too many attempts. Please wait 15 minutes and try again."
      : "Could not sign in. Check the username and password.";
    if (formMode) {
      return html(authForm({ error, githubReady: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) }), locked ? 429 : 401);
    }
    return json(request, env, { error }, locked ? 429 : 401);
  }

  if (!env.GITHUB_TOKEN) {
    const error = "The username and password are correct, but the editor is not fully connected yet. Richard still needs to add a GitHub token as a Worker secret so saves can be written to the repository.";
    if (formMode) {
      return html(authForm({ error, githubReady: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) }), 503);
    }
    return json(request, env, { error }, 503);
  }

  recordSuccess(ip);
  if (formMode) return html(handshakePage({ token: env.GITHUB_TOKEN }));
  return json(request, env, { token: env.GITHUB_TOKEN, expires_in: 8 * 60 * 60 });
}

async function startGithub(request, env) {
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    return html(
      authForm({
        error: "GitHub sign-in is not configured yet. Register an OAuth App with callback URL " + new URL("/callback", request.url).href + " and add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET as Worker secrets.",
        githubReady: false,
      }),
      503,
    );
  }
  const url = new URL(request.url);
  const siteId = url.searchParams.get("site_id") || "";
  if (siteId && !domainAllowed(siteId, env)) {
    return html(layout("Not allowed", `<h1>Not allowed</h1><p>This site is not on the allow list.</p>`), 403);
  }
  const statePayload = JSON.stringify({
    n: crypto.randomUUID(),
    site: siteId,
    ts: Date.now(),
  });
  const sig = await hmacSign(env.SESSION_SECRET, statePayload);
  const state = btoa(statePayload) + "." + sig;
  const redirect = new URL("https://github.com/login/oauth/authorize");
  redirect.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
  redirect.searchParams.set("redirect_uri", new URL("/callback", request.url).href);
  redirect.searchParams.set("scope", "repo");
  redirect.searchParams.set("state", state);
  return Response.redirect(redirect.toString(), 302);
}

async function handleCallback(request, env) {
  const url = new URL(request.url);
  const err = url.searchParams.get("error_description") || url.searchParams.get("error");
  if (err) return html(handshakePage({ error: err }));
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const [payloadB64, sig] = state.split(".");
  let payload = "";
  try {
    payload = atob(payloadB64 || "");
  } catch {
    payload = "";
  }
  const ok = payload && sig && (await hmacVerify(env.SESSION_SECRET, payload, sig));
  if (!ok || !code) return html(handshakePage({ error: "The sign-in state was invalid. Please try again." }));

  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: new URL("/callback", request.url).href,
    }),
  });
  let data = {};
  try {
    data = await tokenRes.json();
  } catch {
    data = {};
  }
  if (!data.access_token) {
    return html(handshakePage({ error: data.error_description || "GitHub did not return an access token." }));
  }
  return html(handshakePage({ token: data.access_token }));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    if (url.pathname === "/" && (request.method === "GET" || request.method === "HEAD")) {
      return json(request, env, {
        service: "crf-cms-auth",
        ok: true,
        passwordConfigured: Boolean(env.EDITOR_USER && (env.EDITOR_PASS_HASH || env.EDITOR_PASS)),
        githubTokenConfigured: Boolean(env.GITHUB_TOKEN),
        passwordLogin: Boolean(env.EDITOR_USER && (env.EDITOR_PASS_HASH || env.EDITOR_PASS) && env.GITHUB_TOKEN),
        githubLogin: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
      });
    }

    if ((url.pathname === "/auth" || url.pathname === "/auth/") && request.method === "GET") {
      if (url.searchParams.get("provider") === "github") {
        return startGithub(request, env);
      }
      return html(
        authForm({
          githubReady: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
        }),
      );
    }

    if (url.pathname === "/auth/github" && request.method === "GET") {
      return startGithub(request, env);
    }

    if (url.pathname === "/callback" && request.method === "GET") {
      return handleCallback(request, env);
    }

    if (url.pathname === "/login" && request.method === "POST") {
      return handleLogin(request, env);
    }

    return json(request, env, { error: "Not found" }, 404);
  },
};
