import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Trash2 } from 'lucide-react';
import { DraftAudioAttachment } from '../../types';
import { hapticSelection } from '../../services/hapticsService';
import { formatAudioDuration } from '../../services/mediaUtils';

interface DraftAudioPlayerProps {
  audio: DraftAudioAttachment;
  onRemove?: () => void;
}

export const DraftAudioPlayer: React.FC<DraftAudioPlayerProps> = ({ audio, onRemove }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(audio.durationSec || 0);

  useEffect(() => {
    const el = new Audio(audio.dataUrl);
    audioRef.current = el;

    const handleLoaded = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setDuration(el.duration);
      }
    };
    const handleTimeUpdate = () => setCurrentTime(el.currentTime || 0);
    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    const handlePause = () => setIsPlaying(false);

    el.addEventListener('loadedmetadata', handleLoaded);
    el.addEventListener('timeupdate', handleTimeUpdate);
    el.addEventListener('ended', handleEnded);
    el.addEventListener('pause', handlePause);

    return () => {
      el.pause();
      el.removeEventListener('loadedmetadata', handleLoaded);
      el.removeEventListener('timeupdate', handleTimeUpdate);
      el.removeEventListener('ended', handleEnded);
      el.removeEventListener('pause', handlePause);
      audioRef.current = null;
    };
  }, [audio.dataUrl]);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el) return;
    hapticSelection();
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-[#EFE9DF]/85 dark:bg-[#241E1B]"
    >
      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? 'Pausar áudio' : 'Reproduzir áudio'}
        className="pressable w-9 h-9 rounded-xl bg-[#A9442E] hover:bg-[#933824] dark:bg-[#E07A5F] dark:text-[#13100E] text-white flex items-center justify-center shrink-0 cursor-pointer"
      >
        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="w-full h-1.5 rounded-full bg-[#D8CFC0] dark:bg-[#3A322D] overflow-hidden">
          <div
            className="h-full bg-[#A9442E] dark:bg-[#E07A5F] transition-[width] duration-150"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#5C534E] dark:text-[#AFA69F]">
          <span>{formatAudioDuration(currentTime)}</span>
          <span>{formatAudioDuration(duration)}</span>
        </div>
      </div>

      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          aria-label="Remover áudio"
          className="pressable w-8 h-8 rounded-lg text-[#847870] hover:text-[#B93842] dark:hover:text-[#E06A72] flex items-center justify-center cursor-pointer shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
