import { useEffect, useRef, useState } from "react";

import {
  FilesetResolver,
  GestureRecognizer,
} from "@mediapipe/tasks-vision";

export default function GestureControl({
  onAction,
  onVolumeChange,
  onClose,
}) {
  const videoRef = useRef(null);
  const recognizerRef = useRef(null);
  const streamRef = useRef(null);
  const animationRef = useRef(null);

  const lastActionRef = useRef({});
  const lastVolumeRef = useRef(-1);
  const lastDetectedRef = useRef("");

  const onActionRef = useRef(onAction);
  const onVolumeChangeRef = useRef(onVolumeChange);

  const [status, setStatus] = useState("Initializing AI...");
  const [detected, setDetected] = useState("No gesture detected");

  // Keep callbacks updated without restarting the camera.
  useEffect(() => {
    onActionRef.current = onAction;
    onVolumeChangeRef.current = onVolumeChange;
  }, [onAction, onVolumeChange]);

  useEffect(() => {
    let active = true;

    function updateDetected(message) {
      if (lastDetectedRef.current !== message) {
        lastDetectedRef.current = message;
        setDetected(message);
      }
    }

    async function initialize() {
      let stream = null;
      let recognizer = null;

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            "Camera access is not supported. Please use HTTPS or localhost."
          );
        }

        setStatus("Requesting camera permission...");

        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });

        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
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

        const modelOptions = {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
          },
          runningMode: "VIDEO",
          numHands: 2,
          minHandDetectionConfidence: 0.6,
          minHandPresenceConfidence: 0.6,
          minTrackingConfidence: 0.6,
        };

        // Try GPU first, then fall back to CPU.
        try {
          recognizer = await GestureRecognizer.createFromOptions(
            vision,
            {
              ...modelOptions,
              baseOptions: {
                ...modelOptions.baseOptions,
                delegate: "GPU",
              },
            }
          );
        } catch (gpuError) {
          console.warn(
            "GPU initialization failed. Trying CPU.",
            gpuError
          );

          recognizer = await GestureRecognizer.createFromOptions(
            vision,
            modelOptions
          );
        }

        if (!active) {
          recognizer.close();
          return;
        }

        recognizerRef.current = recognizer;

        setStatus("AI Ready — Show your hand!");

        detectHands();
      } catch (error) {
        console.error("Gesture initialization error:", error);

        if (recognizer && recognizer !== recognizerRef.current) {
          recognizer.close();
        }

        if (!active) return;

        let message = error.message || "Camera or AI initialization failed.";

        if (error.name === "NotAllowedError") {
          message = "Camera permission denied. Please allow camera access.";
        } else if (error.name === "NotFoundError") {
          message = "No camera was found on this device.";
        } else if (error.name === "NotReadableError") {
          message = "Camera is already being used by another application.";
        }

        setStatus(message);

        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
          streamRef.current = null;
        }

        if (videoRef.current) {
          videoRef.current.srcObject = null;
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

          const gestures = result.gestures || [];
          const landmarks = result.landmarks || [];

          // =================================
          // TWO-HAND VOLUME CONTROL
          // =================================

          // Prioritize two hands so that one-hand
          // commands cannot accidentally trigger.
          if (landmarks.length >= 2) {
            const firstHand = landmarks[0];
            const secondHand = landmarks[1];

            const firstWrist = firstHand[0];
            const secondWrist = secondHand[0];

            const distance = Math.hypot(
              firstWrist.x - secondWrist.x,
              firstWrist.y - secondWrist.y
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

            updateDetected(
              "Two hands detected — Volume control"
            );
          }

          // =================================
          // ONE-HAND GESTURE CONTROL
          // =================================

          else if (landmarks.length === 1) {
            const gesture = gestures[0]?.[0]?.categoryName;

            if (gesture) {
              updateDetected(gesture);

              const actions = {
                Open_Palm: "play",
                Closed_Fist: "pause",
                Thumb_Up: "volumeUp",
                Thumb_Down: "volumeDown",
                Victory: "next",
                Pointing_Up: "previous",
                ILoveYou: "stop",
              };

              const action = actions[gesture];

              if (action) {
                const now = Date.now();

                const last =
                  lastActionRef.current[action] || 0;

                if (now - last >= 1500) {
                  lastActionRef.current[action] = now;

                  onActionRef.current?.(action);
                }
              }
            } else {
              updateDetected("Hand detected — Show a clear gesture");
            }
          }

          // =================================
          // NO HAND DETECTED
          // =================================

          else {
            updateDetected("No hand detected");
          }
        } catch (error) {
          console.error("Gesture detection error:", error);
        }
      }

      if (active) {
        animationRef.current = requestAnimationFrame(detectHands);
      }
    }

    initialize();

    return () => {
      active = false;

      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }

      if (recognizerRef.current) {
        recognizerRef.current.close();
        recognizerRef.current = null;
      }

      if (videoRef.current) {
        videoRef.current.pause();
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

          <button
            type="button"
            onClick={onClose}
            aria-label="Close gesture controls"
          >
            ✕
          </button>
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
          type="button"
          className="close-camera"
          onClick={onClose}
        >
          Turn Off Camera
        </button>

      </div>
    </div>
  );
}