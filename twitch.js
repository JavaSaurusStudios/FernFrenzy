const twitchRanking = (() => {
  const config = window.javaSaurusLeaderboardConfig;
  const url = config?.rankedApi?.replace(/\/$/, "");
  if (!url && !config?.twitchLogin) return null;

  const client = "3lmubvz87z9idr4tvhycl9kxge1j7u";
  const redirect = "https://javasaurus.dev/FernFrenzy/";
  const key = "fern-frenzy-twitch";
  const status = document.getElementById("twitch-status");
  const start = document.getElementById("start");
  let identity;

  status.hidden = false;
  function show(message) {
    status.textContent = message;
  }

  function signedOut(message = "Sign in to post runs automatically under your Twitch username.") {
    identity = null;
    sessionStorage.removeItem(key + "-token");
    start.textContent = "Sign in with Twitch";
    show(message);
  }

  async function api(path, method, body, token) {
    const response = await fetch(url + path, {
      method,
      headers: { Authorization: "Bearer " + token, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 401) throw new Error("expired");
    if (!response.ok) throw new Error("unavailable");
    return response.json();
  }

  async function browserIdentity(token) {
    const response = await fetch("https://id.twitch.tv/oauth2/validate", {
      headers: { Authorization: "OAuth " + token },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("expired");
    const account = await response.json();
    if (account.client_id !== client || !account.login || !account.user_id) throw new Error("expired");
    return account;
  }

  async function setup() {
    const params = new URLSearchParams(location.search);
    let token = sessionStorage.getItem(key + "-token");
    if (params.has("code") || params.has("error")) {
      history.replaceState(null, "", location.pathname + location.hash);
      const pending = JSON.parse(sessionStorage.getItem(key + "-pending") || "null");
      sessionStorage.removeItem(key + "-pending");
      if (!pending || pending.state !== params.get("state") || !params.get("code")) {
        signedOut("Twitch sign-in was cancelled or expired. Try again.");
        return;
      }
      const response = await fetch("https://id.twitch.tv/oauth2/token", {
        method: "POST",
        body: new URLSearchParams({
          client_id: client, grant_type: "authorization_code", redirect_uri: redirect,
          code: params.get("code"), code_verifier: pending.verifier,
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error("exchange");
      token = (await response.json()).access_token;
    }
    if (!token) return signedOut();
    const account = url ? await api("/identity", "GET", null, token) : await browserIdentity(token);
    if (!url) javaSaurusScores?.useTwitchAccount(account.user_id);
    identity = { token, login: account.login };
    sessionStorage.setItem(key + "-token", token);
    start.textContent = "Start run";
    show("Signed in as @" + account.login + ". Your best score is public.");
  }

  start.disabled = true;
  show("Checking Twitch sign-in…");
  setup().catch(() => signedOut("Couldn't connect to Twitch. Try signing in again."))
    .finally(() => { start.disabled = false; });

  async function signIn() {
    start.disabled = true;
    try {
      const encode = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      const verifier = encode(crypto.getRandomValues(new Uint8Array(32)));
      const state = encode(crypto.getRandomValues(new Uint8Array(32)));
      const challenge = encode(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
      sessionStorage.setItem(key + "-pending", JSON.stringify({ verifier, state }));
      const params = new URLSearchParams({
        client_id: client, redirect_uri: redirect, response_type: "code",
        state, code_challenge: challenge, code_challenge_method: "S256", scope: "",
      });
      location.assign("https://id.twitch.tv/oauth2/authorize?" + params);
    } catch {
      show("Couldn't start Twitch sign-in. Open the published game and try again.");
      start.disabled = false;
    }
  }

  let saving = false;
  return {
    ready: () => Boolean(identity) && !start.disabled,
    signIn,
    async postScore(score) {
      if (!identity || saving) return;
      saving = true;
      start.disabled = true;
      show("Saving your score…");
      try {
        let saved;
        if (url) {
          saved = await api("/scores", "POST", { score }, identity.token);
        } else {
          const account = await browserIdentity(identity.token);
          if (!javaSaurusScores) {
            show("Online scores need a LootLocker Game API key.");
            return;
          }
          if (javaSaurusScores.savedName() !== account.login) {
            await javaSaurusScores.setName(account.login);
            javaSaurusScores.rememberName(account.login);
          }
          saved = await javaSaurusScores.submit(score);
        }
        show(saved.score > score ? "Your higher score is still on the board." : "Score saved for @" + identity.login + ".");
      } catch (error) {
        if (error.message === "expired") signedOut("Twitch sign-in expired. Sign in again to post future runs.");
        else show("Couldn't save your score. Your local best is still saved.");
      } finally {
        saving = false;
        start.disabled = false;
        if (!(document.activeElement instanceof HTMLButtonElement) || document.activeElement === start) {
          start.focus({ preventScroll: true });
        }
      }
    },
  };
})();
