(() => {
  const status = document.getElementById("board-status");
  const ranks = document.getElementById("board-ranks");
  const refreshInterval = 30_000;

  if (!javaSaurusScores) {
    status.textContent = "Leaderboard isn't configured yet.";
    return;
  }

  async function refresh() {
    try {
      const { items } = await javaSaurusScores.load();
      const rows = items.slice(0, 10).map((entry) => {
        const row = document.createElement("li");
        const rank = document.createElement("span");
        const runner = document.createElement("span");
        const points = document.createElement("strong");
        rank.className = "rank";
        rank.textContent = entry.rank;
        runner.className = "runner";
        runner.textContent = entry.player?.name || "Guest runner";
        points.className = "points";
        points.textContent = entry.score.toLocaleString();
        row.append(rank, runner, points);
        return row;
      });
      ranks.replaceChildren(...rows);
      status.textContent = rows.length ? "" : "No runs posted yet.";
    } catch {
      status.textContent = ranks.childElementCount ? "" : "Leaderboard unavailable. Retrying…";
    } finally {
      setTimeout(refresh, refreshInterval);
    }
  }

  refresh();
})();
