function displayPlaylistResults(response) {
  const results = document.getElementById("plistresults");
  results.replaceChildren();
  for (const {id, snippet} of response.items) {
    const row = document.createElement("button");
    row.className = "result-item";
    const cover = document.createElement("img");
    cover.src = snippet.thumbnails?.medium?.url || "image/songicon.jpg";
    cover.alt = "";
    const title = document.createElement("span");
    title.className = "result-title";
    title.textContent = snippet.title;
    const icon = document.createElement("span");
    icon.className = "material-symbols-outlined";
    icon.textContent = "playlist_add";
    row.append(cover, title, icon);
    row.setAttribute("aria-label", "Save " + snippet.title);
    row.onclick = async () => {
      row.disabled = true;
      icon.textContent = "hourglass_empty";
      try {
        const songs = await fetchAllPlaylistSongs(id.playlistId);
        if (!songs.length) throw new Error();
        const saved = JSON.parse(localStorage.getItem("savedPlaylists")) || {};
        saved[snippet.title + "(" + id.playlistId + ")"] = songs;
        localStorage.setItem("savedPlaylists", JSON.stringify(saved));
        displaySavedPlaylists();
        icon.textContent = "check";
        row.setAttribute("aria-label", "Saved to Library");
      } catch {
        row.disabled = false;
        icon.textContent = "playlist_add";
        showAlert("Could not save this playlist. Try again.");
      }
    };
    results.append(row);
  }
}
