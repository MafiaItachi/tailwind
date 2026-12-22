function clearAllPlaylists() {
  // Confirm with the user before clearing playlists
  const confirmation = confirm(
    "Are you sure you want to delete all playlists? This action cannot be undone."
  );
  if (!confirmation) return;

  // Remove savedPlaylists from local storage
  localStorage.removeItem("savedPlaylists");

  // Update the UI
  displaySavedPlaylists(); // This will clear the displayed playlists

  // Notify the user
  showAlert("All playlists have been deleted.");
}

function getPlaylistIdFromLink(link) {
  // Extract playlist ID from the YouTube link
  var regex = /[?&]list=([^#\&\?]+)/;
  var match = link.match(regex);
  return match && match[1] ? match[1] : null;
}

async function addPlaylist() {
  const playlistLink = document
    .getElementById("playlistLinkInput")
    .value.trim();
  document.getElementById("playlistLinkInput").value = "";

  if (!playlistLink) {
    showAlert("Please enter a valid YouTube playlist link.");
    return;
  }

  // Extract playlist ID from the link
  const playlistId = getPlaylistIdFromLink(playlistLink);
  if (!playlistId) {
    showAlert("Invalid YouTube playlist link.");
    return;
  }


  try {
    // Fetch playlist details
    const [playlist] = await musicData("playlists",{id:playlistId});
    if (!playlist) return musicMessage("Playlist unavailable or private.");
    const playlistTitle = playlist.snippet.title;

    // Fetch playlist songs and store in local storage
    const songs = await fetchAllPlaylistSongs(playlistId);
    if (!songs.length) return musicMessage("No accessible songs found.");

    // Save playlist and songs in local storage
    const savedPlaylists =
      JSON.parse(localStorage.getItem("savedPlaylists")) || {};
    savedPlaylists[`${playlistTitle}(${playlistId})`] = songs;
    localStorage.setItem("savedPlaylists", JSON.stringify(savedPlaylists));

    // Update the UI
    displaySavedPlaylists();
    showAlert("Playlist added successfully!");
  } catch (error) {
    console.error("Error adding playlist:", error);
    showAlert("An error occurred while adding the playlist.");
  }
}


function showSyncLoading() {
  // Show spinner
  document.getElementById('syncLoader').style.display = 'block';
}
function hideSyncLoading() {
  // Hide spinner
  document.getElementById('syncLoader').style.display = 'none';
}


async function syncPlaylists() {
  const savedPlaylists = JSON.parse(localStorage.getItem("savedPlaylists")) || {};
  const playlists = JSON.parse(localStorage.getItem("playlists")) || {}; // <-- favorites
  let syncCount = 0;

  for (const playlistKey in savedPlaylists) {
    const playlistId = extractPlaylistId(playlistKey);
    if (!playlistId) continue;

    console.log(`Syncing playlist: ${playlistKey}`);

    let updatedSongs;
    try { updatedSongs = await fetchAllPlaylistSongs(playlistId,true); }
    catch { musicMessage("Sync interrupted. Existing playlists are preserved."); return; }
    if (!updatedSongs || updatedSongs.length === 0) {
      console.warn(`No songs found for playlist: ${playlistKey}`);
      continue;
    }

    const existingSongs = savedPlaylists[playlistKey];
    const newSongs = updatedSongs.filter(
      (newSong) =>
        !existingSongs.some((existingSong) => existingSong.id === newSong.id)
    );

    if (newSongs.length > 0) {
      // Update saved playlists (new songs at the beginning)
      savedPlaylists[playlistKey] = [...newSongs, ...existingSongs];
      syncCount += newSongs.length;
      console.log(`Added ${newSongs.length} new songs to playlist: ${playlistKey}`);

      // ALSO update Favorites if this playlist is favorited
      const cleanedPlaylistKey = playlistKey.replace(/\s*\([^)]*\)/g, "").trim(); // remove (playlistId)

      if (playlists[cleanedPlaylistKey]) {
        playlists[cleanedPlaylistKey] = [...newSongs.map(song => ({
          id: song.id,
          title: song.title,
        })), ...playlists[cleanedPlaylistKey]];
      }
    }
  }

  // Save updated playlists and favorites
  localStorage.setItem("savedPlaylists", JSON.stringify(savedPlaylists));
  localStorage.setItem("playlists", JSON.stringify(playlists));

  displaySavedPlaylists(); // Refresh UI
  showAlert(`${syncCount} new songs synced across all playlists.`);
}


// Helper function to extract playlist ID from the key
function extractPlaylistId(playlistKey) {
  const match = playlistKey.match(/\(([A-Za-z0-9_-]+)\)$/); // Extract text inside parentheses
  return match ? match[1] : null;
}

// Helper function to fetch all songs in a playlist
const pendingPlaylists = new Map();
async function fetchAllPlaylistSongs(playlistId, refresh = false) {
  if (pendingPlaylists.has(playlistId)) return pendingPlaylists.get(playlistId);
  const request = (async () => {
    const songs = [];
    const tokens = new Set();
    let pageToken = "";
    do {
      if (tokens.has(pageToken)) throw new Error("Repeated playlist page");
      tokens.add(pageToken);
      const page = await musicData("playlistItems", {playlistId,maxResults:50,...(pageToken ? {pageToken} : {})}, {refresh});
      for (const {snippet} of page.items) {
        if (snippet.thumbnails?.medium && snippet.resourceId?.videoId)
          songs.push({id:snippet.resourceId.videoId,title:snippet.title});
      }
      pageToken = page.nextPageToken;
    } while (pageToken);
    return songs;
  })();
  pendingPlaylists.set(playlistId,request);
  try { return await request; } finally { pendingPlaylists.delete(playlistId); }
}

function revealSongs(playlistKey) {
  const savedPlaylists =
    JSON.parse(localStorage.getItem("savedPlaylists")) || {};
  const playlists = JSON.parse(localStorage.getItem("playlists")) || {}; // Existing playlists storage
  const songs = savedPlaylists[playlistKey];

  if (!songs || songs.length === 0) {
    showAlert("No songs found in this playlist.");
    return;
  }

  // Clean playlist name: remove parentheses and text inside them
  const cleanedPlaylistKey = playlistKey.replace(/\s*\([^)]*\)/g, "").trim();

  // Set the current context for the playlist

  isPlaylistContainerVisible = false;
  isFavoriteArtistsContainerVisible = false;
  togglePlaylistContainerVisibility();
  toggleFavoriteArtistsContainerVisibility();
  const songListContainer = document.getElementById("songListContainer");
  songListContainer.innerHTML = `
        <div class="cut">
            <button onclick="clearplistsong()">
                <span class="material-symbols-outlined">keyboard_backspace</span>
            </button>
            <span>Back</span>
        </div>
    `;

  // Add playlist thumbnail
  const playlistThumbnail = songs[0]
    ? `https://img.youtube.com/vi/${songs[0].id}/mqdefault.jpg`
    : "";
  const playlistThumbnailElement = document.createElement("img");
  playlistThumbnailElement.classList.add("clicked-playlist-thumbnail");
  playlistThumbnailElement.src = playlistThumbnail;
  playlistThumbnailElement.alt = cleanedPlaylistKey;

  const clickedPlaylistInfo = document.createElement("div");
  clickedPlaylistInfo.classList.add("clicked-playlist-info");
  clickedPlaylistInfo.appendChild(playlistThumbnailElement);

  // Add playlist title, favorite button, and shuffle button
  const playlistInfo = document.createElement("div");
  playlistInfo.classList.add("clicked-playlist-info-extra");

  // Playlist title
  const playlistTitleElement = document.createElement("div");
  playlistTitleElement.classList.add("playlist-title");
  playlistTitleElement.textContent = cleanedPlaylistKey; // Display cleaned playlist name

  // Favorite button
  const favoriteButton = document.createElement("button");
  favoriteButton.classList.add("favorite-button");
  favoriteButton.innerHTML = playlists[cleanedPlaylistKey]
    ? '<span class="material-symbols-outlined">favorite</span>' // Filled heart if favorite
    : '<span class="material-symbols-outlined">favorite_border</span>'; // Unfilled heart if not favorite

  favoriteButton.addEventListener("click", () => {
    if (playlists[cleanedPlaylistKey]) {
      // Remove from favorites
      delete playlists[cleanedPlaylistKey];
      localStorage.setItem("playlists", JSON.stringify(playlists));
      favoriteButton.innerHTML =
        '<span class="material-symbols-outlined">favorite_border</span>';
      showAlert(`${cleanedPlaylistKey} removed from favorites.`);
    } else {
      // Add to favorites
      playlists[cleanedPlaylistKey] = songs.map((song) => ({
        id: song.id,
        title: song.title,
      }));
      localStorage.setItem("playlists", JSON.stringify(playlists));
      favoriteButton.innerHTML =
        '<span class="material-symbols-outlined">favorite</span>';
      showAlert(`${cleanedPlaylistKey} added to favorites.`);
    }
  });

  // Shuffle button
  const shuffleButton = document.createElement("button");
  shuffleButton.classList.add("shuffle-button");
  shuffleButton.innerHTML =
    '<span class="material-symbols-outlined">shuffle</span>';
  shuffleButton.addEventListener("click", () => {
    playShuffledPlaylist(playlistKey); // Start shuffle playback
  });

  playlistInfo.appendChild(playlistTitleElement);
  playlistInfo.appendChild(favoriteButton); // Add favorite button above shuffle button
  playlistInfo.appendChild(shuffleButton);

  clickedPlaylistInfo.appendChild(playlistInfo);
  songListContainer.appendChild(clickedPlaylistInfo);

  // Add song list
  const songList = document.createElement("ul");
  songList.classList.add("song-list");

  songs.forEach((song) => {
    const listItem = document.createElement("li");
    listItem.classList.add("song-list-item");

    const thumbnail = document.createElement("img");
    thumbnail.loading = "lazy";
    thumbnail.classList.add("song-thumbnail");
    thumbnail.src = `https://img.youtube.com/vi/${song.id}/mqdefault.jpg`;
    thumbnail.alt = song.title;

    const title = document.createElement("div");
    title.classList.add("song-title");
    title.textContent = truncateTitle(song.title);

    listItem.appendChild(thumbnail);
    listItem.appendChild(title);

    // Add click event to play the video
    listItem.addEventListener("click", () => {
      isShuffleActive = false; // Stop shuffle playback
      playVideo(song.id, songs.map(item => item.id));
    });

    songList.appendChild(listItem);
  });

  songListContainer.appendChild(songList);
}

function displaySavedPlaylists() {
  const savedPlaylists =
    JSON.parse(localStorage.getItem("savedPlaylists")) || {};
  const playlistsSection = document.getElementById("addedPlaylists");
  playlistsSection.innerHTML = "";

  Object.keys(savedPlaylists).forEach((playlistKey) => {
    const songs = savedPlaylists[playlistKey];
    if (!songs || songs.length === 0) return;

    const playlistContainer = document.createElement("div");
    playlistContainer.classList.add("playlist");
    playlistContainer.setAttribute("data-key", playlistKey);

    const playlistThumbnail = songs[0]
      ? `https://img.youtube.com/vi/${songs[0].id}/mqdefault.jpg`
      : "";
    const playlistThumbnailElement = document.createElement("img");
    playlistThumbnailElement.classList.add("yourplaylist-thumbnail");
    playlistThumbnailElement.src = playlistThumbnail;
    playlistThumbnailElement.alt = playlistKey;

    // Set the context when the playlist thumbnail is clicked
    playlistThumbnailElement.addEventListener("click", () => {
      revealSongs(playlistKey);
      document.querySelector(".faded").scrollTop = 0;
      window.scrollTo(0,0);
    });

    playlistContainer.appendChild(playlistThumbnailElement);

    const playlistInfo = document.createElement("div");
    playlistInfo.classList.add("playlist-info");

    // Playlist title
    const playlistTitleElement = document.createElement("div");
    playlistTitleElement.classList.add("playlist-title");
    playlistTitleElement.textContent = playlistKey.split("(")[0]; // Display only the playlist name

    // Shuffle button
    const shuffleButton = document.createElement("button");
    shuffleButton.classList.add("shuffle-button");
    shuffleButton.innerHTML =
      '<span class="material-symbols-outlined">shuffle</span>';

    // Set the context and play shuffled playlist when the shuffle button is clicked
    shuffleButton.addEventListener("click", (event) => {
      event.stopPropagation(); // Prevent triggering playlist thumbnail click
      playShuffledPlaylist(playlistKey); // Start shuffle playback for this playlist
    });

    playlistInfo.appendChild(playlistTitleElement);
    playlistInfo.appendChild(shuffleButton);

    playlistContainer.appendChild(playlistInfo);
    playlistsSection.appendChild(playlistContainer);
  });
}

//visiblity on off
// Visibility toggle variables
var isPlaylistContainerVisible = true;
var isFavoriteArtistsContainerVisible = true;

function togglePlaylistContainerVisibility() {
  var addedPlaylistsContainer = document.querySelector(".yourplaylist");
  if (addedPlaylistsContainer) {
    addedPlaylistsContainer.style.display = isPlaylistContainerVisible
      ? "block"
      : "none";
  }
}

// Toggle the visibility of the favorite artists container
function toggleFavoriteArtistsContainerVisibility() {
  var favoriteArtistsContainer = document.getElementById("favArtists");
  if (favoriteArtistsContainer) {
    favoriteArtistsContainer.style.display = isFavoriteArtistsContainerVisible
      ? "block"
      : "none";
  }
}

// Call the function to display saved playlists on page load
displaySavedPlaylists();

function clearplistsong() {
  var songListContainer = document.getElementById("songListContainer");
  if (songListContainer) {
    songListContainer.innerHTML = "";
    // Restore the visibility of the yourplaylist
    isPlaylistContainerVisible = true;
    togglePlaylistContainerVisibility();
    // Optionally, you can hide the song list container as well by setting its display to 'none'
    // songListContainer.style.display = 'none';
    // Restore the visibility of the favoriteArtistsContainer
    isFavoriteArtistsContainerVisible = true;
    toggleFavoriteArtistsContainerVisibility();
    // Simulate the back gesture
    simulateBackGesture();
  }
}

function removePlaylist(playlistId) {
  clearplistsong();
  var savedPlaylists = JSON.parse(localStorage.getItem("savedPlaylists")) || [];
  var updatedPlaylists = savedPlaylists.filter(function (playlist) {
    return playlist.id !== playlistId;
  });

  localStorage.setItem("savedPlaylists", JSON.stringify(updatedPlaylists));
  displaySavedPlaylists(); // Update the displayed list after removal
}

// Call the function to display saved playlists on page load
displaySavedPlaylists();
