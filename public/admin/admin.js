/**
 * Branded login for Sveltia CMS.
 * Password sign-in talks to the Cloudflare Worker, which returns a GitHub
 * token held as a Worker secret. The password itself never goes to GitHub.
 */
const AUTH_BASE = "https://crf-cms-auth.crfamazinggroup.workers.dev";
const USER_KEY = "sveltia-cms.user";

function hasSession() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    return Boolean(data && data.token && data.backendName);
  } catch {
    return false;
  }
}

function storeSession(token) {
  const existing = (() => {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || "{}");
    } catch {
      return {};
    }
  })();
  localStorage.setItem(
    USER_KEY,
    JSON.stringify({
      ...existing,
      backendName: "github",
      token,
    }),
  );
}

function loadCms() {
  document.body.classList.add("cms-on");
  const gate = document.getElementById("login-gate");
  if (gate) gate.remove();
  const s = document.createElement("script");
  s.type = "module";
  s.src = "https://unpkg.com/@sveltia/cms@0.272.0/dist/sveltia-cms.js";
  document.body.appendChild(s);
}

function showError(msg) {
  const el = document.getElementById("login-error");
  if (!el) return;
  el.hidden = !msg;
  el.textContent = msg || "";
}

async function loginWithPassword(username, password) {
  const res = await fetch(`${AUTH_BASE}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ username, password }),
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok || !body?.token) {
    const err = body?.error || (res.status === 429
      ? "Too many attempts. Please wait and try again."
      : "Could not sign in. Check the username and password.");
    throw new Error(err);
  }
  return body.token;
}

function githubPopup() {
  const url = `${AUTH_BASE}/auth?${new URLSearchParams({
    provider: "github",
    site_id: location.hostname,
    scope: "repo",
  })}`;
  const popup = window.open(url, "crf-cms-auth", "width=600,height=720");
  if (!popup) throw new Error("Please allow pop-ups to sign in with GitHub.");

  return new Promise((resolve, reject) => {
    const timer = setInterval(() => {
      if (popup.closed) {
        cleanup();
        reject(new Error("GitHub sign-in was closed before it finished."));
      }
    }, 500);

    const onMessage = (event) => {
      if (event.origin !== new URL(AUTH_BASE).origin) return;
      if (typeof event.data !== "string") return;
      if (event.data === "authorizing:github") {
        popup.postMessage("authorizing:github", event.origin);
        return;
      }
      const match = event.data.match(/^authorization:github:(success|error):(?<result>.+)$/);
      if (!match) return;
      cleanup();
      try {
        popup.close();
      } catch {}
      const payload = JSON.parse(match.groups.result);
      if (match[1] === "error" || payload.error) {
        reject(new Error(payload.error || "GitHub sign-in failed."));
        return;
      }
      if (!payload.token) {
        reject(new Error("GitHub sign-in did not return a token."));
        return;
      }
      resolve(payload.token);
    };

    function cleanup() {
      clearInterval(timer);
      window.removeEventListener("message", onMessage);
    }

    window.addEventListener("message", onMessage);
  });
}

if (hasSession()) {
  loadCms();
} else {
  const form = document.getElementById("password-form");
  const githubBtn = document.getElementById("github-btn");

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError("");
    const btn = form.querySelector('button[type="submit"]');
    const username = form.username.value.trim();
    const password = form.password.value;
    if (btn) btn.disabled = true;
    try {
      const token = await loginWithPassword(username, password);
      storeSession(token);
      loadCms();
    } catch (err) {
      showError(err.message || "Could not sign in.");
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  githubBtn?.addEventListener("click", async () => {
    showError("");
    githubBtn.disabled = true;
    try {
      const token = await githubPopup();
      storeSession(token);
      loadCms();
    } catch (err) {
      showError(err.message || "GitHub sign-in is not available yet.");
    } finally {
      githubBtn.disabled = false;
    }
  });
}
