import React, { useRef, useState } from 'react';
import { Camera, ImagePlus, Loader2, X } from 'lucide-react';
import { compressImageToDataUrl } from '../../services/mediaUtils';
import { DraftImageAttachment } from '../../types';

interface EntityMediaPickerProps {
  images: DraftImageAttachment[];
  onChange: (next: DraftImageAttachment[]) => void;
  onPreview?: (image: DraftImageAttachment) => void;
  maxImages?: number;
  label?: string;
  compact?: boolean;
}

export const EntityMediaPicker: React.FC<EntityMediaPickerProps> = ({
  images,
  onChange,
  onPreview,
  maxImages = 6,
  label = 'Fotos anexadas',
  compact = false,
}) => {
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remainingSlots = Math.max(0, maxImages - images.length);
    if (remainingSlots <= 0) {
      setErrorMsg(`Limite de ${maxImages} fotos por item atingido.`);
      return;
    }

    setErrorMsg(null);
    setIsProcessing(true);
    try {
      const selected = Array.from(files).slice(0, remainingSlots);
      const nextAdded: DraftImageAttachment[] = [];

      for (const file of selected) {
        if (!file.type.startsWith('image/')) continue;
        const compressed = await compressImageToDataUrl(file, 960, 0.72);
        nextAdded.push({
          id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          dataUrl: compressed.dataUrl,
          width: compressed.width,
          height: compressed.height,
        });
      }

      if (nextAdded.length > 0) {
        onChange([...images, ...nextAdded]);
      }
      if (files.length > remainingSlots) {
        setErrorMsg(`Somente ${remainingSlots} foto(s) adicionada(s) (máximo de ${maxImages}).`);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível processar a imagem selecionada.'
      );
    } finally {
      setIsProcessing(false);
      if (galleryInputRef.current) galleryInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const handleRemove = (id: string) => {
    setErrorMsg(null);
    onChange(images.filter((img) => img.id !== id));
  };

  const canAddMore = images.length < maxImages;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
          {label} {images.length > 0 ? `(${images.length}/${maxImages})` : ''}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!canAddMore || isProcessing}
            onClick={() => galleryInputRef.current?.click()}
            className={`inline-flex items-center gap-1.5 rounded-full font-semibold transition-colors border ${
              compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
            } ${
              canAddMore && !isProcessing
                ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                : 'opacity-45 cursor-not-allowed bg-slate-100 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400'
            }`}
          >
            {isProcessing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ImagePlus className="w-3.5 h-3.5" />
            )}
            <span>Galeria</span>
          </button>

          <button
            type="button"
            disabled={!canAddMore || isProcessing}
            onClick={() => cameraInputRef.current?.click()}
            className={`inline-flex items-center gap-1.5 rounded-full font-semibold transition-colors border ${
              compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
            } ${
              canAddMore && !isProcessing
                ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                : 'opacity-45 cursor-not-allowed bg-slate-100 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400'
            }`}
            aria-label="Tirar foto com a câmera"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Câmera</span>
          </button>
        </div>
      </div>

      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => handleFilesSelected(e.target.files)}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFilesSelected(e.target.files)}
      />

      {errorMsg && (
        <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
      )}

      {images.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {images.map((img, index) => (
            <div
              key={img.id}
              className="relative shrink-0 w-16 h-16 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 group"
            >
              <button
                type="button"
                onClick={() => onPreview?.(img)}
                className="w-full h-full block focus:outline-none"
                aria-label={`Ampliar foto ${index + 1}`}
              >
                <img
                  src={img.dataUrl}
                  alt={img.caption || `Foto ${index + 1}`}
                  className="w-full h-full object-cover transition-transform group-hover:scale-105"
                />
              </button>
              <button
                type="button"
                onClick={() => handleRemove(img.id)}
                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-rose-600 transition-colors"
                aria-label={`Remover foto ${index + 1}`}
                title="Remover foto"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
