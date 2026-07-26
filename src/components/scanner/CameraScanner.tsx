'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Zap, ShieldAlert, CheckCircle2 } from 'lucide-react';

interface CameraScannerProps {
  onScan: (barcode: string) => void;
  scannerMode?: 'LOOKUP' | 'RECEIPT_DRAFT' | 'TRANSFER_DRAFT' | 'COUNT' | 'LABEL_LOOKUP';
  debounceMs?: number;
}

export default function CameraScanner({
  onScan,
  scannerMode = 'LOOKUP',
  debounceMs = 500,
}: CameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScanTimeRef = useRef<number>(0);
  const lastScanBarcodeRef = useRef<string>('');

  const [active, setActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);

  // Play 880Hz Audio Beep
  const playBeep = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime); // 880Hz pitch
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15); // 150ms beep
    } catch (e) {
      console.error('Audio beep error:', e);
    }
  };

  // Trigger 100ms Haptic Vibration
  const triggerHaptic = () => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([100]);
    }
  };

  const handleBarcodeFound = (code: string) => {
    const now = Date.now();
    // Mode-specific duplicate scan logic
    if (scannerMode === 'LOOKUP') {
      if (code === lastScanBarcodeRef.current && now - lastScanTimeRef.current < debounceMs) {
        return; // Block duplicate scan in short window
      }
    }

    lastScanTimeRef.current = now;
    lastScanBarcodeRef.current = code;
    setLastScannedCode(code);

    playBeep();
    triggerHaptic();
    onScan(code);

    setTimeout(() => setLastScannedCode(null), 1200);
  };

  // Start Camera Stream
  const startCamera = async () => {
    setPermissionError(null);
    stopCamera();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      // Check Torch support
      const track = stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities ? (track.getCapabilities() as any) : {};
      if (capabilities.torch) {
        setHasTorch(true);
      }

      setActive(true);
    } catch (err: any) {
      console.error('Camera access error:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setPermissionError('Kamera izni reddedildi. Lütfen tarayıcı ayarlarından kamera erişimine izin verin.');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setPermissionError('Cihazınızda kullanılabilir kamera bulunamadı.');
      } else {
        setPermissionError('Kamera başlatılamadı. HTTPS bağlantısı kullandığınızdan emin olun.');
      }
    }
  };

  // Stop Camera Stream and release all MediaStreamTracks
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setActive(false);
  };

  // Toggle Torch
  const toggleTorch = async () => {
    if (streamRef.current && hasTorch) {
      const track = streamRef.current.getVideoTracks()[0];
      try {
        await track.applyConstraints({
          advanced: [{ torch: !torchOn } as any],
        });
        setTorchOn(!torchOn);
      } catch (e) {
        console.error('Torch toggle error:', e);
      }
    }
  };

  // Toggle Facing Mode
  const toggleFacingMode = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  // Scan loop using BarcodeDetector API
  useEffect(() => {
    let animationFrameId: number;
    let barcodeDetector: any = null;

    if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
      try {
        barcodeDetector = new (window as any).BarcodeDetector({
          formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'qr_code', 'upc_a', 'upc_e'],
        });
      } catch (e) {
        console.warn('BarcodeDetector init error:', e);
      }
    }

    const detectFrame = async () => {
      if (active && videoRef.current && barcodeDetector && videoRef.current.readyState === 4) {
        try {
          const barcodes = await barcodeDetector.detect(videoRef.current);
          if (barcodes && barcodes.length > 0) {
            const rawValue = barcodes[0].rawValue;
            if (rawValue) {
              handleBarcodeFound(rawValue);
            }
          }
        } catch (e) {
          // Frame detect error
        }
      }
      if (active) {
        animationFrameId = requestAnimationFrame(detectFrame);
      }
    };

    if (active) {
      animationFrameId = requestAnimationFrame(detectFrame);
    }

    return () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    };
  }, [active, facingMode, scannerMode]);

  // Tab visibility change listener
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopCamera();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopCamera();
    };
  }, []);

  return (
    <div className="w-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl relative">
      {permissionError ? (
        <div className="p-6 text-center space-y-3 bg-red-950/40 border border-red-800/30">
          <ShieldAlert className="w-10 h-10 text-red-400 mx-auto" />
          <p className="text-xs text-red-300 font-medium">{permissionError}</p>
          <button
            onClick={startCamera}
            className="px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-semibold hover:bg-red-500 transition-all"
          >
            Tekrar Deneyin
          </button>
        </div>
      ) : (
        <div className="relative aspect-video bg-black flex items-center justify-center overflow-hidden">
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-full object-cover"
          />

          {/* Visual Scanner Overlay Grid */}
          {active && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-8">
              <div
                className={`w-64 h-36 border-2 rounded-2xl transition-all duration-300 flex items-center justify-center relative ${
                  lastScannedCode
                    ? 'border-emerald-400 bg-emerald-500/20 shadow-[0_0_30px_rgba(16,185,129,0.5)]'
                    : 'border-cyan-400/70 border-dashed animate-pulse'
                }`}
              >
                <div className="w-full h-0.5 bg-cyan-400/80 shadow-[0_0_10px_#22d3ee] animate-bounce" />
              </div>
            </div>
          )}

          {/* Scan Success Indicator Toast */}
          {lastScannedCode && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-emerald-600 text-white px-4 py-1.5 rounded-full text-xs font-bold shadow-lg flex items-center space-x-2 z-20">
              <CheckCircle2 className="w-4 h-4" />
              <span>{lastScannedCode}</span>
            </div>
          )}

          {/* Scanner Controls Floating Toolbar */}
          <div className="absolute bottom-3 right-3 flex items-center space-x-2 z-20">
            {hasTorch && (
              <button
                onClick={toggleTorch}
                className={`p-2.5 rounded-full backdrop-blur-md transition-all ${
                  torchOn ? 'bg-amber-500 text-slate-950' : 'bg-slate-900/80 text-white border border-slate-700'
                }`}
              >
                <Zap className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={toggleFacingMode}
              className="p-2.5 bg-slate-900/80 backdrop-blur-md border border-slate-700 text-white rounded-full hover:bg-slate-800 transition-all"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {!active ? (
              <button
                onClick={startCamera}
                className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold rounded-full shadow-lg flex items-center space-x-1.5"
              >
                <Camera className="w-4 h-4" />
                <span>Kamerayı Aç</span>
              </button>
            ) : (
              <button
                onClick={stopCamera}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-full border border-slate-700"
              >
                Kapat
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
