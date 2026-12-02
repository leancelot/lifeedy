import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, X } from 'lucide-react';
import {
  QUICK_TOUR_STEPS,
  QuickTourTarget,
  findVisibleTourTarget,
} from '../../constants/quickTourSteps';
import { useBackHandler } from '../../context/BackNavigationContext';
import { hapticImpactLight, hapticSelection, hapticSuccess } from '../../services/hapticsService';

interface QuickTourModalProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete: (navigateTo?: QuickTourTarget) => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
  vw: number;
  vh: number;
}

const SPOTLIGHT_PAD = 6;
const TOOLTIP_WIDTH = 320;
const EDGE_MARGIN = 12;

export const QuickTourModal: React.FC<QuickTourModalProps> = ({
  isOpen,
  onClose,
  onComplete,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [spotRect, setSpotRect] = useState<SpotlightRect | null>(null);

  const totalSteps = QUICK_TOUR_STEPS.length;
  const currentStep = QUICK_TOUR_STEPS[stepIndex] || QUICK_TOUR_STEPS[0];
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === totalSteps - 1;

  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  const measureTarget = useCallback(() => {
    if (!isOpen || typeof window === 'undefined') {
      setSpotRect(null);
      return;
    }
    const targetEl = findVisibleTourTarget(currentStep.selector);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!targetEl) {
      setSpotRect(null);
      return;
    }
    const r = targetEl.getBoundingClientRect();
    setSpotRect({
      top: Math.max(4, r.top - SPOTLIGHT_PAD),
      left: Math.max(4, r.left - SPOTLIGHT_PAD),
      width: Math.min(vw - 8, r.width + SPOTLIGHT_PAD * 2),
      height: Math.min(vh - 8, r.height + SPOTLIGHT_PAD * 2),
      vw,
      vh,
    });
  }, [isOpen, currentStep.selector]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    measureTarget();
    const raf = window.requestAnimationFrame(measureTarget);
    const onViewportChange = () => measureTarget();

    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [isOpen, measureTarget]);

  const handleDismiss = useCallback(() => {
    hapticSelection();
    onClose();
  }, [onClose]);

  const handlePrevious = useCallback(() => {
    if (stepIndex > 0) {
      hapticSelection();
      setStepIndex((prev) => Math.max(0, prev - 1));
    }
  }, [stepIndex]);

  const handleNextOrFinish = useCallback(() => {
    if (isLastStep) {
      hapticSuccess();
      onComplete();
    } else {
      hapticImpactLight();
      setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
    }
  }, [isLastStep, onComplete, totalSteps]);

  useBackHandler(isOpen, () => {
    if (stepIndex > 0) {
      setStepIndex((prev) => Math.max(0, prev - 1));
      return true;
    }
    onClose();
    return true;
  });

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleDismiss();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        handleNextOrFinish();
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        handlePrevious();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, stepIndex, handleDismiss, handleNextOrFinish, handlePrevious]);

  if (!isOpen) return null;

  const computeTooltipLayout = () => {
    if (!spotRect) {
      return {
        placeAbove: false,
        cardStyle: {
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: `min(calc(100vw - ${EDGE_MARGIN * 2}px), ${TOOLTIP_WIDTH}px)`,
        } as React.CSSProperties,
        arrowLeftPx: null as number | null,
      };
    }

    const { top, left, width, height, vw, vh } = spotRect;
    const cardWidth = Math.min(vw - EDGE_MARGIN * 2, TOOLTIP_WIDTH);
    const targetCenterX = left + width / 2;
    const targetCenterY = top + height / 2;
    const placeAbove = targetCenterY > vh * 0.52;

    const rawLeft = targetCenterX - cardWidth / 2;
    const clampedLeft = Math.max(EDGE_MARGIN, Math.min(vw - cardWidth - EDGE_MARGIN, rawLeft));
    const arrowLeftPx = Math.max(20, Math.min(cardWidth - 20, targetCenterX - clampedLeft));

    const cardStyle: React.CSSProperties = placeAbove
      ? {
          bottom: `${Math.max(EDGE_MARGIN, vh - top + 14)}px`,
          left: `${clampedLeft}px`,
          width: `${cardWidth}px`,
        }
      : {
          top: `${Math.min(vh - 180, top + height + 14)}px`,
          left: `${clampedLeft}px`,
          width: `${cardWidth}px`,
        };

    return { placeAbove, cardStyle, arrowLeftPx };
  };

  const { placeAbove, cardStyle, arrowLeftPx } = computeTooltipLayout();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-tour-title"
      className="fixed inset-0 z-50"
    >
      <div
        onClick={handleNextOrFinish}
        className={`fixed inset-0 transition-opacity duration-200 ${
          spotRect ? 'bg-transparent' : 'bg-black/65 backdrop-blur-xs'
        }`}
      />

      {spotRect && (
        <button
          type="button"
          onClick={handleNextOrFinish}
          aria-label={`Avançar tutorial: ${currentStep.title}`}
          style={{
            top: `${spotRect.top}px`,
            left: `${spotRect.left}px`,
            width: `${spotRect.width}px`,
            height: `${spotRect.height}px`,
            borderRadius: `${currentStep.spotlightRadius}px`,
            boxShadow: '0 0 0 9999px rgba(19, 16, 14, 0.72)',
          }}
          className="fixed z-50 border-2 border-[#A9442E] dark:border-[#E07A5F] bg-transparent cursor-pointer transition-all duration-200 ease-out focus:outline-none"
        />
      )}

      <div
        key={currentStep.id}
        style={cardStyle}
        onClick={(e) => e.stopPropagation()}
        className="fixed z-[51] bg-[#FAF7F2] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] rounded-2xl shadow-2xl p-4 space-y-3 animate-sheet-up"
      >
        {arrowLeftPx !== null && (
          <span
            aria-hidden="true"
            style={{ left: `${arrowLeftPx - 6}px` }}
            className={`absolute w-3 h-3 rotate-45 bg-[#FAF7F2] dark:bg-[#191513] border-[#E5DEC9] dark:border-[#2C2522] ${
              placeAbove ? '-bottom-1.5 border-r border-b' : '-top-1.5 border-l border-t'
            }`}
          />
        )}

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono tabular-nums font-bold text-[#A9442E] dark:text-[#E07A5F]">
            {currentStep.stepNumber} de {totalSteps}
          </span>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Fechar tutorial"
            className="pressable inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg text-[11px] font-semibold text-[#5C534E] dark:text-[#AFA69F] hover:text-[#1D1816] dark:hover:text-[#F5EFE6] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] cursor-pointer"
          >
            <span>Pular</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-1">
          <h2
            id="quick-tour-title"
            className="font-display text-sm sm:text-base font-semibold text-balance text-[#1D1816] dark:text-[#F5EFE6] leading-snug"
          >
            {currentStep.title}
          </h2>
          <p className="text-xs text-[#5C534E] dark:text-[#AFA69F] leading-relaxed">
            {currentStep.description}
          </p>
        </div>

        <div className="pt-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1" role="tablist" aria-label="Etapas">
            {QUICK_TOUR_STEPS.map((step, index) => (
              <button
                key={step.id}
                type="button"
                role="tab"
                aria-selected={index === stepIndex}
                aria-label={`Ir para etapa ${step.stepNumber}`}
                onClick={() => {
                  hapticSelection();
                  setStepIndex(index);
                }}
                className="min-w-[24px] min-h-[24px] flex items-center justify-center cursor-pointer"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all ${
                    index === stepIndex
                      ? 'w-5 bg-[#A9442E] dark:bg-[#E07A5F]'
                      : 'w-1.5 bg-[#D8CFC0] dark:bg-[#3A322D]'
                  }`}
                />
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isFirstStep && (
              <button
                type="button"
                onClick={handlePrevious}
                aria-label="Etapa anterior"
                className="pressable w-10 h-10 rounded-xl border border-[#E5DEC9] dark:border-[#2C2522] hover:bg-[#EFE9DF] dark:hover:bg-[#241E1B] text-[#5C534E] dark:text-[#AFA69F] flex items-center justify-center cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={handleNextOrFinish}
              className="pressable min-h-[42px] px-4 rounded-xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {isLastStep ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Pronto</span>
                </>
              ) : (
                <>
                  <span>Próximo</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
