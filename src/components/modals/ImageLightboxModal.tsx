import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../common/Icon';
import type { Media } from '../../types';
import { useAppContext } from '../../context/AppContext';
import { registerModalToStack, unregisterModalFromStack } from './Modal';

interface ImageLightboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  media: Media[] | null;
  startIndex: number;
}

export const ImageLightboxModal: React.FC<ImageLightboxModalProps> = ({ isOpen, onClose, media, startIndex = 0 }) => {
  const { t, lang } = useAppContext();
  const isRtl = lang === 'ar' || lang === 'he';
  const [isRendered, setIsRendered] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(startIndex);
  const [activeMedia, setActiveMedia] = useState(media);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [isNavHovered, setIsNavHovered] = useState(false);
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [minimapRect, setMinimapRect] = useState<{ left: number; top: number; width: number; height: number; aspectRatio: number } | null>(null);
  
  const pinchRef = useRef({ distance: 0, originScale: 1 });
  const panRef = useRef({ active: false, moved: false, start: { x: 0, y: 0 }, originPos: { x: 0, y: 0 } });
  const touchStart = useRef<{ x: number, y: number } | null>(null);
  const thumbnailsContainerRef = useRef<HTMLDivElement>(null);
  const activeImgRef = useRef<HTMLImageElement | null>(null);
  const activeSlideRef = useRef<HTMLDivElement | null>(null);
  const minimapDragRef = useRef(false);

  const updateMinimap = useCallback(() => {
    const img = activeImgRef.current;
    const slide = activeSlideRef.current;
    if (!img || !slide || scale <= 1) {
      setMinimapRect(null);
      return;
    }
    const baseW = img.offsetWidth;
    const baseH = img.offsetHeight;
    if (baseW === 0 || baseH === 0) return;

    const scaledW = baseW * scale;
    const scaledH = baseH * scale;
    const contW = slide.clientWidth;
    const contH = slide.clientHeight;

    const visibleW = Math.min(1, contW / scaledW);
    const visibleH = Math.min(1, contH / scaledH);
    const rawLeft = (scaledW / 2 - contW / 2 - position.x) / scaledW;
    const rawTop = (scaledH / 2 - contH / 2 - position.y) / scaledH;

    setMinimapRect({
      left: Math.min(Math.max(rawLeft, 0), 1 - visibleW),
      top: Math.min(Math.max(rawTop, 0), 1 - visibleH),
      width: visibleW,
      height: visibleH,
      aspectRatio: baseW / baseH
    });
  }, [scale, position]);

  useEffect(() => {
    updateMinimap();
  }, [updateMinimap, currentIndex, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    window.addEventListener('resize', updateMinimap);
    return () => window.removeEventListener('resize', updateMinimap);
  }, [isOpen, updateMinimap]);

  const jumpFromMinimap = (clientX: number, clientY: number, minimapEl: HTMLElement) => {
    const img = activeImgRef.current;
    const slide = activeSlideRef.current;
    if (!img || !slide || scale <= 1) return;

    const rect = minimapEl.getBoundingClientRect();
    const fracX = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
    const fracY = Math.min(Math.max((clientY - rect.top) / rect.height, 0), 1);

    const scaledW = img.offsetWidth * scale;
    const scaledH = img.offsetHeight * scale;
    const contW = slide.clientWidth;
    const contH = slide.clientHeight;
    const maxX = Math.max(0, (scaledW - contW) / 2);
    const maxY = Math.max(0, (scaledH - contH) / 2);

    const targetX = (0.5 - fracX) * scaledW;
    const targetY = (0.5 - fracY) * scaledH;

    setPosition({
      x: Math.min(Math.max(targetX, -maxX), maxX),
      y: Math.min(Math.max(targetY, -maxY), maxY)
    });
  };

  const [modalId] = useState(() => `lightbox-${Math.random().toString(36).substr(2, 9)}`);

  useEffect(() => {
    if (isOpen) {
      setIsRendered(true);
      setActiveMedia(media);
      setCurrentIndex(startIndex);
      setScale(1);
      setPosition({ x: 0, y: 0 });
    } else {
      setIsVisible(false);
      const timer = setTimeout(() => {
        setIsRendered(false);
        setActiveMedia(null);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [isOpen, startIndex, media]);

  useEffect(() => {
    let raf1: number;
    let raf2: number;
    if (isRendered && isOpen) {
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setIsVisible(true));
      });
    }
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [isRendered, isOpen]);

  useEffect(() => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
    
    if (thumbnailsContainerRef.current) {
      const container = thumbnailsContainerRef.current;
      const thumbnail = container.children[currentIndex] as HTMLElement;
      
      if (thumbnail) {
        const containerWidth = container.offsetWidth;
        const thumbOffset = thumbnail.offsetLeft;
        const thumbWidth = thumbnail.offsetWidth;
        const scrollTarget = thumbOffset - (containerWidth / 2) + (thumbWidth / 2);
        
        container.scrollTo({
          left: scrollTarget,
          behavior: 'smooth'
        });
      }
    }
  }, [currentIndex]);

  const handleNext = useCallback(() => {
    if (activeMedia) {
      setCurrentIndex((prev) => prev < activeMedia.length - 1 ? prev + 1 : prev);
    }
  }, [activeMedia]);

  const handlePrev = useCallback(() => {
    if (activeMedia) {
      setCurrentIndex((prev) => prev > 0 ? prev - 1 : prev);
    }
  }, [activeMedia]);

  useEffect(() => {
    if (isOpen) {
      registerModalToStack(modalId, onClose);
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isOpen) {
        if (e.key === 'ArrowRight') handleNext();
        if (e.key === 'ArrowLeft') handlePrev();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      unregisterModalFromStack(modalId);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, handleNext, handlePrev, onClose, modalId]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      pinchRef.current = { distance: dist, originScale: scale };
      setIsSwiping(false);
      return;
    }

    if (e.touches.length === 1) {
      if (scale > 1) {
        panRef.current = { active: true, moved: false, start: { x: e.touches[0].clientX, y: e.touches[0].clientY }, originPos: position };
      } else if (activeMedia && activeMedia.length > 1) {
        touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        setIsSwiping(false);
        setSwipeOffset(0);
      }
    }
  };

  const calculateBounds = useCallback((newX: number, newY: number, currentScale: number, wrapperEl?: Element) => {
    const img = activeImgRef.current || wrapperEl?.querySelector('img');
    const slide = activeSlideRef.current || wrapperEl?.closest('.slide-container');

    if (!img || !slide) return { x: newX, y: newY };

    const imgWidth = img.offsetWidth * currentScale;
    const imgHeight = img.offsetHeight * currentScale;
    const containerWidth = slide.clientWidth;
    const containerHeight = slide.clientHeight;

    const maxX = Math.max(0, (imgWidth - containerWidth) / 2);
    const maxY = Math.max(0, (imgHeight - containerHeight) / 2);

    return {
      x: Math.min(Math.max(newX, -maxX), maxX),
      y: Math.min(Math.max(newY, -maxY), maxY)
    };
  }, []);
  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      if (pinchRef.current.distance === 0) return;
      const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      const ratio = dist / pinchRef.current.distance;
      const newScale = Math.min(Math.max(1, pinchRef.current.originScale * ratio), 5);
      setScale(newScale);

      if (newScale === 1) {
        setPosition({ x: 0, y: 0 });
      } else {
        const targetEl = e.currentTarget as Element;
        setPosition(prev => calculateBounds(prev.x, prev.y, newScale, targetEl));
      }
      return;
    }

    if (e.touches.length === 1) {
      if (scale > 1 && panRef.current.active) {
        const dx = e.touches[0].clientX - panRef.current.start.x;
        const dy = e.touches[0].clientY - panRef.current.start.y;
        if (!panRef.current.moved && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) {
          panRef.current.moved = true;
        }
        const bounded = calculateBounds(
          panRef.current.originPos.x + dx,
          panRef.current.originPos.y + dy,
          scale,
          e.currentTarget as Element
        );
        setPosition(bounded);
        return;
      }

      if (scale === 1 && touchStart.current && activeMedia && activeMedia.length > 1) {
        const currentX = e.touches[0].clientX;
        const currentY = e.touches[0].clientY;
        const deltaX = currentX - touchStart.current.x;
        const deltaY = currentY - touchStart.current.y;

        if (!isSwiping) {
          if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 10) {
            setIsSwiping(true);
          } else if (Math.abs(deltaY) > 10) {
            touchStart.current = null;
            return;
          }
        }

        if (isSwiping) {
          let effectiveDelta = deltaX;
          if (isRtl) {
            if (currentIndex === 0 && deltaX < 0) effectiveDelta *= 0.3;
            if (currentIndex === activeMedia.length - 1 && deltaX > 0) effectiveDelta *= 0.3;
          } else {
            if (currentIndex === 0 && deltaX > 0) effectiveDelta *= 0.3;
            if (currentIndex === activeMedia.length - 1 && deltaX < 0) effectiveDelta *= 0.3;
          }
          setSwipeOffset(effectiveDelta);
        }
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    panRef.current.active = false;
    if (scale > 1) return;

    if (!touchStart.current || !activeMedia || activeMedia.length <= 1) {
      setIsSwiping(false);
      setSwipeOffset(0);
      return;
    }
    if (isSwiping) {
      const deltaX = e.changedTouches[0].clientX - touchStart.current.x;
      if (isRtl) {
        if (deltaX > 50) handleNext();
        else if (deltaX < -50) handlePrev();
      } else {
        if (deltaX < -50) handleNext();
        else if (deltaX > 50) handlePrev();
      }
    }
    setIsSwiping(false);
    setSwipeOffset(0);
    touchStart.current = null;
  };

  const handleWheel = (e: React.WheelEvent) => {
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    const newScale = Math.min(Math.max(1, scale + delta), 5);
    setScale(newScale);

    if (newScale === 1) {
      setPosition({ x: 0, y: 0 });
    } else {
      const targetEl = e.currentTarget as Element;
      setPosition(prev => calculateBounds(prev.x, prev.y, newScale, targetEl));
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (scale > 1) {
      e.preventDefault();
      panRef.current = { active: true, moved: false, start: { x: e.clientX, y: e.clientY }, originPos: position };
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (panRef.current.active && scale > 1) {
      const dx = e.clientX - panRef.current.start.x;
      const dy = e.clientY - panRef.current.start.y;
      if (!panRef.current.moved && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) {
        panRef.current.moved = true;
      }
      const bounded = calculateBounds(
        panRef.current.originPos.x + dx,
        panRef.current.originPos.y + dy,
        scale,
        e.currentTarget as Element
      );
      setPosition(bounded);
    }
  };

  const handleMouseUp = () => {
    panRef.current.active = false;
  };

  const handleImageClick = () => {
    if (scale > 1 && panRef.current.moved) {
      return;
    }
    if (scale > 1) {
      setScale(1);
      setPosition({ x: 0, y: 0 });
    } else {
      setScale(2);
    }
  };

  if (!isRendered || !activeMedia || activeMedia.length === 0) return null;

  return createPortal(
    <div onClick={onClose} className={`fixed inset-0 bg-black/80 backdrop-blur-2xl z-70 flex flex-col items-center transition-opacity duration-300 ${isVisible ? 'opacity-100' : 'opacity-0'}`}>

      <button onClick={(e) => { e.stopPropagation(); onClose(); }} className="absolute top-6 right-6 text-white/70 hover:text-white bg-black/20 hover:bg-black/40 rounded-full p-2.5 transition-all duration-300 z-50 backdrop-blur-md cursor-pointer border border-white/10 shadow-lg hover:shadow-xl">
        <Icon name="X" size={28} />
      </button>

      {activeMedia.length > 1 && currentIndex > 0 && (
        <button onClick={(e) => { e.stopPropagation(); handlePrev(); }} className="hidden md:flex absolute left-6 top-1/2 -translate-y-1/2 bg-black/20 text-white/70 hover:text-white rounded-full w-14 h-14 items-center justify-center hover:bg-black/40 z-50 transition-all duration-300 backdrop-blur-md cursor-pointer border border-white/10 shadow-lg hover:shadow-xl"><Icon name="ChevronLeft" size={36} /></button>
      )}

      {activeMedia.length > 1 && currentIndex < activeMedia.length - 1 && (
        <button onClick={(e) => { e.stopPropagation(); handleNext(); }} className="hidden md:flex absolute right-6 top-1/2 -translate-y-1/2 bg-black/20 text-white/70 hover:text-white rounded-full w-14 h-14 items-center justify-center hover:bg-black/40 z-50 transition-all duration-300 backdrop-blur-md cursor-pointer border border-white/10 shadow-lg hover:shadow-xl"><Icon name="ChevronRight" size={36} /></button>
      )}

      <div
        className="flex-1 relative w-full overflow-hidden min-h-0"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{ touchAction: 'none' }}
      >
        <div
          className="flex h-full w-full"
          style={{
            transform: `translateX(calc(${isRtl ? '' : '-'}${currentIndex * 100}% + ${swipeOffset}px))`,
            transition: isSwiping ? 'none' : 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            willChange: 'transform'
          }}
        >
          {activeMedia.map((m, index) => (
            <div 
              key={index}
              ref={currentIndex === index ? activeSlideRef : null}
              className="slide-container flex-none w-full h-full flex items-center justify-center relative p-4 lg:p-8"
            >
              <div className="relative flex items-center justify-center">
                <div
                  className={`flex items-center justify-center transition-opacity duration-300 ${isVisible ? (currentIndex === index ? 'opacity-100' : 'opacity-40') : 'opacity-0'}`}
                  style={currentIndex === index ? {
                    transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
                    transition: panRef.current.active ? 'none' : 'transform 0.3s cubic-bezier(0.33, 1, 0.68, 1)',
                    cursor: scale > 1 ? (panRef.current.active ? 'grabbing' : 'grab') : 'zoom-in'
                  } : { transform: 'scale(1)' }}
                  onWheel={currentIndex === index ? handleWheel : undefined}
                  onMouseDown={currentIndex === index ? handleMouseDown : undefined}
                  onMouseMove={currentIndex === index ? handleMouseMove : undefined}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={handleMouseUp}
                  onClick={(e) => { 
                    e.stopPropagation(); 
                    if (currentIndex === index) handleImageClick(); 
                  }}
                >
                  <img
                    ref={currentIndex === index ? activeImgRef : null}
                    src={m.url}
                    alt={m.caption || t('fullScaleView')}
                    loading={Math.abs(currentIndex - index) <= 1 ? "eager" : "lazy"}
                    onLoad={currentIndex === index ? updateMinimap : undefined}
                    className="max-w-[95vw] max-h-[75vh] object-contain shadow-2xl pointer-events-none"
                    draggable={false}
                  />
                </div>

                {(m.caption || m.copyright) && currentIndex === index && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className={`absolute top-full left-1/2 -translate-x-1/2 mt-4 text-center w-max min-w-[200px] max-w-[90vw] transition-all duration-300 ${isVisible && scale === 1 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'
                      }`}
                  >
                    {m.caption && <p className="font-semibold text-sm md:text-base text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] whitespace-normal">{m.caption}</p>}
                    {m.copyright && <p className="text-xs md:text-sm text-white/80 drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] mt-0.5">{m.copyright}</p>}
                  </div>
                )}
              </div>

            </div>
          ))}
        </div>
      </div>

      {activeMedia.length > 1 && (
        <div 
          className="absolute top-0 left-1/2 -translate-x-1/2 w-fit max-w-[95vw] md:max-w-[80vw] pt-6 pb-12 flex justify-center z-40"
          onMouseEnter={() => setIsNavHovered(true)}
          onMouseLeave={() => setIsNavHovered(false)}
        >
          <div 
            onClick={(e) => e.stopPropagation()} 
            className={`transition-all duration-300 ease-in-out w-fit max-w-full ${
              scale > 1 && !isNavHovered ? 'opacity-0 -translate-y-8 pointer-events-none' : 'opacity-100 translate-y-0 pointer-events-auto'
            }`}
          >
            <div 
              ref={thumbnailsContainerRef}
              className="flex gap-3 p-3 bg-black/40 backdrop-blur-xl rounded-2xl overflow-x-auto w-fit max-w-full border border-white/20 shadow-2xl relative"
            >
              {activeMedia.map((m, i) =>
                <img
                  key={i}
                  src={m.url}
                  onClick={() => setCurrentIndex(i)}
                  className={`shrink-0 w-16 h-16 object-cover rounded-xl cursor-pointer border-2 transition-all ${i === currentIndex ? 'border-accent scale-105 shadow-md' : 'border-transparent hover:border-white/50 opacity-60 hover:opacity-100'}`}
                  alt={`${t('thumbnail' as any)} ${i + 1}`}
                />
              )}
            </div>
          </div>
        </div>
      )}
      {scale > 1 && minimapRect && activeMedia[currentIndex] && (
        <div
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            minimapDragRef.current = true;
            jumpFromMinimap(e.clientX, e.clientY, e.currentTarget);
          }}
          onMouseMove={(e) => {
            if (!minimapDragRef.current) return;
            e.stopPropagation();
            jumpFromMinimap(e.clientX, e.clientY, e.currentTarget);
          }}
          onMouseUp={() => { minimapDragRef.current = false; }}
          onMouseLeave={() => { minimapDragRef.current = false; }}
          className="fixed bottom-6 right-6 z-50 bg-black/60 backdrop-blur-md border border-white/25 rounded-xl shadow-2xl overflow-hidden cursor-crosshair select-none animate-fade-in"
          style={{
            width: minimapRect.aspectRatio >= 1 ? 140 : Math.max(56, 140 * minimapRect.aspectRatio),
            height: minimapRect.aspectRatio >= 1 ? Math.max(56, 140 / minimapRect.aspectRatio) : 140
          }}
        >
          <img
            src={activeMedia[currentIndex].url}
            alt=""
            className="w-full h-full object-fill opacity-75 pointer-events-none"
            draggable={false}
          />
          <div
            className="absolute border-2 border-accent bg-accent/20 shadow-[0_0_0_9999px_rgba(0,0,0,0.4)] pointer-events-none rounded-[2px]"
            style={{
              left: `${minimapRect.left * 100}%`,
              top: `${minimapRect.top * 100}%`,
              width: `${minimapRect.width * 100}%`,
              height: `${minimapRect.height * 100}%`
            }}
          />
          <div className="absolute bottom-1 right-1.5 text-[10px] font-bold text-white drop-shadow pointer-events-none">
            {scale.toFixed(1)}×
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
