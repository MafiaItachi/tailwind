const lyricPanel = document.getElementById("lyrics-container");
const lyricToggle = document.getElementById("toggle-lyrics-btn");
let lyricTrack, lyricRequest, lyricTimer, lyricDetails;
const lyricCache = new Map();

function updateVideoTitle2() {
  const data = player.getVideoData();
  if (!data.title || !data.video_id || lyricTrack === data.video_id) return;
  lyricTrack = data.video_id;
  const parts = data.title.split("|")[0].split(/\s+[-–—]\s+/);
  const artist = (parts.length > 1 ? parts.shift() : data.author || "").replace(/ - Topic$|VEVO$/i, "").trim();
  const track = parts.join(" - ").replace(/\s*[(\[][^)\]]*(?:video|audio|lyrics|official|visualizer)[^)\]]*[)\]]/gi, "").trim() || data.title;
  const title = document.querySelector(".video-title2");
  title.textContent = track;
  title.title = data.title;
  document.getElementById("track-artist").textContent = artist;
  lyricDetails = [track,artist,player.getDuration()];
  if (lyricToggle.getAttribute("aria-pressed") === "true") fetchLyrics(...lyricDetails);
}

async function fetchLyrics(track, artist, duration) {
  lyricRequest?.abort();
  clearInterval(lyricTimer);
  const request = lyricRequest = new AbortController();
  lyricPanel.textContent = "Looking for lyrics…";
  lyricPanel.scrollTop = 0;
  try {
    const query = new URLSearchParams({track_name:track, artist_name:artist});
    const key = query.toString();
    let tracks = lyricCache.get(key);
    if (!tracks) {
      const response = await fetch("https://lrclib.net/api/search?" + key, {signal:request.signal});
      if (!response.ok) throw new Error();
      tracks = await response.json();
      lyricCache.set(key, tracks);
      if (lyricCache.size > 10) lyricCache.delete(lyricCache.keys().next().value);
    }
    if (request.signal.aborted) return;
    const matches = tracks.filter(t => t.plainLyrics || t.syncedLyrics)
      .sort((a,b) => Math.abs(a.duration-duration) - Math.abs(b.duration-duration));
    const match = matches[0];
    if (!match) {
      lyricPanel.textContent = tracks.some(t => t.instrumental) ? "Instrumental" : "No lyrics available for this track.";
      return;
    }
    const timed = match.syncedLyrics && Math.abs(match.duration-duration) <= 2;
    displayLyrics(timed ? match.syncedLyrics : match.plainLyrics || match.syncedLyrics, timed);
  } catch {
    if (!request.signal.aborted) lyricPanel.textContent = "Lyrics are temporarily unavailable.";
  }
}

function displayLyrics(text, timed) {
  lyricPanel.replaceChildren();
  for (const line of text.split("\n")) {
    const stamp = line.match(/^\[(\d+):(\d+(?:\.\d+)?)\]/);
    const words = line.slice(stamp ? stamp[0].length : 0).trim();
    if (!words) continue;
    const row = document.createElement("div");
    row.textContent = words;
    row.className = "lyric-line";
    if (timed && stamp) row.dataset.time = Number(stamp[1])*60 + Number(stamp[2]);
    lyricPanel.append(row);
  }
  if (!timed) return;
  const lines = [...lyricPanel.querySelectorAll("[data-time]")];
  let previous;
  lyricTimer = setInterval(() => {
    if (!lyricPanel.clientHeight) return;
    const now = player.getCurrentTime();
    const current = lines.findLast(line => Number(line.dataset.time) <= now);
    if (previous === current) return;
    previous?.classList.remove("active");
    previous = current;
    if (!current) return;
    current.classList.add("active");
    lyricPanel.scrollTo({
      top: current.offsetTop - (lyricPanel.clientHeight-current.offsetHeight)/2,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
    });
  }, 250);
}

function toggleLyrics() {
  const open = lyricPanel.style.display === "none";
  lyricPanel.style.display = open ? "block" : "none";
  lyricToggle.setAttribute("aria-pressed", String(open));
  lyricToggle.title = open ? "Show video" : "Show lyrics";
  lyricToggle.querySelector("span").textContent = open ? "smart_display" : "lyrics";
  document.getElementById("player").style.display = open ? "none" : "block";
  if (open && lyricTrack) fetchLyrics(...lyricDetails);
  if (!lyricTrack) lyricPanel.textContent = "Play a song to see lyrics.";
}
