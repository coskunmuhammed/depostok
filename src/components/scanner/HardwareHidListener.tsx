'use client';

import React, { useEffect, useRef } from 'react';

interface HardwareHidListenerProps {
  onScan: (barcode: string) => void;
  characterIntervalMs?: number;
  minLength?: number;
  maxLength?: number;
  enabled?: boolean;
}

export default function HardwareHidListener({
  onScan,
  characterIntervalMs = 30,
  minLength = 3,
  maxLength = 64,
  enabled = true,
}: HardwareHidListenerProps) {
  const bufferRef = useRef<string>('');
  const lastKeyTimeRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;

      // 1. Check if target element explicitly asks to ignore scanner
      if (target && target.getAttribute('data-scanner-ignore') === 'true') {
        return;
      }

      // 2. Ignore standard editable input fields unless explicitly tagged with data-scanner-capture="true"
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) &&
        target.getAttribute('data-scanner-capture') !== 'true'
      ) {
        return;
      }

      const now = Date.now();
      const timeDiff = now - lastKeyTimeRef.current;
      lastKeyTimeRef.current = now;

      // Reset buffer if delay between keystrokes exceeds threshold (e.g. 30ms for HID scanner)
      if (timeDiff > characterIntervalMs && bufferRef.current.length > 0) {
        bufferRef.current = '';
      }

      // Handle Enter / Tab barcode suffix
      if (event.key === 'Enter' || event.key === 'Tab') {
        const barcode = bufferRef.current.trim();
        if (barcode.length >= minLength && barcode.length <= maxLength) {
          event.preventDefault();
          event.stopPropagation();
          onScan(barcode);
        }
        bufferRef.current = '';
        return;
      }

      // Collect single printable characters
      if (event.key.length === 1) {
        bufferRef.current += event.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [onScan, characterIntervalMs, minLength, maxLength, enabled]);

  return null; // Silent background listener
}
