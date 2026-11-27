import { useState, useRef, useEffect } from "react";
import GestureControl from "./GestureControl";
import SpotifyWebPlayer from "./SpotifyWebPlayer";

import {
  loginWithSpotify,
  handleSpotifyCallback,
  getSpotifyProfile,
  getSpotifyPlaylists,
  spotifyPlay,
  spotifyPause,
  spotifyNext,
  spotifyPrevious,
  spotifySetVolume,
  spotifyTransferPlayback,
  spotifyPlayPlaylist,
} from "./spotifyAuth";

import {
  Home,
  Library,
  Music2,
  Radio,
  Heart,
  Settings,
  Search,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  Plus,
  Sparkles,
  Hand,
  Disc3,
  Upload,
  Trash2,
  LogIn,
  CheckCircle,
  LogOut,
} from "lucide-react";

import "./App.css";

function App() {
  // GENERAL APP STATES
  const [gestureEnabled, setGestureEnabled] = useState(false);
  const [songs, setSongs] = useState([]);
  const [currentSong, setCurrentSong] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(70);
  const [search, setSearch] = useState("");

  // SPOTIFY STATES
  const [spotifyProfile, setSpotifyProfile] = useState(null);

  const [spotifyToken, setSpotifyToken] = useState(
    sessionStorage.getItem("spotify_access_token")
  );

  const [spotifyStatus, setSpotifyStatus] = useState(
    sessionStorage.getItem("spotify_access_token")
      ? "Spotify Connected!"
      : "Not connected"
  );

  const [spotifyLoading, setSpotifyLoading] = useState(false);

  // SPOTIFY WEB PLAYER STATES
  const [spotifyDeviceId, setSpotifyDeviceId] = useState(null);
  const [spotifyPlaybackState, setSpotifyPlaybackState] = useState(null);

  // SPOTIFY PLAYLIST STATES
  const [spotifyPlaylists, setSpotifyPlaylists] = useState([]);
  const [playlistsLoading, setPlaylistsLoading] = useState(false);
  const [playlistError, setPlaylistError] = useState("");
  const [playingPlaylistId, setPlayingPlaylistId] = useState(null);

  // REFS
  const audioRef = useRef(null);
  const fileRef = useRef(null);
  const songsRef = useRef([]);
  const spotifyVolumeTimerRef = useRef(null);

  // KEEP TRACK OF IMPORTED SONGS
  useEffect(() => {
    songsRef.current = songs;
  }, [songs]);

  // SPOTIFY CALLBACK
  useEffect(() => {
    async function connectSpotify() {
      if (window.location.pathname !== "/callback") return;

      try {
        setSpotifyLoading(true);
        setSpotifyStatus("Connecting to Spotify...");

        const data = await handleSpotifyCallback();

        if (data?.access_token) {
          sessionStorage.setItem(
            "spotify_access_token",
            data.access_token
          );

          setSpotifyToken(data.access_token);
          setSpotifyStatus("Spotify Connected!");
        } else {
          setSpotifyStatus("Spotify login was not completed.");
        }
      } catch (error) {
        console.error("Spotify connection error:", error);
        setSpotifyStatus(error.message);
      } finally {
        setSpotifyLoading(false);
      }
    }

    connectSpotify();
  }, []);

  // LOAD SPOTIFY PROFILE
  useEffect(() => {
    if (!spotifyToken) {
      setSpotifyProfile(null);
      return;
    }

    let cancelled = false;

    async function loadProfile() {
      try {
        const profile = await getSpotifyProfile(spotifyToken);

        if (!cancelled) {
          setSpotifyProfile(profile);
          setSpotifyStatus("Spotify Connected!");
        }
      } catch (error) {
        console.error("Spotify profile error:", error);

        if (!cancelled) {
          setSpotifyStatus(error.message);
        }
      }
    }

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, [spotifyToken]);

  // LOAD SPOTIFY PLAYLISTS
  useEffect(() => {
    if (!spotifyToken) {
      setSpotifyPlaylists([]);
      setPlaylistError("");
      return;
    }

    let cancelled = false;

    async function loadPlaylists() {
      try {
        setPlaylistsLoading(true);
        setPlaylistError("");

        const playlists = await getSpotifyPlaylists(spotifyToken);

        if (!cancelled) {
          setSpotifyPlaylists(playlists);
        }
      } catch (error) {
        console.error("Spotify playlist error:", error);

        if (!cancelled) {
          setPlaylistError(error.message);
        }
      } finally {
        if (!cancelled) {
          setPlaylistsLoading(false);
        }
      }
    }

    loadPlaylists();

    return () => {
      cancelled = true;
    };
  }, [spotifyToken]);

  // CLEAN UP SPOTIFY VOLUME TIMER
  useEffect(() => {
    return () => {
      clearTimeout(spotifyVolumeTimerRef.current);
    };
  }, []);

  // SPOTIFY LOGIN
  const connectSpotify = async () => {
    try {
      await loginWithSpotify();
    } catch (error) {
      console.error("Spotify login error:", error);
      setSpotifyStatus(error.message);
    }
  };

  // SPOTIFY LOGOUT
  const disconnectSpotify = () => {
    sessionStorage.removeItem("spotify_access_token");

    setSpotifyToken(null);
    setSpotifyProfile(null);
    setSpotifyPlaylists([]);
    setSpotifyDeviceId(null);
    setSpotifyPlaybackState(null);
    setPlayingPlaylistId(null);
    setPlaylistError("");
    setIsPlaying(false);
    setSpotifyStatus("Not connected");
  };

  // WHEN CAS_BEATS SPOTIFY PLAYER IS READY
  const handleSpotifyPlayerReady = async (deviceId) => {
    setSpotifyDeviceId(deviceId);
    setSpotifyStatus("CAS_BEATS player found. Activating Spotify...");

    try {
      await spotifyTransferPlayback(spotifyToken, deviceId);

      setSpotifyStatus(
        "CAS_BEATS is ready! Choose a playlist to start listening."
      );
    } catch (error) {
      console.error("Spotify device transfer error:", error);
      setSpotifyStatus(error.message);
    }
  };

  // RECEIVE SPOTIFY PLAYBACK UPDATES
  const handleSpotifyStateChange = (state) => {
    setSpotifyPlaybackState(state);

    if (!state) {
      setIsPlaying(false);
      return;
    }

    setIsPlaying(!state.paused);
  };

  // PLAY A SPOTIFY PLAYLIST INSIDE CAS_BEATS
  const handlePlaylistPlay = async (playlist) => {
    if (!spotifyToken) {
      setSpotifyStatus("Please connect Spotify first.");
      return;
    }

    if (!spotifyDeviceId) {
      setSpotifyStatus(
        "CAS_BEATS player is still connecting. Please wait a moment."
      );
      return;
    }

    try {
      setPlayingPlaylistId(playlist.id);
      setSpotifyStatus(`Starting ${playlist.name}...`);

      const playlistUri =
        playlist.uri || `spotify:playlist:${playlist.id}`;

      await spotifyPlayPlaylist(
        spotifyToken,
        playlistUri,
        spotifyDeviceId
      );

      setSpotifyStatus(`Now playing: ${playlist.name}`);
    } catch (error) {
      console.error("Spotify playlist playback error:", error);
      setSpotifyStatus(error.message);
      setPlayingPlaylistId(null);
    }
  };

  // SEND COMMAND TO SPOTIFY
  const sendSpotifyCommand = async (command) => {
    if (!spotifyToken) return false;

    try {
      await command(spotifyToken);
      return true;
    } catch (error) {
      console.error("Spotify playback error:", error);
      setSpotifyStatus(error.message);
      return false;
    }
  };

  // GESTURE CONTROLS
  const handleGestureAction = async (action) => {
    if (spotifyToken) {
      switch (action) {
        case "play":
          await sendSpotifyCommand(spotifyPlay);
          break;

        case "pause":
        case "stop":
          await sendSpotifyCommand(spotifyPause);
          break;

        case "next":
          await sendSpotifyCommand(spotifyNext);
          break;

        case "previous":
          await sendSpotifyCommand(spotifyPrevious);
          break;

        case "volumeUp": {
          const newVolume = Math.min(100, volume + 5);
          setVolume(newVolume);

          await sendSpotifyCommand((token) =>
            spotifySetVolume(token, newVolume)
          );
          break;
        }

        case "volumeDown": {
          const newVolume = Math.max(0, volume - 5);
          setVolume(newVolume);

          await sendSpotifyCommand((token) =>
            spotifySetVolume(token, newVolume)
          );
          break;
        }

        default:
          break;
      }

      return;
    }

    // LOCAL MUSIC CONTROLS
    switch (action) {
      case "play":
        if (!currentSong && songs.length > 0) {
          playSong(songs[0]);
        } else if (audioRef.current) {
          audioRef.current
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => setIsPlaying(false));
        }
        break;

      case "pause":
        audioRef.current?.pause();
        setIsPlaying(false);
        break;

      case "next":
        nextSong();
        break;

      case "previous":
        previousSong();
        break;

      case "volumeUp":
        setVolume((value) => Math.min(100, value + 5));
        break;

      case "volumeDown":
        setVolume((value) => Math.max(0, value - 5));
        break;

      case "stop":
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
        }

        setIsPlaying(false);
        break;

      default:
        break;
    }
  };

  // TWO-HAND VOLUME CONTROL
  const handleGestureVolume = (value) => {
    const safeVolume = Math.max(0, Math.min(100, Math.round(value)));

    setVolume(safeVolume);

    if (spotifyToken) {
      clearTimeout(spotifyVolumeTimerRef.current);

      spotifyVolumeTimerRef.current = setTimeout(() => {
        sendSpotifyCommand((token) =>
          spotifySetVolume(token, safeVolume)
        );
      }, 400);
    }
  };

  // IMPORT MUSIC
  const importSongs = (event) => {
    const files = Array.from(event.target.files || []);

    const imported = files
      .filter(
        (file) =>
          file.type.startsWith("audio/") ||
          file.name.toLowerCase().endsWith(".webm")
      )
      .map((file) => ({
        id: crypto.randomUUID(),
        name: file.name.replace(/\.[^/.]+$/, ""),
        file,
        url: URL.createObjectURL(file),
      }));

    setSongs((previous) => [...previous, ...imported]);

    event.target.value = "";
  };

  // PLAY LOCAL SONG
  const playSong = (song) => {
    if (!audioRef.current) return;

    if (currentSong?.id === song.id) {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));

      return;
    }

    audioRef.current.src = song.url;
    audioRef.current.volume = volume / 100;

    audioRef.current
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));

    setCurrentSong(song);
  };

  // PLAY / PAUSE LOCAL MUSIC
  const togglePlay = () => {
    if (!audioRef.current) return;

    if (!currentSong && songs.length > 0) {
      playSong(songs[0]);
      return;
    }

    if (audioRef.current.paused) {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      audioRef.current.pause();
      setIsPlaying(false);
    }
  };

  // NEXT LOCAL SONG
  const nextSong = () => {
    if (!songs.length) return;

    const index = songs.findIndex(
      (song) => song.id === currentSong?.id
    );

    const next = songs[(index + 1) % songs.length];

    playSong(next);
  };

  // PREVIOUS LOCAL SONG
  const previousSong = () => {
    if (!songs.length) return;

    const index = songs.findIndex(
      (song) => song.id === currentSong?.id
    );

    const previous =
      songs[(index - 1 + songs.length) % songs.length];

    playSong(previous);
  };

  // CHANGE VOLUME
  const changeVolume = (event) => {
    const value = Number(event.target.value);

    setVolume(value);

    if (spotifyToken) {
      clearTimeout(spotifyVolumeTimerRef.current);

      spotifyVolumeTimerRef.current = setTimeout(() => {
        sendSpotifyCommand((token) =>
          spotifySetVolume(token, value)
        );
      }, 300);
    }
  };

  // REMOVE LOCAL SONG
  const removeSong = (id) => {
    const song = songs.find((item) => item.id === id);

    if (!song) return;

    if (currentSong?.id === id) {
      audioRef.current?.pause();

      if (audioRef.current) {
        audioRef.current.src = "";
      }

      setCurrentSong(null);
      setIsPlaying(false);
    }

    URL.revokeObjectURL(song.url);

    setSongs((previous) =>
      previous.filter((item) => item.id !== id)
    );
  };

  // APPLY VOLUME TO LOCAL AUDIO
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume / 100;
    }
  }, [volume]);

  // AUTO NEXT LOCAL SONG
  useEffect(() => {
    const audio = audioRef.current;

    if (!audio) return;

    const handleEnded = () => {
      if (songs.length > 0) {
        nextSong();
      }
    };

    audio.addEventListener("ended", handleEnded);

    return () => {
      audio.removeEventListener("ended", handleEnded);
    };
  }, [songs, currentSong]);

  // CLEANUP IMPORTED MUSIC
  useEffect(() => {
    return () => {
      songsRef.current.forEach((song) => {
        URL.revokeObjectURL(song.url);
      });
    };
  }, []);

  // SEARCH SONGS
  const filteredSongs = songs.filter((song) =>
    song.name.toLowerCase().includes(search.toLowerCase())
  );

  // CURRENT SPOTIFY TRACK
  const spotifyTrack =
    spotifyPlaybackState?.track_window?.current_track || null;

  const spotifyTrackImage =
    spotifyTrack?.album?.images?.[0]?.url || null;

  const spotifyArtist =
    spotifyTrack?.artists?.map((artist) => artist.name).join(", ") ||
    "Spotify";

  return (
    <div className="app">
      <audio ref={audioRef} />

      {/* FILE IMPORT */}
      <input
        type="file"
        accept="audio/*,video/webm,.webm"
        multiple
        ref={fileRef}
        hidden
        onChange={importSongs}
      />

      {/* SIDEBAR */}
      <aside className="sidebar">
        <h1 className="logo">
          CAS<span>_BEATS</span>
        </h1>

        <p className="menu-title">MENU</p>

        <nav>
          <a className="active">
            <Home /> Home
          </a>

          <a>
            <Library /> My Library
          </a>

          <a>
            <Music2 /> Playlists
          </a>

          <a>
            <Heart /> Favourites
          </a>

          <a>
            <Radio /> Spotify
          </a>
        </nav>

        {/* GESTURE CARD */}
        <div className="gesture-card">
          <Hand size={30} />

          <h3>Gesture Control</h3>

          <p>Control music with your hands.</p>

          <button onClick={() => setGestureEnabled(true)}>
            ✋ Gesture Mode
          </button>
        </div>

        <a className="settings">
          <Settings /> Settings
        </a>
      </aside>

      {/* MAIN CONTENT */}
      <main className="main">
        <header>
          <div>
            <p className="subtitle">
              YOUR PERSONAL MUSIC UNIVERSE
            </p>

            <h2>
              Feel the <span>Music.</span>
            </h2>
          </div>

          <div className="header-actions">
            {/* SEARCH */}
            <div className="search">
              <Search />

              <input
                placeholder="Search your songs..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>

            {/* SPOTIFY CONNECTION */}
            <button
              className="spotify-connect"
              onClick={
                spotifyToken
                  ? disconnectSpotify
                  : connectSpotify
              }
              disabled={spotifyLoading}
            >
              {spotifyLoading ? (
                "Connecting..."
              ) : spotifyToken ? (
                <>
                  <LogOut size={18} />
                  Disconnect
                </>
              ) : (
                <>
                  <LogIn size={18} />
                  Connect Spotify
                </>
              )}
            </button>

            {/* SPOTIFY PROFILE */}
            {spotifyProfile && (
              <div className="spotify-profile">
                {spotifyProfile.images?.[0]?.url ? (
                  <img
                    src={spotifyProfile.images[0].url}
                    alt="Spotify profile"
                  />
                ) : (
                  <div className="profile-placeholder">
                    <Music2 size={20} />
                  </div>
                )}

                <span>
                  {spotifyProfile.display_name || "Spotify User"}
                </span>
              </div>
            )}
          </div>
        </header>

        {/* SPOTIFY STATUS */}
        <div className="spotify-status">
          {spotifyToken ? (
            <CheckCircle size={18} />
          ) : (
            <Radio size={18} />
          )}

          <span>{spotifyStatus}</span>
        </div>

        {/* SPOTIFY WEB PLAYER */}
        {spotifyToken && (
          <SpotifyWebPlayer
            token={spotifyToken}
            onReady={handleSpotifyPlayerReady}
            onStateChange={handleSpotifyStateChange}
            onStatus={setSpotifyStatus}
          />
        )}

        {/* HERO SECTION */}
        <section className="hero">
          <div>
            <span className="badge">
              <Sparkles size={15} />
              NEXT GENERATION MUSIC
            </span>

            <h1>
              Music without
              <br />
              boundaries.
            </h1>

            <p>
              Your music. Your gestures. Your world.
              Experience music in a completely new way.
            </p>

            <button
              className="primary"
              onClick={() => fileRef.current?.click()}
            >
              <Upload size={18} />
              Import Music
            </button>
          </div>

          <div className="hero-disc">
            <Disc3 size={155} strokeWidth={0.7} />
          </div>
        </section>

        {/* MUSIC LIBRARY */}
        <section className="section">
          <div className="section-heading">
            <h2>My Music Library</h2>

            <button
              className="upload"
              onClick={() => fileRef.current?.click()}
            >
              <Plus size={18} />
              Import Songs
            </button>
          </div>

          {filteredSongs.length === 0 ? (
            <div className="empty-library">
              <Music2 size={45} />

              <h3>
                {songs.length === 0
                  ? "Your library is waiting!"
                  : "No matching songs found"}
              </h3>

              <p>
                Import your favourite songs and enjoy your music.
              </p>

              <button
                className="primary"
                onClick={() => fileRef.current?.click()}
              >
                <Upload size={18} />
                Choose Music
              </button>
            </div>
          ) : (
            <div className="song-list">
              {filteredSongs.map((song) => (
                <div
                  className={`song-item ${
                    currentSong?.id === song.id ? "selected" : ""
                  }`}
                  key={song.id}
                >
                  <div className="song-icon">
                    <Music2 />
                  </div>

                  <div className="song-info">
                    <h4>{song.name}</h4>
                    <p>Local Music</p>
                  </div>

                  <button
                    className="song-play"
                    onClick={() => playSong(song)}
                    aria-label={`Play ${song.name}`}
                  >
                    {currentSong?.id === song.id && isPlaying ? (
                      <Pause size={19} />
                    ) : (
                      <Play size={19} />
                    )}
                  </button>

                  <button
                    className="delete-song"
                    onClick={() => removeSong(song.id)}
                    aria-label={`Remove ${song.name}`}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* SPOTIFY PLAYLIST DASHBOARD */}
        <section className="section spotify-playlists">
          <div className="section-heading">
            <div>
              <h2>My Spotify Playlists 🎵</h2>
              <p>Your personal music collection</p>
            </div>
          </div>

          {!spotifyToken ? (
            <div className="empty-library">
              <Radio size={40} />

              <h3>Connect Spotify first</h3>

              <p>
                Connect your Spotify account to see your playlists.
              </p>
            </div>
          ) : playlistsLoading ? (
            <div className="empty-library">
              <Disc3 size={40} />
              <h3>Loading your playlists...</h3>
            </div>
          ) : playlistError ? (
            <div className="empty-library">
              <Radio size={40} />

              <h3>Unable to load playlists</h3>

              <p>{playlistError}</p>
            </div>
          ) : spotifyPlaylists.length === 0 ? (
            <div className="empty-library">
              <Music2 size={40} />

              <h3>No playlists found</h3>

              <p>
                Create or follow some playlists on Spotify.
              </p>
            </div>
          ) : (
            <div className="spotify-playlist-grid">
              {spotifyPlaylists.map((playlist) => (
                <button
                  type="button"
                  className="spotify-playlist-card"
                  key={playlist.id}
                  onClick={() => handlePlaylistPlay(playlist)}
                  disabled={!spotifyDeviceId}
                  title={
                    spotifyDeviceId
                      ? `Play ${playlist.name}`
                      : "Waiting for CAS_BEATS player..."
                  }
                >
                  <div className="playlist-cover">
                    {playlist.images?.[0]?.url ? (
                      <img
                        src={playlist.images[0].url}
                        alt={playlist.name}
                      />
                    ) : (
                      <Disc3 size={65} />
                    )}
                  </div>

                  <h3>{playlist.name}</h3>

                  <p>
                    {playlist.items?.total ??
                      playlist.tracks?.total ??
                      0}{" "}
                    songs
                  </p>

                  <span className="playlist-open">
                    {playingPlaylistId === playlist.id
                      ? "Selected ✓"
                      : "▶ Play in CAS_BEATS"}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* MUSIC CONNECTIONS */}
        <section className="section">
          <h2>Connect Your Music</h2>

          <div className="cards">
            <div className="music-card">
              <div className="cover purple">♫</div>

              <h3>My Music</h3>

              <p>{songs.length} songs imported</p>
            </div>

            <div className="music-card">
              <div className="cover blue">♪</div>

              <h3>Spotify</h3>

              <p>{spotifyStatus}</p>

              {spotifyProfile && (
                <p>
                  Welcome, {spotifyProfile.display_name}!
                </p>
              )}

              <button
                onClick={
                  spotifyToken
                    ? disconnectSpotify
                    : connectSpotify
                }
              >
                {spotifyToken
                  ? "Disconnect Spotify"
                  : "Connect Spotify"}
              </button>
            </div>

            <div className="music-card">
              <div className="cover pink">♡</div>

              <h3>Favourites</h3>

              <p>Your favourite tracks</p>
            </div>
          </div>
        </section>

        {/* GESTURE EXPERIENCE */}
        <section className="section">
          <h2>Gesture Experience</h2>

          <div className="gesture-banner">
            <Hand size={45} />

            <div>
              <h3>CAS_BEATS AI Gesture Control</h3>

              <p>
                Your webcam recognizes hand gestures.
                Control your music without touching your device.
              </p>
            </div>

            <button onClick={() => setGestureEnabled(true)}>
              Activate Camera
            </button>
          </div>
        </section>
      </main>

      {/* BOTTOM MUSIC PLAYER */}
      <footer className="player">
        <div className="track">
          {spotifyToken && spotifyTrackImage ? (
            <img
              src={spotifyTrackImage}
              alt={spotifyTrack?.name || "Spotify album artwork"}
              className="track-artwork"
            />
          ) : (
            <Disc3 size={38} />
          )}

          <div>
            <h4>
              {spotifyToken && spotifyTrack
                ? spotifyTrack.name
                : currentSong?.name || "CAS_BEATS"}
            </h4>

            <p>
              {spotifyToken && spotifyTrack
                ? spotifyArtist
                : currentSong
                  ? "Local Music"
                  : "Select a song to begin"}
            </p>
          </div>
        </div>

        {/* PLAYER CONTROLS */}
        <div className="controls">
          <button
            onClick={() => {
              if (spotifyToken) {
                sendSpotifyCommand(spotifyPrevious);
              } else {
                previousSong();
              }
            }}
            aria-label="Previous song"
          >
            <SkipBack />
          </button>

          <button
            className="play-button"
            onClick={() => {
              if (spotifyToken) {
                sendSpotifyCommand(
                  isPlaying ? spotifyPause : spotifyPlay
                );
              } else {
                togglePlay();
              }
            }}
            aria-label={isPlaying ? "Pause" : "Play"}
          >
            {isPlaying ? (
              <Pause fill="currentColor" />
            ) : (
              <Play fill="currentColor" />
            )}
          </button>

          <button
            onClick={() => {
              if (spotifyToken) {
                sendSpotifyCommand(spotifyNext);
              } else {
                nextSong();
              }
            }}
            aria-label="Next song"
          >
            <SkipForward />
          </button>
        </div>

        {/* VOLUME */}
        <div className="volume">
          <Volume2 />

          <input
            type="range"
            min="0"
            max="100"
            value={volume}
            onChange={changeVolume}
          />
        </div>
      </footer>

      {/* WEBCAM GESTURE CONTROL */}
      {gestureEnabled && (
        <GestureControl
          onAction={handleGestureAction}
          onVolumeChange={handleGestureVolume}
          onClose={() => setGestureEnabled(false)}
        />
      )}
    </div>
  );
}

export default App;