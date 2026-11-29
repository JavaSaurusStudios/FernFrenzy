const javaSaurusScores = (() => {
  const rankedApi = window.javaSaurusLeaderboardConfig?.rankedApi?.replace(/\/$/, "");
  if (rankedApi) {
    return {
      ranked: true,
      async load() {
        const response = await fetch(rankedApi + "/scores", { signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new Error("Leaderboard request failed");
        return response.json();
      },
    };
  }
  const gameKey = window.javaSaurusLeaderboardConfig?.gameKey?.trim();
  if (!gameKey) return null;

  const api = "https://api.lootlocker.io";
  const leaderboard = "/game/leaderboards/javasaurus_run";
  const baseIdentifierKey = "javasaurus-lootlocker-" + gameKey.slice(0, 4);
  let identifierKey = baseIdentifierKey;
  let session = null;

  function read(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function save(key, value) {
    try { localStorage.setItem(key, value); } catch { /* Storage is optional. */ }
  }

  function request(path, method = "GET", data, token) {
    const headers = { "LL-Version": "2021-03-01" };
    if (data) headers["Content-Type"] = "application/json";
    if (token) headers["x-session-token"] = token;
    return fetch(api + path, {
      method, headers, body: data ? JSON.stringify(data) : undefined,
      signal: AbortSignal.timeout(10000),
    });
  }

  async function gameRequest(path, method, data) {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!session) {
        const playerIdentifier = read(identifierKey);
        const login = await request("/game/v2/session/guest", "POST", {
          game_key: gameKey, game_version: "1.0.0.0",
          ...(playerIdentifier ? { player_identifier: playerIdentifier } : {}),
        });
        if (!login.ok) throw new Error("Guest login failed");
        const player = await login.json();
        if (!player.session_token || !player.player_identifier) throw new Error("Incomplete guest session");
        session = player.session_token;
        save(identifierKey, player.player_identifier);
      }

      const response = await request(path, method, data, session);
      if (response.ok) return response.json();
      if (response.status !== 401) throw new Error("Leaderboard request failed");
      session = null;
    }
    throw new Error("Guest session expired");
  }

  return {
    useTwitchAccount(id) {
      const accountKey = baseIdentifierKey + "-twitch-" + id;
      if (identifierKey !== accountKey) session = null;
      identifierKey = accountKey;
    },
    load: async () => {
      const board = await gameRequest(leaderboard + "/list?count=10");
      return { ...board, items: board.items ?? [] };
    },
    setName: (name) => gameRequest("/game/player/name", "PATCH", { name }),
    submit: (score) => gameRequest(leaderboard + "/submit", "POST", { score }),
    savedName: () => read(identifierKey + "-name"),
    rememberName: (name) => save(identifierKey + "-name", name),
  };
})();
