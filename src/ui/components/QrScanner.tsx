import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';

/** Scans a QR code with the phone's camera, inside the page. */
export function QrScanner({ onResult, onClose }: { onResult(text: string): void; onClose(): void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let done = false;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    type Detector = { detect(v: HTMLVideoElement): Promise<{ rawValue: string }[]> };
    const Native = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
    const native = Native ? new Native({ formats: ['qr_code'] }) : null;

    const scan = async () => {
      const v = video.current;
      if (done || !v || v.readyState < 2) return;
      let text: string | null = null;
      if (native) text = (await native.detect(v).catch(() => []))[0]?.rawValue ?? null;
      if (!text && ctx && v.videoWidth) {
        canvas.width = v.videoWidth; canvas.height = v.videoHeight;
        ctx.drawImage(v, 0, 0);
        text = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data ?? null;
      }
      if (text && !done) { done = true; onResult(text); }
    };

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play().catch(() => {});
        timer = window.setInterval(() => void scan(), 250);
      } catch {
        setErr('Couldn’t open the camera here. Allow the camera for this site, or scan the code with your phone’s camera app — or type the game code.');
      }
    })();
    return () => { done = true; clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, [onResult]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Scan the QR code" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-night/95 p-4">
      <p className="text-center text-lg">Point your camera at the QR code on the big screen</p>
      {err ? <p role="alert" className="max-w-sm text-center text-deck-b">{err}</p>
        : <video ref={video} playsInline muted className="aspect-square w-[min(85vw,60vh)] rounded-2xl object-cover" />}
      <button type="button" className="btn" onClick={onClose}>Cancel</button>
    </div>
  );
}
