import React, { useEffect } from 'react';
import { Download, X } from 'lucide-react';
import { useBackHandler } from '../../context/BackNavigationContext';
import { DraftImageAttachment } from '../../types';
import { ModalPortal } from './ModalPortal';

interface ImageLightboxModalProps {
  image: DraftImageAttachment | null;
  title?: string;
  onClose: () => void;
}

export const ImageLightboxModal: React.FC<ImageLightboxModalProps> = ({
  image,
  title,
  onClose,
}) => {
  useBackHandler(Boolean(image), () => {
    onClose();
    return true;
  });

  useEffect(() => {
    if (!image) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [image, onClose]);

  if (!image) return null;

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[150] bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-4 animate-fade-in"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label={title || image.caption || 'Visualização de foto'}
      >
        <div
          className="w-full max-w-3xl flex items-center justify-between gap-3 mb-3 text-white"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="text-sm font-medium truncate opacity-90">
            {title || image.caption || 'Foto anexada'}
          </p>
          <div className="flex items-center gap-2">
            <a
              href={image.dataUrl}
              download={`foto-${image.id}.webp`}
              className="p-2.5 rounded-full bg-white/15 hover:bg-white/25 transition-colors"
              aria-label="Baixar foto"
              title="Baixar foto"
            >
              <Download className="w-4 h-4" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-2.5 rounded-full bg-white/15 hover:bg-white/25 transition-colors"
              aria-label="Fechar visualização"
              title="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <img
          src={image.dataUrl}
          alt={title || image.caption || 'Foto anexada'}
          onClick={(e) => e.stopPropagation()}
          className="max-w-full max-h-[82dvh] rounded-2xl object-contain shadow-2xl border border-white/10"
        />
      </div>
    </ModalPortal>
  );
};
