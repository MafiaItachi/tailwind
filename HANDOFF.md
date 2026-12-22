# Photon Player handoff

Open this repository in a new chat and say “Read HANDOFF.md, inspect the current working tree, and continue Photon Player from here.” The working tree is part of the handoff. This file records decisions and tests, not the full chat or a backup of app data.

## Start here

- Workspace is C:\VICTUS\PROJECT\tailwind on Windows. Last observed HEAD was 8f69fb3. Run git status --short and git diff before editing. There are uncommitted changes and new files including src/music-data.js, src/playback.js, src/library-import.js and tests. Keep them together. Preserve the user's existing recommendation filtering in src/reco.js.
- Use npm start -- --host localhost --port 5173 --strictPort and open http://localhost:5173. Run node --test tests/*.test.cjs with Node 24. The app uses plain global scripts in index.html. Script order matters. No framework conversion requested.
- The same browser profile and origin are essential for the existing local library. Switching between localhost, 127.0.0.1, ports or protocols changes storage. Use the account sheet to back up before moving origins. Keep exports private.
- Never put tokens, client credentials, API keys or personal library data into the handoff or logs. The public API configuration and OAuth client ID are in src/login.js. Legacy src/apikeys.js is no longer loaded. Do not restore random key selection.

## User priorities and decisions

1. Minimize YouTube API usage. Keep real playback, seek recovery, playlist navigation, and graceful handling of unavailable songs.
2. Maintain an Apple-inspired dark, rounded Liquid Glass interface across phone and desktop. The original references were emilkowalski/skills apple-design and designed-by-ai/skills design-mobile-apps. Sleek sign-in was unavailable, so reviews used actual Edge renders. Use system typography, legible contrast, large tap targets, safe areas, and reduced motion.
3. Support Google login with automatic import of YouTube likes and playlists. Preserve locally saved songs and avoid duplicates. The latest screenshot fixes covered the account sheet, the overflow actions on liked tracks, and the blank lower half of two-song playlist artwork.

## Code map

- index.html and src/photon.css define the current UI. The stylesheet follows compiled tw_style.css and TEST.css. Home, Search and Library use src/nav.js. Desktop has a fixed player pane and a left navigation rail. Mobile has a floating tab bar and expandable player.
- src/music-data.js coalesces public requests and caches up to 24 responses in sessionStorage for 30 minutes. One popular chart supplies three shelves. Songs search uses embeddable videos. Artist channels, artist songs and playlist searches load on demand. src/Suggestions.js and src/reco.js reuse known videos. Quota errors pause new requests for one minute. Explicit sync can bypass the cache.
- src/playback.js owns queue state, pause/seek recovery and bounded skips. src/main.js binds the YouTube iframe, range input and liked tracks. A stalled seek falls back to the last confirmed playback time after ten seconds. A further stall allows one reload, then manual retry. Automatic skipping stops at three failed IDs or queue exhaustion. src/lyrics.js fetches LRCLIB on demand and caches ten lookups.
- src/artist.js loads at most 50 songs per artist. src/searchplist.js and src/your-playlist.js handle saved YouTube playlists. src/urplist.js handles personal playlists. src/library-import.js contains private paginated reads and the shared song actions popover.
- src/login.js uses Google Identity Services directly with YouTube read-only and profile scopes. No gapi discovery client is needed. The OAuth token is used in memory for authenticated requests and never put into app storage. Only public requests use the metadata cache. Private likes use videos.list with myRating=like, 50 per page. This imports all accessible liked videos, including non-music videos. The app merges by video ID into Home > Liked Songs. Removing a local like does not unlike it on YouTube. Importing again can restore it.
- Existing named YouTube playlists are skipped at login to save requests. Sync saved playlists is the separate public playlist refresh path. Private lists need authorized access. Local data keys include playlist (array of videoId/videoTitle), playlists and savedPlaylists (name to arrays of id/title), favoriteArtists, and profileImageUrl. Saved playlist keys end in the YouTube playlist ID in parentheses. Clear saved playlists affects savedPlaylists only. Backups contain localStorage, not OAuth tokens.

## Verification and limitations

- Seven Node regression tests cover public caching, quota cooldown, bounded skip and seek recovery, paginated likes, duplicate imports, failure preservation and saved playlists.
- Temporary isolated Edge sessions tested phone and desktop layouts. Live songs included Alan Walker and Dashie versions of Fade and Cartoon/Jéja On & On. Confirmed playback through iframe state and clock advancement, including pause/resume, lyrics, queue navigation and seeking. A real embed error 150 advanced to the next song. A long seek that YouTube could not buffer returned to the last playable point. Coldplay search and saving a 36-track playlist were exercised. Some videos remain restricted by YouTube.
- A fresh chart plus song search used two YouTube Data API calls total. Typing, repeated cached search and recommendations made no additional Data API calls. Media streaming, artwork, Google sign-in and LRCLIB are separate network requests.
- Google sign-in opened the real account chooser at http://localhost:5173. No user credentials were entered and no private account consent was granted. Callback and import checks used fixtures. Verify actual consent and private imports in the user's authorized account. If Google reports origin_mismatch, check the exact JavaScript origin in the OAuth web client configuration. Check OAuth test-user access and YouTube Data API enablement if Google reports access_denied or 403. No Google Cloud configuration was modified.
- Previous tests ran in Edge, not on physical iOS. Test Safari/iPhone, real account consent, private playlists, large-library storage limits, and network interruption before claiming full coverage. Avoid hitting production APIs in automated tests when fixtures suffice.

References include [Google's token flow](https://developers.google.com/identity/oauth2/web/guides/use-token-model), [liked videos](https://developers.google.com/youtube/data/reference/rest/v3/videos/list), [YouTube iframe events](https://developers.google.com/youtube/iframe_api_reference) and [Apple Liquid Glass](https://developer.apple.com/videos/play/wwdc2025/219/).
