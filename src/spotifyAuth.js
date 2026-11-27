const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID;


// Automatically detects local or deployed website
const REDIRECT_URI = `${window.location.origin}/callback`;


const SCOPES = [
  "streaming",
  "user-read-email",
  "user-read-private",
  "user-read-playback-state",
  "user-modify-playback-state",
  "user-library-read",
  "playlist-read-private",
  "playlist-read-collaborative",
].join(" ");

function generateRandomString(length) {
  const characters =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

  const values = crypto.getRandomValues(new Uint8Array(length));

  return Array.from(values)
    .map((value) => characters[value % characters.length])
    .join("");
}

async function generateCodeChallenge(verifier) {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);

  const digest = await crypto.subtle.digest("SHA-256", data);

  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

// SPOTIFY LOGIN
export async function loginWithSpotify() {
  if (!CLIENT_ID) {
    throw new Error("Spotify Client ID is missing. Check your environment variables.");
  }

  const verifier = generateRandomString(64);
  const challenge = await generateCodeChallenge(verifier);
  const state = generateRandomString(16);

  sessionStorage.setItem("spotify_verifier", verifier);
  sessionStorage.setItem("spotify_state", state);

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: "code",
    redirect_uri: REDIRECT_URI,
    code_challenge_method: "S256",
    code_challenge: challenge,
    state,
    scope: SCOPES,
  });

  window.location.href =
    `https://accounts.spotify.com/authorize?${params.toString()}`;
}

// SPOTIFY CALLBACK
export async function handleSpotifyCallback() {
  const params = new URLSearchParams(window.location.search);

  const code = params.get("code");
  const returnedState = params.get("state");
  const error = params.get("error");

  if (error) {
    sessionStorage.removeItem("spotify_verifier");
    sessionStorage.removeItem("spotify_state");

    throw new Error(`Spotify login failed: ${error}`);
  }

  if (!code) return null;

  const savedState = sessionStorage.getItem("spotify_state");
  const verifier = sessionStorage.getItem("spotify_verifier");

  if (!savedState || returnedState !== savedState || !verifier) {
    throw new Error(
      "Spotify security verification failed. Please log in again."
    );
  }

  const response = await fetch(
    "https://accounts.spotify.com/api/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT_URI,
        code_verifier: verifier,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error_description ||
      data.error ||
      "Could not connect to Spotify."
    );
  }

  sessionStorage.removeItem("spotify_verifier");
  sessionStorage.removeItem("spotify_state");

  window.history.replaceState({}, document.title, "/");

  return data;
}

// SPOTIFY PROFILE
export async function getSpotifyProfile(accessToken) {
  const response = await fetch(
    "https://api.spotify.com/v1/me",
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!response.ok) {
    throw new Error("Could not load Spotify profile.");
  }

  return response.json();
}

// SPOTIFY PLAYLISTS
export async function getSpotifyPlaylists(accessToken) {
  const response = await fetch(
    "https://api.spotify.com/v1/me/playlists?limit=50",
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!response.ok) {
    const error = await response.json();

    throw new Error(
      error.error?.message || "Could not load Spotify playlists."
    );
  }

  const data = await response.json();

  return data.items || [];
}

// COMMON PLAYBACK REQUEST
async function spotifyPlaybackRequest(
  accessToken,
  endpoint,
  method = "PUT",
  body
) {
  const response = await fetch(
    `https://api.spotify.com/v1/me/player/${endpoint}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }
  );

  if (!response.ok) {
    let message = "Spotify playback command failed.";

    try {
      const error = await response.json();
      message = error.error?.message || message;
    } catch {
      // Keep default error.
    }

    if (response.status === 404) {
      message = "No active Spotify playback device found.";
    }

    if (response.status === 401) {
      message = "Spotify session expired. Please reconnect Spotify.";
    }

    if (response.status === 403) {
      message = "Spotify did not allow this playback command.";
    }

    throw new Error(message);
  }
}

// PLAY
export async function spotifyPlay(accessToken) {
  return spotifyPlaybackRequest(accessToken, "play", "PUT");
}

// PAUSE
export async function spotifyPause(accessToken) {
  return spotifyPlaybackRequest(accessToken, "pause", "PUT");
}

// NEXT
export async function spotifyNext(accessToken) {
  return spotifyPlaybackRequest(accessToken, "next", "POST");
}

// PREVIOUS
export async function spotifyPrevious(accessToken) {
  return spotifyPlaybackRequest(accessToken, "previous", "POST");
}

// VOLUME
export async function spotifySetVolume(accessToken, volume) {
  const safeVolume = Math.max(0, Math.min(100, Math.round(volume)));

  return spotifyPlaybackRequest(
    accessToken,
    `volume?volume_percent=${safeVolume}`,
    "PUT"
  );
}

// CURRENT PLAYBACK STATE
export async function getSpotifyPlaybackState(accessToken) {
  const response = await fetch(
    "https://api.spotify.com/v1/me/player",
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (response.status === 204) return null;

  if (!response.ok) {
    throw new Error("Could not get Spotify playback state.");
  }

  return response.json();
}

// TRANSFER PLAYBACK TO CAS_BEATS
export async function spotifyTransferPlayback(accessToken, deviceId) {
  if (!deviceId) {
    throw new Error("Spotify player device is not ready.");
  }

  const response = await fetch(
    "https://api.spotify.com/v1/me/player",
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        device_ids: [deviceId],
        play: false,
      }),
    }
  );

  if (!response.ok) {
    throw new Error("Could not activate CAS_BEATS as a Spotify device.");
  }
}

// PLAY SPOTIFY PLAYLIST
export async function spotifyPlayPlaylist(
  accessToken,
  playlistUri,
  deviceId
) {
  if (!deviceId) {
    throw new Error("Spotify player device is not ready.");
  }

  if (!playlistUri) {
    throw new Error("Playlist URI is missing.");
  }

  const response = await fetch(
    `https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(deviceId)}`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        context_uri: playlistUri,
      }),
    }
  );

  if (!response.ok) {
    let message = "Could not play this Spotify playlist.";

    try {
      const error = await response.json();
      message = error.error?.message || message;
    } catch {
      // Keep default error.
    }

    throw new Error(message);
  }
}
