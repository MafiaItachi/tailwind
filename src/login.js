const CLIENT_IDe =
  "78183444968-nq7r22h10p4p2j83sbkvh9j60bb6isek.apps.googleusercontent.com";
const API_KEYe = "AIzaSyCnd1JW8BZS6WShR1j4twmeTES-l-FCxoU";
const accountPanel = document.getElementById("accountPanel");
const loginButton = document.getElementById("loginButton");
const accountStatus = document.getElementById("accountStatus");
const googleScript = document.querySelector('script[src*="accounts.google.com/gsi"]');
let googleClient;

function togglePopup() {
  if (accountPanel.open) accountPanel.close();
  else accountPanel.showModal();
}

accountPanel.addEventListener("click", event => {
  if (event.target !== accountPanel) return;
  const rect = accountPanel.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)
    accountPanel.close();
});

function showAvatar(url) {
  for (const image of document.querySelectorAll("#googleProfileImage, #profile img")) {
    image.onerror = () => { image.onerror = null; image.src = "image/songicon.jpg"; };
    image.src = url || "image/songicon.jpg";
  }
}
showAvatar(localStorage.getItem("profileImageUrl"));

function loginReady(message, label = "Sign in with Google") {
  accountStatus.textContent = message;
  loginButton.textContent = label;
  loginButton.disabled = false;
}

async function importAccount(response) {
  if (!response.access_token || response.error) {
    loginReady("Sign-in was canceled or access was denied. Allow YouTube access to import your library.");
    return;
  }
  const token = response.access_token;
  accountStatus.textContent = "Importing liked songs and playlists...";
  loginButton.textContent = "Importing...";
  fetch("https://www.googleapis.com/oauth2/v1/userinfo", {
    headers:{Authorization:"Bearer " + token},cache:"no-store"
  }).then(r => r.ok ? r.json() : null).then(user => {
    if (user?.picture) {
      showAvatar(user.picture);
      localStorage.setItem("profileImageUrl",user.picture);
    }
  }).catch(() => {});
  const [likes, lists] = await Promise.allSettled([importLikes(token),importPlaylists(token)]);
  displaySavedPlaylists();
  const summary = [
    likes.status === "fulfilled" ? "New liked songs: " + likes.value : "Likes import failed.",
    lists.status === "fulfilled" ? "New playlists: " + lists.value.count : "Playlist import failed.",
    lists.value?.skipped ? "Unavailable playlists: " + lists.value.skipped : "",
    [likes,lists].some(r => r.status === "rejected") ? "Check YouTube permissions and try again." : ""
  ].filter(Boolean).join("  ");
  loginReady(summary,"Import again with Google");
  if (!accountPanel.open) musicMessage(summary);
}

function setupGoogle() {
  if (!window.google?.accounts?.oauth2) {
    loginReady("Google sign-in could not load. Check your connection and reload.","Reload");
    loginButton.onclick = () => location.reload();
    return;
  }
  try {
    googleClient = google.accounts.oauth2.initTokenClient({
      client_id:CLIENT_IDe,
      scope:"https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/userinfo.profile",
      callback:importAccount,
      error_callback:error => loginReady(error.type === "popup_failed_to_open"
        ? "Allow pop-ups for this site, then try again." : "Sign-in closed. You can try again.")
    });
    loginReady("Import your YouTube playlists and liked songs to this device.");
    loginButton.onclick = () => {
      loginButton.disabled = true;
      accountStatus.textContent = "Continue in the Google window.";
      try { googleClient.requestAccessToken(); }
      catch { loginReady("Could not open Google sign-in. Please try again."); }
    };
  } catch {
    loginReady("Google sign-in is unavailable on this site.","Retry");
    loginButton.onclick = setupGoogle;
  }
}

if (window.google?.accounts?.oauth2) setupGoogle();
else {
  googleScript.addEventListener("load",setupGoogle,{once:true});
  googleScript.addEventListener("error",setupGoogle,{once:true});
  setTimeout(() => { if (!googleClient) setupGoogle(); },10000);
}
