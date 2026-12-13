import React, { useCallback, useState } from 'react';

export const fieldClass = 'w-full border border-slate-300 rounded-lg p-2 text-xs font-semibold text-slate-900 bg-white';

export function useWizardSteps() {
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');
  // A failed load stays on screen; a complaint about what was typed goes when the user moves to fix it.
  const [loadError, setLoadError] = useState('');
  const goTo = useCallback((next: number) => {
    setError('');
    setStep(next);
  }, []);
  return { step, goTo, error: loadError || error, setError, setLoadError };
}

export function ErrorBanner({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="mb-3 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-semibold">
      {message}
    </div>
  );
}

export function WizardFooter({
  step,
  lastStep,
  onStep,
  onSubmit,
  submitLabel,
  submitting,
}: {
  step: number;
  lastStep: number;
  onStep: (step: number) => void;
  onSubmit: () => void;
  submitLabel: string;
  submitting: boolean;
}) {
  return (
    <div className="flex justify-between pt-4 border-t border-slate-200">
      <button
        type="button"
        disabled={step === 1}
        onClick={() => onStep(step - 1)}
        className="bg-white border border-slate-200 text-slate-700 font-semibold text-xs px-3 py-2 rounded-lg disabled:opacity-40"
      >
        ← Geri
      </button>
      {step < lastStep ? (
        <button type="button" onClick={() => onStep(step + 1)} className="bg-slate-900 text-white font-bold text-xs px-4 py-2 rounded-lg">
          İleri →
        </button>
      ) : (
        <button
          type="button"
          disabled={submitting}
          onClick={onSubmit}
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2 rounded-lg disabled:opacity-50"
        >
          {submitting ? 'Kaydediliyor...' : submitLabel}
        </button>
      )}
    </div>
  );
}
