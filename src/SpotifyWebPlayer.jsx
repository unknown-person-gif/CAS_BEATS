import { useEffect, useRef, useState } from "react";

function SpotifyWebPlayer({
  token,
  onReady,
  onStateChange,
  onStatus
}) {
  const playerRef = useRef(null);

  const [deviceId, setDeviceId] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!token) return;

    let cancelled = false;
    let player = null;

    const initializePlayer = () => {
      if (cancelled || !window.Spotify) return;

      if (playerRef.current) return;

      player = new window.Spotify.Player({
        name: "CAS_BEATS",
        volume: 0.7,

        getOAuthToken: callback => {
          callback(token);
        }
      });

      playerRef.current = player;

      player.addListener("ready", ({ device_id }) => {
        if (cancelled) return;

        setDeviceId(device_id);
        setConnected(true);

        onReady?.(device_id);
        onStatus?.("CAS_BEATS Spotify Player is ready!");
      });

      player.addListener("not_ready", () => {
        if (cancelled) return;

        setConnected(false);
        onStatus?.("Spotify player disconnected.");
      });

      player.addListener("player_state_changed", state => {
        if (!cancelled) {
          onStateChange?.(state);
        }
      });

      player.addListener("initialization_error", ({ message }) => {
        onStatus?.(`Player error: ${message}`);
      });

      player.addListener("authentication_error", ({ message }) => {
        onStatus?.(`Authentication error: ${message}`);
      });

      player.addListener("account_error", ({ message }) => {
        onStatus?.(`Account error: ${message}`);
      });

      player.addListener("playback_error", ({ message }) => {
        onStatus?.(`Playback error: ${message}`);
      });

      player.addListener("autoplay_failed", () => {
        onStatus?.("Please activate the player using its button.");
      });

      player.connect().then(success => {
        if (success) {
          onStatus?.("Connecting CAS_BEATS to Spotify...");
        } else {
          onStatus?.("Could not connect the Spotify player.");
        }
      });
    };

    if (window.Spotify) {
      initializePlayer();
    } else {
      window.onSpotifyWebPlaybackSDKReady = initializePlayer;

      const existingScript = document.querySelector(
        'script[src="https://sdk.scdn.co/spotify-player.js"]'
      );

      if (!existingScript) {
        const script = document.createElement("script");

        script.src = "https://sdk.scdn.co/spotify-player.js";
        script.async = true;

        script.onerror = () => {
          onStatus?.("Could not load Spotify Player SDK.");
        };

        document.body.appendChild(script);
      }
    }

    return () => {
      cancelled = true;

      if (player) {
        player.disconnect();
      }

      playerRef.current = null;
      setDeviceId(null);
      setConnected(false);
    };
  }, [token]);

  const activatePlayer = async () => {
    if (!playerRef.current) return;

    try {
      await playerRef.current.activateElement();
      onStatus?.("CAS_BEATS player activated!");
    } catch (error) {
      onStatus?.(error.message);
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