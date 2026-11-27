import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { APP_USAGE_STEPS } from '../data/mockData';
import { MaterialIcon } from './MaterialIcon';

interface QuickGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const TONE_CLASSES: Record<string, string> = {
  navy: 'bg-brand-navy text-on-brand-navy',
  sos: 'bg-sos-container text-sos-red',
  primary: 'bg-light-secondary-container text-light-primary',
  success: 'bg-success-container text-on-success-container',
  warning: 'bg-warning-container text-warning',
};

export const QuickGuideModal: React.FC<QuickGuideModalProps> = ({ open, onClose }) => {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setStepIdx(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') {
        setStepIdx((i) => Math.min(APP_USAGE_STEPS.length - 1, i + 1));
      }
      if (e.key === 'ArrowLeft') {
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const current = APP_USAGE_STEPS[stepIdx];
  const isLast = stepIdx === APP_USAGE_STEPS.length - 1;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-guide-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Compact Header + Progress Bar */}
            <div className="px-4 pt-4 pb-3 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-[11px] font-semibold tabular-nums">
                  Guide · {stepIdx + 1} / {APP_USAGE_STEPS.length}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer le guide"
                className="min-h-9 px-2.5 rounded-full text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container flex items-center gap-1"
              >
                <span>Passer</span>
                <MaterialIcon name="close" className="text-[16px]" />
              </button>
            </div>

            {/* Linear Progress Strip */}
            <div className="h-1 w-full bg-light-surface-container dark:bg-dark-surface-container">
              <motion.div
                className="h-full bg-light-primary-container"
                initial={false}
                animate={{ width: `${((stepIdx + 1) / APP_USAGE_STEPS.length) * 100}%` }}
                transition={{ duration: 0.2 }}
              />
            </div>

            {/* Step Body */}
            <div className="px-5 py-5 min-h-[210px] flex flex-col justify-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={current.step}
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -14 }}
                  transition={{ duration: 0.16 }}
                  className="flex flex-col items-center text-center gap-3"
                >
                  <div
                    className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-xs ${
                      TONE_CLASSES[current.tone] || TONE_CLASSES.primary
                    }`}
                  >
                    <MaterialIcon name={current.icon} filled className="text-[28px]" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <h2
                      id="quick-guide-title"
                      className="font-headline text-lg font-bold text-light-on-surface dark:text-dark-on-surface"
                    >
                      {current.title}
                    </h2>
                    <p className="font-label text-xs font-semibold text-light-primary-container dark:text-dark-primary">
                      {current.subtitle}
                    </p>
                  </div>
                  <p className="font-body text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                    {current.description}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Step Dots + Controls */}
            <div className="px-4 pb-4 pt-2 flex flex-col gap-3">
              <div className="flex items-center justify-center gap-1.5">
                {APP_USAGE_STEPS.map((s, idx) => (
                  <button
                    key={s.step}
                    type="button"
                    aria-label={`Étape ${s.step}`}
                    onClick={() => setStepIdx(idx)}
                    className={`h-2 rounded-full transition-all ${
                      idx === stepIdx
                        ? 'w-6 bg-light-primary-container'
                        : 'w-2 bg-light-outline-variant dark:bg-dark-outline-variant hover:bg-light-outline'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2">
                {stepIdx > 0 && (
                  <button
                    type="button"
                    onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                    className="min-h-11 px-4 rounded-md border border-light-outline-variant dark:border-dark-outline-variant font-headline text-sm font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container flex items-center justify-center"
                  >
                    Précédent
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (isLast) {
                      onClose();
                    } else {
                      setStepIdx((i) => i + 1);
                    }
                  }}
                  className="flex-1 min-h-11 px-5 rounded-md bg-light-primary-container text-light-on-primary-container font-headline text-sm font-semibold hover:bg-light-primary transition-colors flex items-center justify-center gap-1.5"
                >
                  <span>{isLast ? 'Compris, démarrer' : 'Suivant'}</span>
                  <MaterialIcon name={isLast ? 'check' : 'arrow_forward'} className="text-[18px]" />
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
