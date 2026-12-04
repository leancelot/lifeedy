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
      className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-[#F2F3F5] dark:bg-[#24272E]"
    >
      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? 'Pausar áudio' : 'Reproduzir áudio'}
        className="pressable w-9 h-9 rounded-full bg-[#1A1B1E] hover:bg-[#2C2E33] dark:bg-[#F4F5F7] dark:hover:bg-[#E5E7EB] dark:text-[#111215] text-white flex items-center justify-center shrink-0 cursor-pointer"
      >
        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="w-full h-1.5 rounded-full bg-[#D1D5DB] dark:bg-[#363A45] overflow-hidden">
          <div
            className="h-full bg-[#1A1B1E] dark:bg-[#F4F5F7] transition-[width] duration-150"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#A1A6B3]">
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
          className="pressable w-8 h-8 rounded-lg text-[#9CA3AF] hover:text-[#B93842] dark:hover:text-[#E06A72] flex items-center justify-center cursor-pointer shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
