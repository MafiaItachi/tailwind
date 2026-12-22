function toggleSection(section) {
  document.getElementById("screen-title").textContent =
    { playlist: "Photon", search: "Search", library: "Library" }[section];
  document.querySelector(".faded").scrollTop = 0;
  window.scrollTo(0, 0);
  for (const name of ["playlist", "search", "library"]) {
    const selected = name === section;
    document.getElementById(name + "-section").style.display = selected ? "block" : "none";
    const tab = document.getElementById(name + "-button");
    tab.classList.toggle("active", selected);
    tab.setAttribute("aria-current", selected ? "page" : "false");
  }
  if (section === "search") document.getElementById("searchInput").focus();
  clearSearchResults();
  clearplistsong();
  clearfavsong();
  document.getElementById("genre-songs").innerHTML = "";
}

document.getElementById("playlist-button").classList.add("active");
