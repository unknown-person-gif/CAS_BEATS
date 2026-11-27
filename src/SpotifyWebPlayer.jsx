import { useEffect, useRef, useState } from "react";

let spotifySDKPromise = null;

// Load Spotify SDK only once
function loadSpotifySDK() {
  if (window.Spotify) {
    return Promise.resolve(window.Spotify);
  }

  if (spotifySDKPromise) {
    return spotifySDKPromise;
  }

  spotifySDKPromise = new Promise((resolve, reject) => {
    window.onSpotifyWebPlaybackSDKReady = () => {
      if (window.Spotify) {
        resolve(window.Spotify);
      } else {
        reject(new Error("Spotify SDK could not initialize."));
      }
    };

    let script = document.querySelector(
      'script[src="https://sdk.scdn.co/spotify-player.js"]'
    );

    if (!script) {
      script = document.createElement("script");
      script.src = "https://sdk.scdn.co/spotify-player.js";
      script.async = true;
      document.body.appendChild(script);
    }

    script.onerror = () => {
      spotifySDKPromise = null;
      reject(new Error("Could not load Spotify Player SDK."));
    };
  });

  return spotifySDKPromise;
}

function SpotifyWebPlayer({
  token,
  onReady,
  onStateChange,
  onStatus,
}) {
  const playerRef = useRef(null);

  const callbacksRef = useRef({
    onReady,
    onStateChange,
    onStatus,
  });

  const [deviceId, setDeviceId] = useState(null);
  const [connected, setConnected] = useState(false);

  // Keep callbacks up to date without restarting the player
  useEffect(() => {
    callbacksRef.current = {
      onReady,
      onStateChange,
      onStatus,
    };
  }, [onReady, onStateChange, onStatus]);

  useEffect(() => {
    if (!token) {
      setDeviceId(null);
      setConnected(false);
      return;
    }

    let cancelled = false;
    let player = null;

    setDeviceId(null);
    setConnected(false);

    const initializePlayer = async () => {
      try {
        const Spotify = await loadSpotifySDK();

        if (cancelled) return;

        player = new Spotify.Player({
          name: "CAS_BEATS",

          volume: 0.7,

          getOAuthToken: (callback) => {
            callback(token);
          },
        });

        playerRef.current = player;

        player.addListener("ready", ({ device_id }) => {
          if (cancelled) return;

          setDeviceId(device_id);
          setConnected(true);

          callbacksRef.current.onReady?.(device_id);

          callbacksRef.current.onStatus?.(
            "CAS_BEATS Spotify Player is ready!"
          );
        });

        player.addListener("not_ready", () => {
          if (cancelled) return;

          setConnected(false);
          setDeviceId(null);

          callbacksRef.current.onStatus?.(
            "Spotify player disconnected."
          );
        });

        player.addListener("player_state_changed", (state) => {
          if (cancelled) return;

          callbacksRef.current.onStateChange?.(state);
        });

        player.addListener("initialization_error", ({ message }) => {
          if (cancelled) return;

          callbacksRef.current.onStatus?.(
            `Player error: ${message}`
          );
        });

        player.addListener("authentication_error", ({ message }) => {
          if (cancelled) return;

          callbacksRef.current.onStatus?.(
            `Authentication error: ${message}`
          );
        });

        player.addListener("account_error", ({ message }) => {
          if (cancelled) return;

          callbacksRef.current.onStatus?.(
            `Account error: ${message}`
          );
        });

        player.addListener("playback_error", ({ message }) => {
          if (cancelled) return;

          callbacksRef.current.onStatus?.(
            `Playback error: ${message}`
          );
        });

        player.addListener("autoplay_failed", () => {
          if (cancelled) return;

          callbacksRef.current.onStatus?.(
            "Please activate the player using its button."
          );
        });

        const success = await player.connect();

        if (cancelled) return;

        if (success) {
          callbacksRef.current.onStatus?.(
            "Connecting CAS_BEATS to Spotify..."
          );
        } else {
          callbacksRef.current.onStatus?.(
            "Could not connect the Spotify player."
          );
        }
      } catch (error) {
        if (cancelled) return;

        callbacksRef.current.onStatus?.(
          error.message || "Spotify player initialization failed."
        );
      }
    };

    initializePlayer();

    return () => {
      cancelled = true;

      if (player) {
        player.disconnect();
      }

      if (playerRef.current === player) {
        playerRef.current = null;
      }
    };
  }, [token]);

  // Activate player after a user click
  const activatePlayer = async () => {
    if (!playerRef.current) return;

    try {
      await playerRef.current.activateElement();

      callbacksRef.current.onStatus?.(
        "CAS_BEATS player activated!"
      );
    } catch (error) {
      callbacksRef.current.onStatus?.(
        error.message || "Could not activate Spotify player."
      );
    }
  };

  if (!token) return null;

  return (
    <div className="spotify-web-player">
      <div>
        <strong>CAS_BEATS Player</strong>

        <p>
          {connected
            ? "Connected to Spotify"
            : "Connecting to Spotify..."}
        </p>
      </div>

      <button
        type="button"
        onClick={activatePlayer}
        disabled={!connected}
      >
        Activate Player
      </button>

      {deviceId && (
        <span>Player ready ✓</span>
      )}
    </div>
  );
}

export default SpotifyWebPlayer;