// Global variable to store playlists
let playlists = {};

// Function to save playlists to local storage
function savePlaylists() {
  localStorage.setItem("playlists", JSON.stringify(playlists));
}

// Function to load playlists from local storage
function loadPlaylists() {
  const storedPlaylists = localStorage.getItem("playlists");
  if (storedPlaylists) {
    playlists = JSON.parse(storedPlaylists);

    // Remove invalid entries from all playlists
    for (const playlistName in playlists) {
      playlists[playlistName] = playlists[playlistName].filter(
        (song) => song.id && song.title
      );
    }

    savePlaylists(); // Save cleaned data back to localStorage
  }
  renderCollections();
}

const picker = document.getElementById("playlistsModal");
const detail = document.getElementById("collection");
let pendingSong;

function showPlaylistsModal() {
  const video = player?.getVideoData?.();
  if (!video?.video_id || video.video_id !== currentTrackId() || !video.title) return musicMessage("Play a song first.");
  pendingSong = {id:video.video_id, title:video.title};
  displayPlaylists();
  picker.showModal();
}

function closePlaylistsModal() {
  picker.close();
}

picker.onclose = () => picker.querySelector("form").reset();
picker.onclick = event => {
  if (event.target === picker && !picker.matches(":hover")) picker.close();
};

function createPlaylist() {
  const name = document.getElementById("newPlaylistName").value.trim();
  if (!name || name in playlists) return alert("Choose a unique playlist name.");
  playlists[name] = [];
  addToYourPlaylist(name);
}

function element(tag, cls, text) {
  const node = document.createElement(tag);
  node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function action(icon, label, handler) {
  const button = element("button","collection-action");
  button.setAttribute("aria-label",label);
  button.append(element("span","material-symbols-outlined",icon));
  button.onclick = handler;
  return button;
}

function art(songs, liked) {
  const cover = element("span","collection-art");
  if (liked || !songs.length) {
    cover.append(element("span","material-symbols-outlined",liked ? "favorite" : "queue_music"));
  } else {
    for (const song of songs.slice(0,4)) {
      const img = document.createElement("img");
      img.alt = "";
      img.loading = "lazy";
      img.src = "https://img.youtube.com/vi/" + song.id + "/mqdefault.jpg";
      cover.append(img);
    }
  }
  return cover;
}

function caption(title, size) {
  const label = element("span","collection-label");
  label.append(element("strong","",title),element("small","",size + (size === 1 ? " song" : " songs")));
  return label;
}

function displayPlaylists() {
  const list = document.getElementById("playlistsContainer");
  list.replaceChildren();
  for (const [name,songs] of Object.entries(playlists)) {
    const row = element("div","picker-row");
    const add = element("button","picker-add");
    add.disabled = songs.some(song => song.id === pendingSong.id);
    add.append(art(songs,false), caption(name,songs.length),
      element("span","material-symbols-outlined",add.disabled ? "check" : "add"));
    add.onclick = () => addToYourPlaylist(name);
    row.append(add,action("edit","Rename " + name,()=>editPlaylistName(name)));
    list.append(row);
  }
}

function addToYourPlaylist(name) {
  if (!playlists[name].some(song => song.id === pendingSong.id)) playlists[name].push(pendingSong);
  savePlaylists();
  picker.close();
  renderCollections();
  musicMessage("Added to " + name);
}

function openCollection(name) {
  history.pushState({view:"playlist",name}, "", "#playlist");
  renderCollections();
  document.querySelector(".faded").scrollTop = 0;
  detail.querySelector("button").focus({preventScroll:true});
}

function renderCollections() {
  updateTrackActions();
  const likes = JSON.parse(localStorage.getItem("playlist") || "[]");
  const shelf = document.getElementById("urplist");
  const list = document.getElementById("playlist");
  list.replaceChildren();
  shelf.replaceChildren();
  const state = history.state;
  detail.hidden = state?.view !== "playlist" || (state.name != null && !Object.hasOwn(playlists,state.name));
  if (detail.hidden) {
    for (const [key,songs] of [[null,likes],...Object.entries(playlists)]) {
      const title = key ?? "Liked Songs";
      const card = element("div","collection-card");
      const open = element("button","collection-open");
      open.append(art(songs,key === null),caption(title,songs.length));
      open.onclick = () => openCollection(key);
      card.append(open);
      if (songs.length) card.append(action("shuffle","Shuffle " + title,()=>playShuffledPlaylist(key ?? undefined)));
      shelf.append(card);
    }
    return;
  }

  const key = state.name;
  const liked = key == null;
  const songs = liked ? likes : playlists[key];
  const header = document.getElementById("collectionHeader");
  header.replaceChildren(art(songs,liked),caption(key ?? "Liked Songs",songs.length));
  if (!liked) header.append(action("edit","Rename playlist",()=>editPlaylistName(key)));
  if (songs.length) header.append(action("shuffle","Shuffle songs",()=>playShuffledPlaylist(key ?? undefined)));
  detail.querySelector(".clear-likes").hidden = !liked;
  detail.querySelector(".empty-likes").textContent = liked ? "Tap the heart while listening to save a song here." : "Use Add to playlist in the player to save songs here.";
  const ids = songs.map(song=>liked ? song.videoId : song.id);
  songs.forEach((song,index)=>{
    const id = ids[index];
    const row = element("div","track-row");
    const play = element("button","track-play");
    play.append(art([{id}],false),element("span","track-name",liked ? song.videoTitle : song.title));
    play.onclick = () => {
      isShuffleActive = false;
      playVideo(id,ids.slice());
    };
    row.append(play,liked ? songActions(id,"Remove from likes",()=>removeFromPlaylist(index))
      : songActions(id,"Remove from playlist",()=>removeSongFromPlaylist(key,id)));
    list.append(row);
  });
}

window.addEventListener("popstate",renderCollections);

let isShuffleActive = false; // Tracks whether shuffle playback is active

function playShuffledPlaylist(playlistName = "flatPlaylist") {
  const songs = playlistName === "flatPlaylist"
    ? JSON.parse(localStorage.getItem("playlist") || "[]")
    : JSON.parse(localStorage.getItem("playlists") || "{}")[playlistName] ||
      JSON.parse(localStorage.getItem("savedPlaylists") || "{}")[playlistName];
  if (!songs?.length) return musicMessage("This playlist is empty.");
  const ids = songs.map(song => song.id || song.videoId);
  shuffleArray(ids);
  playVideo(ids[0],ids);
}

function removeSongFromPlaylist(playlistName, songId) {
  if (!playlists[playlistName]) {
    console.error(`Playlist "${playlistName}" does not exist.`);
    return;
  }

  // Filter out songs with matching ID or invalid entries
  playlists[playlistName] = playlists[playlistName].filter((song) => {
    if (!song.id || !song.title) {
      // Log invalid song entries for debugging
      console.warn(
        `Invalid song entry found in playlist "${playlistName}":`,
        song
      );
      return false; // Remove invalid entries
    }
    return song.id !== songId;
  });

  savePlaylists(); // Update localStorage
  renderCollections(); // Refresh the song list view
}

function editPlaylistName(oldName) {
  const newName = prompt("Enter the new name for the playlist:", oldName)?.trim();
  if (newName && newName !== oldName) {
    if (!playlists[newName]) {
      playlists[newName] = playlists[oldName]; // Copy the songs to the new playlist
      delete playlists[oldName]; // Remove the old playlist
      savePlaylists();
      if (history.state?.name === oldName) history.replaceState({view:"playlist",name:newName},"");
      if (picker.open) displayPlaylists();
      renderCollections();
    } else {
      alert("A playlist with that name already exists!");
    }
  }
}

// Load playlists when the page loads
window.onload = loadPlaylists;
