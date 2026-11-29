# Upload Fern Frenzy

1. Open leaderboard-config.js and put your LootLocker Production Game API key between the quotes for gameKey. GitHub Pages serves this key to browsers. Use a Game API key here.
2. In LootLocker's production environment, enable Guest Login and confirm that javasaurus_run is a descending Player Leaderboard with Game API Writes on and Overwrite Score on Submit off.
3. Upload the contents of this folder to the GitHub Pages publishing root. The live address must match the Twitch app's Public-client redirect URL, https://javasaurus.dev/FernFrenzy/.
4. Sign in with Twitch, finish a run, and check the results and Top 10. For OBS, use https://javasaurus.dev/FernFrenzy/leaderboard-overlay.html.

The Twitch Client ID is already configured. The game uses Twitch sign-in to obtain the username, and LootLocker receives scores through its browser API. This is a casual leaderboard. LootLocker does not independently enforce Twitch identity or validate gameplay, and the same person can have separate entries on different browsers.
