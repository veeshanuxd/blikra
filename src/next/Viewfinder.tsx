import React, { useEffect, useRef, useState } from "react";
import { copy } from "../copy/strings";

/** Optional viewfinder. The system camera stays the other way to take a photo. */
export function Viewfinder({
  levelAllowed,
  onCapture,
  onClose,
}: {
  levelAllowed: boolean;
  onCapture: (file: File) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [angle, setAngle] = useState<number | null>(null);
  const [levelMissed, setLevelMissed] = useState(false);
  const [bins, setBins] = useState<number[]>(() => Array.from({ length: 16 }, () => 0));

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    const video = videoRef.current;
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(copy.finder.none);
      return;
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }).then((next) => {
      if (stopped) {
        next.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = next;
      if (video) {
        video.srcObject = next;
        void video.play().catch(() => setError(copy.finder.none));
      }
    }).catch(() => setError(copy.finder.none));

    const sample = document.createElement("canvas");
    sample.width = 64;
    sample.height = 48;
    const context = sample.getContext("2d", { willReadFrequently: true });
    timer = window.setInterval(() => {
      const live = videoRef.current;
      if (!context || !live || !live.videoWidth) return;
      context.drawImage(live, 0, 0, 64, 48);
      const data = context.getImageData(0, 0, 64, 48).data;
      const next = Array.from({ length: 16 }, () => 0);
      for (let index = 0; index < data.length; index += 16) {
        const light = 0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2];
        next[Math.min(15, Math.floor(light / 16))] += 1;
      }
      setBins(next);
    }, 700);

    return () => {
      stopped = true;
      window.clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (!levelAllowed) return;
    let saw = false;
    const onTilt = (event: DeviceOrientationEvent) => {
      const tilt = event.gamma;
      if (tilt == null || Number.isNaN(tilt)) return;
      saw = true;
      setAngle(Math.max(-40, Math.min(40, tilt)));
    };
    window.addEventListener("deviceorientation", onTilt);
    const giveUp = window.setTimeout(() => {
      if (!saw) setLevelMissed(true);
    }, 1500);
    return () => {
      window.removeEventListener("deviceorientation", onTilt);
      window.clearTimeout(giveUp);
    };
  }, [levelAllowed]);

  function capture() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      onCapture(new File([blob], "blikra-frame.jpg", { type: "image/jpeg" }));
    }, "image/jpeg", 0.92);
  }

  const peak = Math.max(1, ...bins);

  return (
    <div className="absolute inset-0 z-40 bg-black text-white">
      <video ref={videoRef} className="h-full w-full object-cover" autoPlay playsInline muted />
      {!error && <div className="bn-thirds" aria-hidden="true" />}
      {angle != null && <div className="bn-level" style={{ transform: `rotate(${angle}deg)` }} aria-hidden="true" />}
      <button type="button" className="bn-icon absolute left-3 top-3 z-10" aria-label={copy.more.newPhoto} onClick={onClose}>
        <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
          <path d="M13 4 L6 11 L13 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {error ? (
          <p className="text-base leading-relaxed">{error}</p>
        ) : (
          <>
            {levelAllowed && levelMissed && angle == null && <p className="text-base">{copy.finder.level}</p>}
            <div className="bn-hist" aria-hidden="true">
              {bins.map((count, index) => (
                <span key={index} style={{ height: `${Math.max(4, (count / peak) * 100)}%` }} />
              ))}
            </div>
            <p className="sr-only">{copy.finder.light}</p>
            <button type="button" className="bn-btn bn-btn-primary" onClick={capture}>{copy.finder.take}</button>
          </>
        )}
      </div>
    </div>
  );
}
