'use client';

import { useEffect, useRef, useState } from 'react';

const FRAME_WIDTH = 640;

/** Opens the camera while the component is mounted. */
export function useCamera(facing: 'user' | 'environment') {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [status, setStatus] = useState<'starting' | 'ready' | 'unavailable'>('starting');

  useEffect(() => {
    let stream: MediaStream | null = null;
    let active = true;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());

    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: FRAME_WIDTH }, height: { ideal: 480 } },
          audio: false,
        });
        if (!active) return stop();
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setStatus('ready');
      } catch {
        // No camera, permission refused, or an insecure origin: the caller shows the other methods.
        if (active) setStatus('unavailable');
      }
    })();

    return () => {
      active = false;
      stop();
    };
  }, [facing]);

  /** One JPEG of at most 640 px width, small enough for the 200 KB frame limit. */
  const capture = (): Promise<Blob | null> => {
    const video = videoRef.current;
    if (!video?.videoWidth) return Promise.resolve(null);
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, FRAME_WIDTH / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  };

  return { videoRef, status, capture };
}
