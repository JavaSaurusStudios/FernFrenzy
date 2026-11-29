(() => {
  const status = document.getElementById("board-status");
  const ranks = document.getElementById("board-ranks");
  const refreshInterval = 30_000;
  const firstDirection = Math.random() < .5 ? -1 : 1;
  const angles = Array.from({ length: 10 }, (_, index) =>
    firstDirection * (index % 2 ? -1 : 1) * (.35 + Math.random() * .55));
  let previous = "";

  if (!javaSaurusScores) {
    status.textContent = "Leaderboard isn't configured yet.";
    return;
  }

  async function refresh() {
    try {
      const { items } = await javaSaurusScores.load();
      const standings = items.slice(0, 10).map((entry) => ({
        rank: entry.rank,
        score: entry.score,
        name: entry.player?.name || "Guest runner",
      }));
      const signature = JSON.stringify(standings);
      status.textContent = standings.length ? "" : "No runs posted yet.";
      if (signature === previous) return;

      const rows = standings.map((entry, index) => {
        const row = document.createElement("li");
        row.style.setProperty("--rock-angle", angles[index] + "deg");
        row.style.setProperty("--enter-delay", index * 46 + "ms");
        row.style.setProperty("--entry-offset", (angles[index] < 0 ? -36 : 36) + "px");
        const rank = document.createElement("span");
        const runner = document.createElement("span");
        const points = document.createElement("strong");
        rank.className = "rank";
        rank.textContent = entry.rank;
        runner.className = "runner";
        runner.textContent = entry.name;
        points.className = "points";
        points.textContent = entry.score.toLocaleString();
        row.append(rank, runner, points);
        return row;
      });
      ranks.replaceChildren(...rows);
      previous = signature;
    } catch {
      status.textContent = ranks.childElementCount ? "" : "Leaderboard unavailable. Retrying…";
    } finally {
      setTimeout(refresh, refreshInterval);
    }
  }

  refresh();
})();
