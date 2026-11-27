
import { useEffect, useRef, useState } from "react";
import {
  FilesetResolver,
  GestureRecognizer
} from "@mediapipe/tasks-vision";

export default function GestureControl({
  onAction,
  onVolumeChange,
  onClose
}) {
  const videoRef = useRef(null);
  const recognizerRef = useRef(null);
  const streamRef = useRef(null);
  const animationRef = useRef(null);

  const lastActionRef = useRef({});
  const lastVolumeRef = useRef(-1);

  const onActionRef = useRef(onAction);
  const onVolumeChangeRef = useRef(onVolumeChange);

  const [status, setStatus] = useState("Initializing AI...");
  const [detected, setDetected] = useState("No gesture detected");

  // Keep callback references updated without restarting the camera.
  useEffect(() => {
    onActionRef.current = onAction;
    onVolumeChangeRef.current = onVolumeChange;
  }, [onAction, onVolumeChange]);

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera access is not supported in this browser.");
        }

        setStatus("Requesting camera permission...");

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 640 },
            height: { ideal: 480 }
          },
          audio: false
        });

        if (!active) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }

        streamRef.current = stream;

        const video = videoRef.current;

        if (!video) {
          throw new Error("Camera preview could not be initialized.");
        }

        video.srcObject = stream;
        await video.play();

        if (!active) return;

        setStatus("Loading AI gesture model...");

        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
        );

        const recognizer = await GestureRecognizer.createFromOptions(
          vision,
          {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
              delegate: "GPU"
            },
            runningMode: "VIDEO",
            numHands: 2,
            minHandDetectionConfidence: 0.6,
            minHandPresenceConfidence: 0.6,
            minTrackingConfidence: 0.6
          }
        );

        if (!active) {
          recognizer.close();
          return;
        }

        recognizerRef.current = recognizer;

        setStatus("AI Ready — Show your hand!");

        detectHands();
      } catch (error) {
        console.error("Gesture initialization error:", error);

        setStatus(
          error.name === "NotAllowedError"
            ? "Camera permission denied. Please allow camera access."
            : "Camera or AI initialization failed."
        );

        if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => track.stop());
          streamRef.current = null;
        }
      }
    }

    function detectHands() {
      if (!active) return;

      const video = videoRef.current;
      const recognizer = recognizerRef.current;

      if (
        video &&
        recognizer &&
        video.readyState >= 2
      ) {
        try {
          const result = recognizer.recognizeForVideo(
            video,
            performance.now()
          );

          const hands = result.gestures || [];
          const landmarks = result.landmarks || [];

          // ONE-HAND GESTURE CONTROLS
          if (hands.length > 0) {
            const gesture = hands[0][0]?.categoryName;

            if (gesture) {
              setDetected(gesture);

              const actions = {
                Open_Palm: "play",
                Closed_Fist: "pause",
                Thumb_Up: "volumeUp",
                Thumb_Down: "volumeDown",
                Victory: "next",
                Pointing_Up: "previous",
                ILoveYou: "stop"
              };

              const action = actions[gesture];

              if (action) {
                const now = Date.now();
                const last =
                  lastActionRef.current[action] || 0;

                if (now - last > 1200) {
                  lastActionRef.current[action] = now;
                  onActionRef.current?.(action);
                }
              }
            }
          } else {
            setDetected("No hand detected");
          }

          // TWO-HAND VOLUME CONTROL
          if (landmarks.length >= 2) {
            const firstHand = landmarks[0][0];
            const secondHand = landmarks[1][0];

            const distance = Math.hypot(
              firstHand.x - secondHand.x,
              firstHand.y - secondHand.y
            );

            const newVolume = Math.max(
              0,
              Math.min(
                100,
                Math.round(((distance - 0.12) / 0.65) * 100)
              )
            );

            if (
              Math.abs(newVolume - lastVolumeRef.current) >= 3
            ) {
              lastVolumeRef.current = newVolume;
              onVolumeChangeRef.current?.(newVolume);
            }

            setDetected("Two hands detected — Volume control");
          }
        } catch (error) {
          console.error("Gesture detection error:", error);
        }
      }

      animationRef.current = requestAnimationFrame(detectHands);
    }

    initialize();

    return () => {
      active = false;

      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }

      if (recognizerRef.current) {
        recognizerRef.current.close();
        recognizerRef.current = null;
      }

      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, []);

  return (
    <div className="gesture-modal">
      <div className="gesture-window">

        <div className="gesture-header">
          <div>
            <h2>CAS_BEATS AI</h2>
            <p>Hand Gesture Recognition</p>
          </div>

          <button onClick={onClose}>✕</button>
        </div>

        <div className="camera-container">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
          />

          <div className="camera-label">
            LIVE CAMERA
          </div>
        </div>

        <div className="ai-status">
          <span className="status-dot"></span>
          {status}
        </div>

        <div className="detected-gesture">
          <h3>Detected Gesture</h3>
          <p>{detected}</p>
        </div>

        <div className="gesture-help">
          <span>🖐️ Play</span>
          <span>✊ Pause</span>
          <span>👍 Volume Up</span>
          <span>👎 Volume Down</span>
          <span>✌️ Next Song</span>
          <span>☝️ Previous Song</span>
          <span>🤟 Stop Music</span>
          <span>👐 Two-Hand Volume</span>
        </div>

        <button
          className="close-camera"
          onClick={onClose}
        >
          Turn Off Camera
        </button>

      </div>
    </div>
  );
}