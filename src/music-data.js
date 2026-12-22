// Cache public metadata only. Only successful public responses are stored, without the API key.
const pendingMusic = new Map();
const catalog = new Map();
const cacheKey = "photon.public.v1";
let musicCache = [];
let quotaRetryAt = 0;
const quotaMessage = "YouTube request limit reached. Try again later.";
try {
  musicCache = JSON.parse(sessionStorage.getItem(cacheKey) || "[]")
    .filter(entry => entry.expires > Date.now()).slice(-24);
} catch { /* Storage may be disabled. */ }

async function musicData(endpoint, params, {refresh = false} = {}) {
  const query = new URLSearchParams({part:"snippet", ...params});
  query.sort();
  const path = endpoint + "?" + query;
  const cached = musicCache.find(item => item.path === path && item.expires > Date.now());
  if (cached && !refresh) return cached.items;
  if (pendingMusic.has(path)) return pendingMusic.get(path);

  if (Date.now() < quotaRetryAt) throw new Error(quotaMessage);
  const request = (async () => {
    const response = await fetch("https://www.googleapis.com/youtube/v3/" + path +
      "&key=" + encodeURIComponent(API_KEYe), {signal:AbortSignal.timeout(15000)});
    const data = await response.json();
    if (!response.ok || !Array.isArray(data.items)) {
      const reason = data.error?.errors?.[0]?.reason;
      if (response.status === 429 || ["quotaExceeded","dailyLimitExceeded","rateLimitExceeded"].includes(reason)) {
        quotaRetryAt = Date.now() + 60000;
        throw new Error(quotaMessage);
      }
      throw new Error(response.status === 404 ? "Playlist unavailable or private." : "YouTube is unavailable. Try again later.");
    }
    const items = endpoint === "playlistItems" ? {items:data.items,nextPageToken:data.nextPageToken} : data.items;
    musicCache = musicCache.filter(entry => entry.path !== path && entry.expires > Date.now()).slice(-23);
    musicCache.push({path,items,expires:Date.now()+30*60*1000});
    try { sessionStorage.setItem(cacheKey, JSON.stringify(musicCache)); } catch {}
    return items;
  })();
  pendingMusic.set(path, request);
  try { return await request; } finally { pendingMusic.delete(path); }
}

function rememberVideos(items) {
  const videos = items.filter(v => v.id?.videoId && v.snippet?.thumbnails?.medium);
  for (const video of videos) catalog.set(video.id.videoId,video);
  while (catalog.size > 250) catalog.delete(catalog.keys().next().value);
  window.refreshMix?.();
  return videos;
}

function musicMessage(message) {
  const el = document.getElementById("music-notice");
  el.textContent = message;
  clearTimeout(musicMessage.timeout);
  musicMessage.timeout = setTimeout(() => el.textContent = "", 4500);
}

// Keep clips and repeated uploads out of both the visible results and playback queue.
function musicMatches(items) {
  const seen = new Set();
  return items.filter(({snippet})=>{
    if (!snippet?.title || (snippet.liveBroadcastContent && snippet.liveBroadcastContent !== "none")) return false;
    const title = decodeMusicTitle(snippet.title);
    if (/#shorts?|\b(shorts|viral|reaction|gameplay|trailer|podcast|interview|challenge|tutorial|walkthrough|review|news|full album|teaser)\b/i.test(title)) return false;
    const key = title.toLowerCase().replace(/[(\[][^)\]]*(?:official|lyrics?|audio|visualizer)[^)\]]*[)\]]/g,"").replace(/[^\p{L}\p{N}]/gu,"");
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function searchTracks(params) {
  const items = await musicData("search",{...params,type:"video",videoEmbeddable:"true",videoCategoryId:"10"});
  const candidates = musicMatches(items);
  if (!candidates.length) return [];
  const details = await musicData("videos",{part:"contentDetails",id:candidates.map(v=>v.id.videoId).join(",")});
  const playable = new Set(details.filter(v=>{
    const duration = /^PT(?:(\d+)M)?(?:(\d+)S)?$/.exec(v.contentDetails?.duration);
    if (!duration) return false;
    const seconds = Number(duration[1] || 0)*60 + Number(duration[2] || 0);
    return seconds > 180 && seconds <= 600;
  }).map(v=>v.id));
  return candidates.filter(v=>playable.has(v.id.videoId));
}

let searchVersion = 0;
async function search(kind = "video") {
  const input = document.getElementById("searchInput");
  const typed = input.value.trim();
  const q = typed.replace(/\s+/g," ").toLowerCase();
  if (!q) return;
  clearSearchResults();
  input.value = typed;
  input.blur();
  const version = searchVersion;
  const results = document.getElementById("results");
  showToggleButton();
  document.querySelectorAll("#searchinfo2 [data-kind]").forEach(button =>
    button.setAttribute("aria-pressed",String(button.dataset.kind === kind)));
  results.textContent = "Searching...";
  try {
    const items = kind === "video"
      ? await searchTracks({q,maxResults:50})
      : musicMatches(await musicData("search",{q,type:kind,maxResults:25,topicId:"/m/04rlf"}));
    if (version !== searchVersion) return;
    results.replaceChildren();
    if (!items.length) { results.textContent = "No music matches. Try a different title or artist."; return; }
    if (kind === "playlist") return displayPlaylistResults({items});
    if (kind === "channel") {
      for (const item of items) {
        const row = document.createElement("button");
        row.className = "result-item";
        const image = document.createElement("img");
        image.src = item.snippet.thumbnails?.medium?.url || "image/songicon.jpg";
        row.append(image, document.createTextNode(decodeMusicTitle(item.snippet.title)));
        row.onclick = () => {
          results.replaceChildren();
          displayArtistChannel(item.snippet.title,item.id.channelId,image.src);
          document.getElementById("artistChannel").click();
        };
        results.append(row);
      }
      return;
    }
    const videos = rememberVideos(items);
    displayResults({items:videos});

  } catch (error) {
    if (version === searchVersion) results.textContent = error.message === quotaMessage ? quotaMessage : "Couldn't load results. Try again later.";
  }
}

function fetchSongsByGenre(genre) {
  document.getElementById("searchInput").value = genre.trim() + " music";
  search();
}

async function loadMusicShelves() {
  try {
    const items = await musicData("videos",{chart:"mostPopular",videoCategoryId:"10",maxResults:50,regionCode:"US"});
    const videos = rememberVideos(items.map(v=>({...v,id:{videoId:v.id}})));
    const recent = [...videos].sort((a,b)=>b.snippet.publishedAt.localeCompare(a.snippet.publishedAt));
    for (const [selector, songs] of [[".home-song-list",videos.slice(0,18)],[".trending-song-list",videos.slice(0,12)],["#quick-pick-section",recent.slice(0,12)]]) {
      const lists = document.querySelectorAll(selector);
      const ids = songs.map(v=>v.id.videoId);
      songs.forEach(({id,snippet},i)=>{
        const row = document.createElement(lists.length === 1 ? "div" : "li");
        if (lists.length === 1) row.className = "song-list-item";
        const cover = document.createElement("img");
        cover.loading = "lazy";
        cover.src = snippet.thumbnails.medium.url;
        const title = document.createElement("p");
        title.className = "song-title";
        title.textContent = snippet.title;
        row.append(cover,title);
        row.onclick = ()=>playVideo(id.videoId,ids);
        lists[i%lists.length].append(row);
      });
    }
  } catch { musicMessage("Charts unavailable. Your saved music is still here."); }
}

document.addEventListener("DOMContentLoaded",loadMusicShelves);
