import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, XCircle, RotateCcw, ScanLine, AlertTriangle } from 'lucide-react';
import { BrowserMultiFormatOneDReader } from '@zxing/browser';

type ScanState = 'starting' | 'scanning' | 'error' | 'denied' | 'done';

interface ScanBarcodeSheetProps {
  open: boolean;
  onClose: () => void;
  /** called with the decoded ISBN (normalized, digits only) once scanned */
  onDecoded: (isbn: string) => void;
}

/**
 * Full-screen rear-camera scan sheet (spec §2, R6).
 * Video frames never leave the device; decode is local via @zxing/browser.
 * Requires a secure context — otherwise the camera simply won't open.
 */
export default function ScanBarcodeSheet({ open, onClose, onDecoded }: ScanBarcodeSheetProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const cancelledRef = useRef(false);
  const [state, setState] = useState<ScanState>('starting');
  const [error, setError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    cancelledRef.current = true;
    controlsRef.current?.stop();
    controlsRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const startCamera = useCallback(async () => {
    cancelledRef.current = false;
    // Yield once before any setState — every state update in this function
    // therefore happens in an async continuation, never synchronously inside
    // the effect body (the strict lint gate requires it).
    await Promise.resolve();

    if (!navigator.mediaDevices?.getUserMedia) {
      setState('error');
      setError(
        'Camera access is not available in this browser. Barcode scanning requires a secure context (HTTPS in production).'
      );
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
    } catch (err) {
      if (cancelledRef.current) return;
      const name = (err as DOMException)?.name;
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setState('denied');
        setError(
          'Camera was blocked by the browser. Allow camera access for this site, or close this sheet and enter the ISBN manually.'
        );
      } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
        setState('error');
        setError('No rear camera found. You can still enter the ISBN manually.');
      } else {
        setState('error');
        setError('Could not start the camera. Check your device and permissions.');
      }
      return;
    }

    if (cancelledRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    streamRef.current = stream;
    const video = videoRef.current;
    if (!video) {
      stopCamera();
      return;
    }
    video.srcObject = stream;
    await video.play().catch(() => undefined);
    if (cancelledRef.current) return;
    setState('scanning');

    try {
      const reader = new BrowserMultiFormatOneDReader();
      const controls = await reader.decodeFromVideoElement(video, (result) => {
        if (!result?.getText() || cancelledRef.current) return;
        const text = result.getText().trim();
        controls.stop();
        stopCamera();
        setState('done');
        onDecoded(text.replace(/[^0-9X]/gi, '').toUpperCase());
      });
      controlsRef.current = controls;
    } catch {
      // Decode loop failure — camera still running, so the user sees a live feed.
      if (!cancelledRef.current) {
        setState('error');
        setError('Could not start the scanner. You can still enter the ISBN manually.');
      }
    }
  }, [onDecoded, stopCamera]);

  const handleRetry = useCallback(() => {
    stopCamera();
    setState('starting');
    setError(null);
    void startCamera();
  }, [startCamera, stopCamera]);

  // Camera lifecycle tied to the sheet's open state. The effect kicks off an
  // async external-system startup; every setState happens in async
  // continuations (never synchronously in the effect body).
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      await startCamera();
    })();
    return () => {
      cancelled = true;
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const close = useCallback(() => {
    stopCamera();
    onClose();
  }, [stopCamera, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Scan barcode"
          className="fixed inset-0 z-[60] flex flex-col bg-ink"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="flex items-center justify-between gap-2 px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-2">
            <h2 className="font-display text-lg font-semibold text-cream">Scan barcode</h2>
            <button
              type="button"
              onClick={close}
              aria-label="Close scan"
              className="flex h-11 w-11 items-center justify-center rounded-full text-cream/90 transition-colors hover:bg-cream/10"
            >
              <XCircle className="h-6 w-6" />
            </button>
          </div>

          <div className="relative flex-1 overflow-hidden">
            {state !== 'denied' && state !== 'error' ? (
              <video ref={videoRef} muted playsInline autoPlay className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center p-6">
                <div className="flex max-w-sm flex-col items-center gap-4 text-center">
                  <AlertTriangle className="h-12 w-12 text-amber" strokeWidth={1.6} />
                  <p className="text-sm font-medium leading-relaxed text-cream/90">{error}</p>
                </div>
              </div>
            )}

            {(state === 'scanning' || state === 'starting') && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="relative h-20 w-72 max-w-[85vw] rounded-xl border-2 border-cream/90 shadow-[0_0_0_999px_rgba(0,0,0,0.55)]">
                  <div className="absolute -top-8 left-1/2 -translate-x-1/2">
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-cream px-3 py-1 text-xs font-semibold text-ink">
                      <ScanLine className="h-3.5 w-3.5" />
                      {state === 'starting' ? 'Starting camera…' : 'Align the barcode'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-3">
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={close}
                className="h-12 rounded-2xl border border-cream/30 px-5 text-sm font-semibold text-cream transition-colors hover:bg-cream/10"
              >
                Enter ISBN manually
              </button>
              {(state === 'error' || state === 'denied') && (
                <button
                  type="button"
                  onClick={handleRetry}
                  className="flex h-12 items-center gap-2 rounded-2xl bg-cream px-5 text-sm font-semibold text-ink transition-transform hover:scale-[1.02]"
                >
                  <RotateCcw className="h-4 w-4" /> Try again
                </button>
              )}
            </div>
            {(state === 'error' || state === 'denied') && (
              <p className="mt-3 flex items-center justify-center gap-2 text-center text-xs text-cream/70">
                <Camera className="h-4 w-4 shrink-0" />
                Scanning needs a secure context (HTTPS in production).
              </p>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
