// -------------- reco.js START --------------

// Helper: Truncate title if too long
function truncateTitle(title, maxLength = 50) {
  return title.length > maxLength ? title.substring(0, maxLength) + "..." : title;
}

// Helper: Similarity check (better algorithm)
function getSimilarity(string1, string2) {
  string1 = string1.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""); // Clean
  string2 = string2.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  let longer = string1.length > string2.length ? string1 : string2;
  let shorter = string1.length > string2.length ? string2 : string1;

  if (longer.length === 0) return 1.0;
  if (shorter.length <= longer.length * 0.8) return 0;
  return (longer.length - editDistance(longer, shorter)) / parseFloat(longer.length);
}

// Helper: Edit distance calculation
function editDistance(s1, s2) {
  s1 = s1.toLowerCase();
  s2 = s2.toLowerCase();

  const costs = new Array();
  for (let i = 0; i <= s1.length; i++) {
    let lastValue = i;
    for (let j = 0; j <= s2.length; j++) {
      if (i === 0)
        costs[j] = j;
      else {
        if (j > 0) {
          let newValue = costs[j - 1];
          if (s1.charAt(i - 1) !== s2.charAt(j - 1))
            newValue = Math.min(Math.min(newValue, lastValue), costs[j]) + 1;
          costs[j - 1] = lastValue;
          lastValue = newValue;
        }
      }
    }
    if (i > 0)
      costs[s2.length] = lastValue;
  }
  return costs[s2.length];
}


function mixArtist(title, channel) {
  // Older likes only have a title, often "Artist - Song".
  const parts = title.split(/\s+[-\u2013\u2014|]\s+/);
  return (parts.length > 1 ? parts[0] : channel || "")
    .toLowerCase().replace(/(vevo| - topic)$/,"").replace(/[^\p{L}\p{N}]/gu,"");
}

function buildMix(likes, videos, current, day) {
  const artists = new Map();
  const saved = new Set();
  const favorites = [];
  for (const {videoId:id,videoTitle:title,channelTitle} of likes) {
    if (!id || !title || saved.has(id)) continue;
    saved.add(id);
    const artist = mixArtist(title,channelTitle || videos.get(id)?.snippet.channelTitle);
    if (artist) artists.set(artist,(artists.get(artist) || 0)+1);
    if (id !== current) favorites.push({id,title,artist,score:0});
  }
  const matches = [], other = [];
  for (const [id,{snippet}] of videos) {
    if (id === current || saved.has(id)) continue;
    const artist = mixArtist(snippet.title,snippet.channelTitle);
    const score = artists.get(artist) || 0;
    const sameChannel = snippet.channelId && snippet.channelId === videos.get(current)?.snippet.channelId;
    (score ? matches : other).push({id,title:snippet.title,artist,score:score || Number(!!sameChannel)});
  }

  // Rotate ties daily without reshuffling the shelf on each render.
  function rotate(rows) {
    if (!rows.length) return [];
    const offset = day % rows.length;
    return rows.slice(offset).concat(rows.slice(0,offset)).sort((a,b)=>b.score-a.score);
  }
  const result = [], counts = new Map();
  const blocked = /live|mms|news|viral|cover|guitar|reaction|shorts|compilation|story|trailer/i;
  function take(rows, cap) {
    for (const row of rows) {
      if (result.length >= 15) break;
      const count = counts.get(row.artist) || 0;
      if ((row.artist && count >= cap) || blocked.test(row.title)) continue;
      const title = truncateTitle(row.title);
      if (result.some(item=>item.id === row.id || getSimilarity(item.title,title)>0.8)) continue;
      result.push({id:row.id,title,fullTitle:row.title});
      counts.set(row.artist,count+1);
    }
  }
  const personal = rotate(matches).concat(rotate(favorites));
  take(personal,2);
  take(personal,Infinity);
  take(rotate(other),Infinity);
  return result;
}

function recommendSimilarSongs(videoId) {
  const likes = JSON.parse(localStorage.getItem("playlist") || "[]");
  const mix = buildMix(likes,catalog,videoId,Math.floor(Date.now()/86400000));
  const ids = mix.map(song=>song.id);
  const shelf = document.getElementById("recommendations");
  shelf.replaceChildren(...mix.map(({id,fullTitle})=>{
    const card = document.createElement("button");
    card.className = "video-container";
    const image = document.createElement("img");
    image.loading = "lazy";
    image.alt = "";
    image.src = "https://img.youtube.com/vi/" + id + "/mqdefault.jpg";
    const label = document.createElement("div");
    label.textContent = fullTitle;
    card.append(image,label);
    card.onclick = () => playVideo(id,ids);
    return card;
  }));
}

function refreshMix() {
  recommendSimilarSongs(currentTrackId());
}

refreshMix();
