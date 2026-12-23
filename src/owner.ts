// The owner opens the scoreboard once with a private link. The key is kept in this browser
// and taken out of the address straight away, before anything else can record it.
const found = location.hash.match(/^#scores-([0-9a-f]{32})$/i);
try {
  if (found) localStorage.setItem("owner", found[1].toLowerCase());
} catch { /* private browsing: the key lasts until the page is closed */ }
if (found) history.replaceState(null, "", "#scores");

export const ownerKey = (() => {
  try { return localStorage.getItem("owner") ?? found?.[1].toLowerCase() ?? ""; } catch { return found?.[1].toLowerCase() ?? ""; }
})();

// The private link was opened in a tab that already had the game: start again so the key is picked up.
addEventListener("hashchange", () => { if (/^#scores-[0-9a-f]{32}$/i.test(location.hash)) location.reload(); });
