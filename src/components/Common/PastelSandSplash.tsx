import React, { useEffect, useState } from 'react';
import { CalendarCheck2 } from 'lucide-react';

interface PastelSandSplashProps {
  onDismiss?: () => void;
}

export const PastelSandSplash: React.FC<PastelSandSplashProps> = ({ onDismiss }) => {
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      const quickTimer = setTimeout(() => {
        onDismiss?.();
      }, 180);
      return () => clearTimeout(quickTimer);
    }

    const fadeTimer = setTimeout(() => setFadingOut(true), 520);
    const doneTimer = setTimeout(() => onDismiss?.(), 720);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [onDismiss]);

  return (
    <div
      onClick={() => {
        setFadingOut(true);
        setTimeout(() => onDismiss?.(), 150);
      }}
      role="status"
      aria-label="Carregando"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center px-6 cursor-pointer select-none bg-linear-to-b from-[#FBF6EE] via-[#EEDCC2] to-[#DFC6A1] dark:from-[#231D18] dark:via-[#1B1612] dark:to-[#111215] transition-opacity duration-200 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center text-center space-y-4 animate-sheet-up">
        <div className="w-16 h-16 rounded-2xl bg-white/85 dark:bg-[#2A221A] border border-[#E6D4B9] dark:border-[#423628] shadow-sm flex items-center justify-center text-[#1A1B1E] dark:text-[#F4F5F7]">
          <CalendarCheck2 className="w-7 h-7" />
        </div>
        <p className="text-sm font-semibold text-[#5A4B37] dark:text-[#C5B398] max-w-xs text-balance">
          Sua rotina e finanças organizadas em um só lugar
        </p>
      </div>
    </div>
  );
};
