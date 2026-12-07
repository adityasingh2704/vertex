import { useEffect, useState, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { useToastStore } from '@/components/ui/Toast';
import { getProctoringSocketUrl } from '@/lib/api';

interface ProctoringConfig {
  assignmentId: string;
  examId: string;
  enableProctoring: boolean;
  onTerminate: (reason: string) => void;
  candidateName: string;
  initialTrustScore?: number;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
}

export function useProctoring({
  assignmentId,
  examId,
  enableProctoring,
  onTerminate,
  candidateName,
  initialTrustScore,
  videoRef: externalVideoRef,
}: ProctoringConfig) {
  const { addToast } = useToastStore();
  const [trustScore, setTrustScore] = useState(typeof initialTrustScore === 'number' ? initialTrustScore : 100);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof initialTrustScore === 'number') {
      setTrustScore(initialTrustScore);
    }
  }, [initialTrustScore]);

  const socketRef = useRef<Socket | null>(null);
  const keypressTimesRef = useRef<number[]>([]);
  const lastKeyTimeRef = useRef<number>(0);
  const lastToastRef = useRef<{ msg: string; time: number }>({ msg: '', time: 0 });
  const lastIncidentTimeRef = useRef<Record<string, number>>({});
  const isRequestingMediaRef = useRef<boolean>(false);
  const onTerminateRef = useRef(onTerminate);
  const addToastRef = useRef(addToast);
  const candidateNameRef = useRef(candidateName);
  const examIdRef = useRef(examId);

  useEffect(() => {
    onTerminateRef.current = onTerminate;
    addToastRef.current = addToast;
    candidateNameRef.current = candidateName;
    examIdRef.current = examId;
  }, [onTerminate, addToast, candidateName, examId]);

  useEffect(() => {
    const effectiveId = assignmentId || examId;
    if (!enableProctoring || !effectiveId) return;

    const wsUrl = getProctoringSocketUrl();
    const token = typeof window !== 'undefined' ? localStorage.getItem('xe_access_token') : null;
    const socket = io(wsUrl, { auth: { token } });
    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('🔌 Connected to proctoring websocket');
      socket.emit('join-room', {
        assignmentId: effectiveId,
        examId: examIdRef.current,
        candidateName: candidateNameRef.current,
        role: 'candidate',
      });
    });

    // Handle warning from proctor or system
    socket.on('receive-warning', (data: { message: string; assignmentId?: string; manual?: boolean }) => {
      if (data.assignmentId && data.assignmentId !== effectiveId && data.assignmentId !== assignmentId && data.assignmentId !== examIdRef.current) {
        return;
      }
      setWarningMessage(data.message);
      const now = Date.now();
      if (lastToastRef.current.msg === data.message && now - lastToastRef.current.time < 3000) {
        return;
      }
      lastToastRef.current = { msg: data.message, time: now };
      addToastRef.current(data.message, 'warning');
    });

    // Handle session termination
    socket.on('force-terminate', (data: { reason: string; assignmentId?: string; manual?: boolean }) => {
      if (data.assignmentId && data.assignmentId !== effectiveId && data.assignmentId !== assignmentId && data.assignmentId !== examIdRef.current) {
        return;
      }
      stopAllTracks();
      onTerminateRef.current(data.reason);
      addToastRef.current(`Exam Terminated: ${data.reason}`, 'error');
    });

    socket.on('trust-score-updated', (data: { trustScore: number; assignmentId?: string }) => {
      if (data.assignmentId && data.assignmentId !== effectiveId && data.assignmentId !== assignmentId) {
        return;
      }
      setTrustScore(data.trustScore);
    });

    // ── Client Security Event Listeners ──
    const COOLDOWN_MS: Record<string, number> = {
      DEVTOOLS_OPENED: 30000,
      IMPLAUSIBLE_TYPING_SPEED: 15000,
      TAB_SWITCH: 5000,
      WINDOW_FOCUS_LOST: 5000,
      CAMERA_DISCONNECTED: 30000,
      CAMERA_UNAVAILABLE: 30000,
      CAMERA_COVERED: 20000,
      FACE_ABSENCE: 15000,
      MULTIPLE_FACES: 15000,
      FULLSCREEN_EXIT: 10000,
    };

    const showLocalToast = (msg: string, variant: 'warning' | 'error' | 'info' | 'success') => {
      const now = Date.now();
      if (lastToastRef.current.msg === msg && now - lastToastRef.current.time < 3000) {
        return;
      }
      lastToastRef.current = { msg, time: now };
      addToastRef.current(msg, variant);
    };

    // 1. Tab Switching & Window Focus Check
    const handleVisibilityChange = () => {
      if (document.hidden && !isRequestingMediaRef.current) {
        reportIncident('TAB_SWITCH', 'HIGH', 1.0);
      }
    };

    const handleWindowBlur = () => {
      if (document.hidden || isRequestingMediaRef.current) return;
      const lastTabSwitch = lastIncidentTimeRef.current['TAB_SWITCH'] || 0;
      if (Date.now() - lastTabSwitch < 2500) return;
      reportIncident('WINDOW_FOCUS_LOST', 'MEDIUM', 0.9);
    };

    // 2. Context Menu & Right Click
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      reportIncident('RIGHT_CLICK_ATTEMPT', 'LOW', 0.95);
      showLocalToast('Right-click is disabled during proctored assessments.', 'warning');
    };

    // 3. Copy & Paste Blocking
    const handleClipboardEvent = (e: ClipboardEvent) => {
      e.preventDefault();
      reportIncident('CLIPBOARD_ACCESS', 'HIGH', 1.0);
      showLocalToast('Copy/Paste actions are disabled and flagged.', 'error');
    };

    // 4. Keyboard Security Shortcuts
    const handleKeyDown = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.ctrlKey || e.metaKey;

      // Prevent PrintScreen key
      if (e.key === 'PrintScreen') {
        e.preventDefault();
        reportIncident('PRINTSCREEN_ATTEMPT', 'HIGH', 1.0);
        showLocalToast('Screenshots are strictly prohibited.', 'error');
      }

      // Block Ctrl+C, Ctrl+V, Ctrl+P, Ctrl+U, Ctrl+Shift+I (inspect)
      if (isCmdOrCtrl && ['c', 'v', 'p', 'u', 'i'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        reportIncident('KEYBOARD_BYPASS_ATTEMPT', 'MEDIUM', 0.95);
        showLocalToast('Action blocked: Security shortcut disabled.', 'warning');
      }

      // Keystroke dynamics analysis (ignore key repeat and non-typing keys)
      if (e.repeat || e.key.length !== 1) return;
      const now = Date.now();
      if (lastKeyTimeRef.current > 0) {
        const diff = now - lastKeyTimeRef.current;
        if (diff > 5 && diff < 5000) {
          keypressTimesRef.current.push(diff);
        }

        // Keep last 20 keystrokes for typing speed review
        if (keypressTimesRef.current.length >= 20) {
          if (keypressTimesRef.current.length > 20) {
            keypressTimesRef.current.shift();
          }
          // Calculate average typing interval in milliseconds
          const avgInterval = keypressTimesRef.current.reduce((a, b) => a + b, 0) / keypressTimesRef.current.length;
          // If interval is below 35ms, it indicates automated/scripted input
          if (avgInterval < 35) {
            keypressTimesRef.current = [];
            reportIncident('IMPLAUSIBLE_TYPING_SPEED', 'HIGH', 0.98);
            showLocalToast('Security notice: Implausible typing speed detected.', 'error');
          }
        }
      }
      lastKeyTimeRef.current = now;
    };

    // Attach listeners
    let wasFullscreen = !!document.fullscreenElement;
    const handleFullscreenChange = () => {
      const isNowFullscreen = !!document.fullscreenElement;
      if (wasFullscreen && !isNowFullscreen) {
        reportIncident('FULLSCREEN_EXIT', 'MEDIUM', 0.95);
        showLocalToast('Exiting fullscreen is flagged during proctored assessments.', 'warning');
      }
      wasFullscreen = isNowFullscreen;
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleClipboardEvent);
    document.addEventListener('cut', handleClipboardEvent);
    document.addEventListener('paste', handleClipboardEvent);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    // 5. DevTools open check
    const devtoolsInterval = setInterval(() => {
      const threshold = 200;
      if (
        window.outerWidth - window.innerWidth > threshold ||
        window.outerHeight - window.innerHeight > threshold
      ) {
        reportIncident('DEVTOOLS_OPENED', 'HIGH', 1.0);
      }
    }, 5000);

    // 6. Real Live Webcam Stream & Periodic Base64 Frame Transmitter
    let webcamStream: MediaStream | null = null;
    const videoEl = document.createElement('video');
    videoEl.autoplay = true;
    videoEl.playsInline = true;
    videoEl.muted = true;

    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;

    let frameInterval: NodeJS.Timeout | null = null;

    // 7. Live Screen Recording Track & Frame Transmitter
    let screenStream: MediaStream | null = null;
    const screenVideoEl = document.createElement('video');
    screenVideoEl.autoplay = true;
    screenVideoEl.playsInline = true;
    screenVideoEl.muted = true;

    const screenCanvas = document.createElement('canvas');
    screenCanvas.width = 640;
    screenCanvas.height = 360;

    let screenInterval: NodeJS.Timeout | null = null;

    let mediaGraceTimeout: ReturnType<typeof setTimeout> | null = null;
    const startFeed = async () => {
      isRequestingMediaRef.current = true;
      try {
        webcamStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        videoEl.srcObject = webcamStream;
        await videoEl.play().catch(() => { });
        if (externalVideoRef?.current) {
          externalVideoRef.current.srcObject = webcamStream;
          externalVideoRef.current.play().catch(() => { });
        }
        if (webcamStream.getVideoTracks()[0]) {
          webcamStream.getVideoTracks()[0].onended = () => {
            reportIncident('CAMERA_DISCONNECTED', 'HIGH', 1.0);
          };
        }
      } catch (err) {
        console.warn('Webcam permission denied or hardware unavailable:', err);
        reportIncident('CAMERA_UNAVAILABLE', 'HIGH', 1.0);
        showLocalToast('Webcam access is required for proctoring.', 'error');
      } finally {
        startRealVideoStreaming();
      }

      try {
        if (navigator.mediaDevices && (navigator.mediaDevices as any).getDisplayMedia) {
          screenStream = await (navigator.mediaDevices as any).getDisplayMedia({
            video: true,
            audio: false,
          });
          screenVideoEl.srcObject = screenStream;
          await screenVideoEl.play().catch(() => { });

          screenInterval = setInterval(() => {
            const ctx = screenCanvas.getContext('2d');
            if (ctx && screenVideoEl.readyState >= 2) {
              ctx.drawImage(screenVideoEl, 0, 0, screenCanvas.width, screenCanvas.height);
              const screenBase64 = screenCanvas.toDataURL('image/jpeg', 0.6);
              if (socketRef.current) {
                socketRef.current.emit('candidate-screen-frame', {
                  assignmentId: effectiveId,
                  candidateName: candidateNameRef.current,
                  examId: examIdRef.current,
                  screenScreenshot: screenBase64,
                });
              }
            }
          }, 2500);

          if (screenStream && screenStream.getVideoTracks()[0]) {
            screenStream.getVideoTracks()[0].onended = () => {
              if (screenInterval) clearInterval(screenInterval);
            };
          }
        }
      } catch (err) {
        console.warn('Screen stream prompt skipped or restricted:', err);
      } finally {
        mediaGraceTimeout = setTimeout(() => {
          isRequestingMediaRef.current = false;
        }, 2500);
      }
    };
    startFeed();

    let consecutiveNoFace = 0;
    const faceDetector =
      typeof window !== 'undefined' && 'FaceDetector' in window
        ? new (window as any).FaceDetector({ fastMode: true, maxDetectedFaces: 4 })
        : null;

    const startRealVideoStreaming = () => {
      // Capture & transmit real candidate webcam video frame every 2.5 seconds
      frameInterval = setInterval(async () => {
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx || videoEl.readyState < 2 || videoEl.videoWidth === 0) {
          return;
        }

        // Keep external preview element synced if it mounted after stream started
        if (externalVideoRef?.current && webcamStream && externalVideoRef.current.srcObject !== webcamStream) {
          externalVideoRef.current.srcObject = webcamStream;
          externalVideoRef.current.play().catch(() => { });
        }

        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

        // Real frame brightness / occlusion check (detect covered or pitch-black camera)
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let sum = 0;
        let sumSq = 0;
        let samples = 0;
        for (let i = 0; i < imgData.length; i += 64) {
          const lum = 0.299 * imgData[i] + 0.587 * imgData[i + 1] + 0.114 * imgData[i + 2];
          sum += lum;
          sumSq += lum * lum;
          samples++;
        }
        const meanLum = samples > 0 ? sum / samples : 0;
        const variance = samples > 0 ? sumSq / samples - meanLum * meanLum : 0;
        if (meanLum < 12 && variance < 15) {
          reportIncident('CAMERA_COVERED', 'HIGH', 0.95);
        }

        // Real browser FaceDetector check when supported (Chromium)
        if (faceDetector) {
          try {
            const faces = await faceDetector.detect(canvas);
            if (faces.length === 0) {
              consecutiveNoFace++;
              if (consecutiveNoFace >= 2) {
                reportIncident('FACE_ABSENCE', 'MEDIUM', 0.85);
              }
            } else {
              consecutiveNoFace = 0;
              if (faces.length > 1) {
                reportIncident('MULTIPLE_FACES', 'HIGH', 0.92);
              }
            }
          } catch { }
        }

        const frameBase64 = canvas.toDataURL('image/jpeg', 0.6);

        // Emit live candidate webcam video frame to proctor dashboard
        if (socketRef.current) {
          socketRef.current.emit('candidate-video-frame', {
            assignmentId: effectiveId,
            candidateName: candidateNameRef.current,
            examId: examIdRef.current,
            screenshot: frameBase64,
          });
        }
      }, 2500);
    };

    const stopAllTracks = () => {
      if (frameInterval) clearInterval(frameInterval);
      if (screenInterval) clearInterval(screenInterval);
      if (webcamStream) {
        webcamStream.getTracks().forEach((t) => t.stop());
      }
      if (screenStream) {
        screenStream.getTracks().forEach((t) => t.stop());
      }
    };

    // Reporting Helper with per-flagType cooldown
    function reportIncident(flagType: string, severity: string, confidence: number, img?: string) {
      if (!socketRef.current) return;
      const now = Date.now();
      const cooldown = COOLDOWN_MS[flagType] ?? 3000;
      const last = lastIncidentTimeRef.current[flagType] || 0;
      if (now - last < cooldown) return;
      lastIncidentTimeRef.current[flagType] = now;

      const currentScreenshot = img || (videoEl.readyState >= 2 ? canvas.toDataURL('image/jpeg', 0.6) : null);
      socketRef.current.emit('report-incident', {
        assignmentId: effectiveId,
        examId: examIdRef.current,
        candidateName: candidateNameRef.current,
        flagType,
        severity,
        confidenceScore: confidence,
        screenshot: currentScreenshot,
      });
    }

    return () => {
      // Clean up
      if (mediaGraceTimeout) clearTimeout(mediaGraceTimeout);
      isRequestingMediaRef.current = false;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleClipboardEvent);
      document.removeEventListener('cut', handleClipboardEvent);
      document.removeEventListener('paste', handleClipboardEvent);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      clearInterval(devtoolsInterval);
      stopAllTracks();
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, [enableProctoring, assignmentId, examId]);

  const reportCustomIncident = (flagType: string, severity: 'LOW' | 'MEDIUM' | 'HIGH', confidence: number) => {
    if (socketRef.current) {
      socketRef.current.emit('report-incident', {
        assignmentId,
        flagType,
        severity,
        confidenceScore: confidence,
      });
    }
  };

  const sendProgressUpdate = (questionsAnswered: number, totalQuestions: number) => {
    if (socketRef.current && assignmentId) {
      socketRef.current.emit('candidate-progress', {
        assignmentId,
        questionsAnswered,
        totalQuestions,
      });
    }
  };

  return {
    trustScore,
    warningMessage,
    clearWarning: () => setWarningMessage(null),
    reportCustomIncident,
    sendProgressUpdate,
  };
}
