import React, { useState, useEffect, useRef } from 'react';
import { Modal } from './Modal';
import { Icon } from '../common';
import type { Media } from '../../types';
import { ConfirmModal } from './ConfirmModal';
import { ImageLightboxModal } from './ImageLightboxModal';
import { processImage } from '../../utils/imageUtils';

interface BuilderMediaEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  media: Media | null;
  t: (key: string) => string;
  addToast: (message: string) => void;
  onUpdate: (updates: Partial<Media>) => void;
}

export const BuilderMediaEditModal: React.FC<BuilderMediaEditModalProps> = ({
  isOpen,
  onClose,
  media,
  t,
  addToast,
  onUpdate,
}) => {
  const [cachedMedia, setCachedMedia] = useState<Media | null>(null);
  const [localUrl, setLocalUrl] = useState('');
  const [localCaption, setLocalCaption] = useState('');
  const [localCopyright, setLocalCopyright] = useState('');
  const [showConfirmClose, setShowConfirmClose] = useState(false);
  const [showLightbox, setShowLightbox] = useState(false);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen && media) {
      setCachedMedia(media);
      setLocalUrl(media.url || '');
      setLocalCaption(media.caption || '');
      setLocalCopyright(media.copyright || '');
      setShowConfirmClose(false);
      setShowLightbox(false);
    }
  }, [isOpen, media]);

  const hasChanges = media ? (
    localUrl !== (media.url || '') ||
    localCaption !== (media.caption || '') ||
    localCopyright !== (media.copyright || '')
  ) : false;

  const handleSave = () => {
    if (!hasChanges) return;
    const updates: Partial<Media> = {
      url: localUrl,
      caption: localCaption,
      copyright: localCopyright
    };
    onUpdate(updates);
    setCachedMedia(prev => prev ? { ...prev, ...updates } : prev);
    addToast(t('kbMediaSaved' as any));
  };

  const handleReplaceImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const processed = await processImage(file);
    setLocalUrl(`data:${processed.mimeType};base64,${processed.base64}`);
    e.target.value = '';
  };

  const handleClose = () => {
    if (hasChanges) {
      setShowConfirmClose(true);
    } else {
      onClose();
    }
  };

  const modalTitle = (
    <div className="flex items-center gap-2 min-w-0">
      <Icon name="Image" size={24} className="text-gray-400" />
      <span className="truncate">{t('kbEditMedia')}</span>
    </div>
  );

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={modalTitle} size="xl">
      <div className="flex flex-col md:flex-row max-h-[85vh] overflow-hidden bg-bg/80 backdrop-blur-sm rounded-b-3xl">
        {cachedMedia && (
          <>
            <div className="w-full md:w-1/2 bg-black/5 dark:bg-white/5 flex flex-col items-center justify-center p-6 relative gap-3">
              <img
                src={localUrl || cachedMedia.url}
                alt={t('preview')}
                className="max-w-full max-h-[55vh] md:max-h-[65vh] object-contain drop-shadow-md rounded-lg cursor-zoom-in hover:scale-[1.01] transition-transform duration-200"
                onClick={() => setShowLightbox(true)}
              />
              <button
                type="button"
                onClick={() => replaceInputRef.current?.click()}
                className="px-4 py-2 bg-panel-bg/85 backdrop-blur-md border border-white/20 dark:border-white/10 rounded-xl text-sm font-bold text-text hover:text-accent hover:bg-hover-bg transition-all shadow-sm hover:shadow-md flex items-center gap-2 cursor-pointer"
                title={t('kbReplaceImage' as any)}
              >
                <Icon name="ImagePlus" size={16} />
                <span>{t('kbReplaceImage' as any)}</span>
              </button>
              <input
                ref={replaceInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleReplaceImage}
              />
            </div>
            <div className="w-full md:w-1/2 flex flex-col h-[50vh] md:h-auto overflow-hidden">
              <div className="grow overflow-y-auto p-8 flex flex-col gap-6">
                <div className="flex flex-col gap-1.5 min-w-0">
                  <label className="flex flex-col gap-1.5 min-w-0">
                    <span className="text-sm font-semibold opacity-80 text-left">
                      {t('kbCaption')}
                    </span>
                    <input
                      type="text"
                      value={localCaption}
                      maxLength={200}
                      className="input-base text-sm"
                      onChange={e => setLocalCaption(e.target.value)}
                    />
                  </label>
                  <div className="flex justify-end mt-1">
                    <span className="text-xs font-normal opacity-60">
                      {localCaption.length} / 200
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 min-w-0">
                  <label className="flex flex-col gap-1.5 min-w-0">
                    <span className="text-sm font-semibold opacity-80 text-left">
                      {t('kbCopyright')}
                    </span>
                    <input
                      type="text"
                      value={localCopyright}
                      maxLength={200}
                      className="input-base text-sm"
                      onChange={e => setLocalCopyright(e.target.value)}
                    />
                  </label>
                  <div className="flex justify-end mt-1">
                    <span className="text-xs font-normal opacity-60">
                      {localCopyright.length} / 200
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-5 border-t border-white/10 shrink-0 bg-panel-bg/95 flex justify-end gap-3">
                <button
                  onClick={handleSave}
                  disabled={!hasChanges}
                  title={t('save')}
                  aria-label={t('save')}
                  className="justify-center p-2.5 sm:px-5 sm:py-2.5 rounded-xl font-bold text-white shadow-md hover:shadow-lg transition-all duration-300 cursor-pointer flex items-center gap-2 border border-white/20 bg-accent/95 backdrop-blur-md hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Icon name="Save" size={16} />
                  <span className="hidden sm:inline">{t('save')}</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <ConfirmModal
        isOpen={showConfirmClose}
        onClose={() => setShowConfirmClose(false)}
        onConfirm={() => {
          setShowConfirmClose(false);
          onClose();
        }}
        title={t('confirm' as any)}
        message={t('confirmDiscardChanges' as any)}
        confirmText={t('discard' as any)}
        cancelText={t('cancel')}
        isDestructive={true}
      />

      {cachedMedia && (
        <ImageLightboxModal
          isOpen={showLightbox}
          onClose={() => setShowLightbox(false)}
          media={[{ ...cachedMedia, url: localUrl || cachedMedia.url, caption: localCaption, copyright: localCopyright }]}
          startIndex={0}
        />
      )}
    </Modal>
  );
};