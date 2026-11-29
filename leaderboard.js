(() => {
  if (!javaSaurusScores) return;

  const dialog = document.getElementById("leaderboard");
  const open = document.getElementById("open-leaderboard");
  const message = document.getElementById("leaderboard-status");
  const scores = document.getElementById("leaderboard-scores");
  const submission = document.getElementById("submit-score");
  const name = document.getElementById("runner-name");
  const post = submission.querySelector("button");
  const result = document.getElementById("results");
  const resultScore = document.getElementById("run-score");
  let pending = false;
  let runScore = 0;

  async function loadScores(success = "") {
    const board = await javaSaurusScores.load();
    const rows = board.items.slice(0, 10).map((entry) => {
      const row = document.createElement("li");
      row.value = entry.rank;
      const label = document.createElement("span");
      label.textContent = entry.player?.name || "Guest runner";
      const score = document.createElement("strong");
      score.textContent = entry.score.toLocaleString();
      row.append(label, score);
      return row;
    });
    scores.replaceChildren(...rows);
    message.textContent = success || (rows.length ? "" : "No scores yet.");
  }

  open.hidden = false;
  if (!javaSaurusScores.ranked) name.value = javaSaurusScores.savedName() || "";
  open.addEventListener("click", async () => {
    if (pending) return;
    runScore = result.hidden ? 0 : Number(resultScore.textContent);
    submission.hidden = javaSaurusScores.ranked || window.javaSaurusLeaderboardConfig?.twitchLogin || runScore <= 0;
    post.textContent = "Post " + runScore + " points";
    scores.replaceChildren();
    message.textContent = "Loading scores…";
    dialog.showModal();
    pending = true;
    post.disabled = true;
    try {
      await loadScores();
    } catch {
      message.textContent = "Couldn't load scores. Close and reopen to retry.";
    } finally {
      post.disabled = false;
      pending = false;
    }
  });

  submission.addEventListener("submit", async (event) => {
    event.preventDefault();
    const nickname = name.value.trim();
    if (pending || !nickname || runScore <= 0) return;
    pending = true;
    post.disabled = true;
    message.textContent = "Posting score…";
    try {
      await javaSaurusScores.setName(nickname);
      javaSaurusScores.rememberName(nickname);
      const entry = await javaSaurusScores.submit(runScore);
      submission.hidden = true;
      const posted = Number(entry.score) > runScore ? "Your higher score is still on the board." : "Score posted!";
      try {
        await loadScores(posted);
      } catch {
        message.textContent = posted + " Couldn't refresh the Top 10.";
      }
    } catch {
      message.textContent = "Couldn't post your score. Try again.";
    } finally {
      post.disabled = false;
      pending = false;
    }
  });
})();
