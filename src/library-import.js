// Keep private YouTube data out of the public search cache.
async function youtubePages(token, resource, filters) {
  const items = [];
  const seen = new Set();
  let pageToken;
  do {
    const query = new URLSearchParams({part:"snippet",maxResults:"50",...filters});
    if (pageToken) query.set("pageToken",pageToken);
    const response = await fetch("https://www.googleapis.com/youtube/v3/" + resource + "?" + query, {
      headers:{Authorization:"Bearer " + token},cache:"no-store",signal:AbortSignal.timeout(20000)
    });
    if (!response.ok) {
      const error = new Error("YouTube import failed");
      error.status = response.status;
      throw error;
    }
    const page = await response.json();
    items.push(...page.items);
    pageToken = page.nextPageToken;
    if (pageToken && seen.has(pageToken)) throw new Error("Repeated page");
    seen.add(pageToken);
  } while (pageToken);
  return items;
}

// Shorts can last up to three minutes. Prefer missing a short song to importing clips.
function isImportableSong({snippet,contentDetails}) {
  if (snippet?.categoryId !== "10" || !snippet.title) return false;
  const duration = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(contentDetails?.duration);
  if (!duration) return false;
  const seconds = (+duration[1] || 0)*3600 + (+duration[2] || 0)*60 + (+duration[3] || 0);
  return seconds > 180 && seconds <= 600 && !/#shorts?\b|\b(?:podcast|full album|interview|reaction|trailer)\b/i.test(snippet.title);
}

// Legacy builds appended local likes and whole YouTube batches to the same array.
// Keep the order inside the imported batch. Only move subsequent local likes ahead.
function orderExistingLikes(local, videos) {
  const remoteIds = new Set(videos.map(video => video.id));
  const recent = local.filter(song => song.likeSource);
  const legacy = local.filter(song => !song.likeSource);
  const first = legacy.findIndex(song => remoteIds.has(song.videoId));
  const last = legacy.findLastIndex(song => remoteIds.has(song.videoId));
  const ordered = first < 0 ? legacy : [
    ...legacy.slice(last + 1).reverse(),
    ...legacy.slice(first,last + 1),
    ...legacy.slice(0,first)
  ];
  return recent.concat(ordered.map(song => ({...song,likeSource:remoteIds.has(song.videoId) ? "youtube" : "local"})));
}

function saveLocalLike(song) {
  const likes = JSON.parse(localStorage.getItem("playlist") || "[]");
  if (likes.some(item => item.videoId === song.videoId)) return;
  likes.unshift({...song,likeSource:"local"});
  localStorage.setItem("playlist",JSON.stringify(likes));
  displayPlaylist();
}

async function importLikes(token, automatic = false) {
  const videos = await youtubePages(token,"videos",{part:"snippet,contentDetails",myRating:"like"});
  const local = JSON.parse(localStorage.getItem("playlist") || "[]");
  const seen = new Set(local.map(song => song.videoId));
  const additions = [];
  // Background refresh must not undo a local unlike.
  const previous = new Set(automatic ? JSON.parse(localStorage.getItem('youtubeLikeIds') || '[]') : []);
  for (const {id,snippet} of videos.filter(isImportableSong)) {
    if (!id || !snippet?.title || seen.has(id) || previous.has(id)) continue;
    seen.add(id);
    additions.push({likeSource:"youtube",videoId:id,videoTitle:snippet.title,channelTitle:snippet.channelTitle});
  }
  if (additions.length || local.some(song => !song.likeSource)) {
    const existing = orderExistingLikes(local,videos);
    localStorage.setItem("playlist",JSON.stringify([...additions,...existing]));
  }
  localStorage.setItem("youtubeLikeIds",JSON.stringify(videos.filter(isImportableSong).map(v=>v.id)));
  localStorage.setItem("youtubeLikesImported","1");
  displayPlaylist();
  return additions.length;
}

async function importPlaylists(token) {
  const lists = await youtubePages(token,"playlists",{mine:"true"});
  let count = 0, skipped = 0;
  for (const {id,snippet} of lists) {
    const known = JSON.parse(localStorage.getItem("savedPlaylists") || "{}");
    if (Object.keys(known).some(key => key.endsWith("(" + id + ")"))) continue;
    let entries;
    try {
      entries = await youtubePages(token,"playlistItems",{playlistId:id});
    } catch (error) {
      if (error.status !== 404) throw error;
      skipped++;
      continue;
    }
    const songs = entries.filter(e => e.snippet?.resourceId?.videoId && e.snippet.thumbnails?.medium)
      .map(e => ({id:e.snippet.resourceId.videoId,title:e.snippet.title}));
    if (!songs.length) continue;
    const saved = JSON.parse(localStorage.getItem("savedPlaylists") || "{}");
    saved[snippet.title + "(" + id + ")"] = songs;
    localStorage.setItem("savedPlaylists",JSON.stringify(saved));
    count++;
  }
  return {count,skipped};
}

function songActions(id, label, remove) {
  const container = document.createElement("div");
  container.className = "song-actions";
  container.onclick = event => event.stopPropagation();
  const trigger = document.createElement("button");
  trigger.className = "more-button";
  trigger.setAttribute("aria-label","Song actions");
  trigger.innerHTML = '<span class="material-symbols-outlined">more_horiz</span>';
  const panel = document.createElement("div");
  panel.popover = "auto";
  panel.className = "song-menu";
  trigger.popoverTargetElement = panel;
  panel.addEventListener("beforetoggle", event => {
    if (event.newState !== "open") return;
    const rect = trigger.getBoundingClientRect();
    panel.style.right = Math.max(10,innerWidth-rect.right) + "px";
    panel.style.top = (rect.bottom+128 < innerHeight ? rect.bottom+4 : rect.top-120) + "px";
  });
  const download = document.createElement("a");
  download.href = "https://v3.mp3youtube.cc/download/" + encodeURIComponent(id);
  download.target = "_blank";
  download.rel = "noopener noreferrer";
  download.innerHTML = '<span class="material-symbols-outlined">download</span>Download';
  download.onclick = () => panel.hidePopover();
  const action = document.createElement("button");
  action.innerHTML = '<span class="material-symbols-outlined">remove_circle</span>';
  action.append(label);
  action.onclick = () => { panel.hidePopover(); remove(); };
  panel.append(download,action);
  container.append(trigger,panel);
  return container;
}
