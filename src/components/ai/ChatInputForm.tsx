import React, { useRef, useState, useMemo, useEffect, useCallback } from 'react';
import { Icon } from '../common';
import { transcribeAudioWithGemini } from '../../services';
import type { KeyData } from '../../types';

export interface ChatInputFormProps {
  userInput: string;
  setUserInput: React.Dispatch<React.SetStateAction<string>>;
  selectedImage: { file: File; base64: string; mimeType: string; url: string } | null;
  setSelectedImage: React.Dispatch<React.SetStateAction<{ file: File; base64: string; mimeType: string; url: string } | null>>;
  processAndSetImage: (file: File) => Promise<void>;
  onSubmit: () => void;
  t: (key: string) => string;
  isEnabled: boolean;
  isThinking: boolean;
  geminiApiKey: string;
  appMode: 'identify' | 'build';
  keyData: KeyData | null;
  lang?: string;
  onImageClick?: (url: string) => void;
  onVoiceError?: (message: string) => void;
}

const WAVEFORM_BARS = 40;

const normalizeSpeechLang = (code?: string): string => {
  const raw = (code || (typeof navigator !== 'undefined' ? navigator.language : '') || 'en-US').trim();
  const parts = raw.split(/[-_]/);
  if (parts.length === 2) {
    return `${parts[0].toLowerCase()}-${parts[1].toUpperCase()}`;
  }
  return parts[0].toLowerCase() || 'en-US';
};

const getSupportedAudioMimeType = (): string => {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/ogg',
    'audio/mp4'
  ];
  return candidates.find(type => MediaRecorder.isTypeSupported(type)) || '';
};

const blobToBase64 = (blob: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
};

export const ChatInputForm = React.memo<ChatInputFormProps>(({
  userInput, setUserInput, selectedImage, setSelectedImage, processAndSetImage, onSubmit, t, isEnabled, isThinking, geminiApiKey, appMode, keyData, lang = 'en', onImageClick, onVoiceError
}) => {
  const [mentionState, setMentionState] = useState<{ active: boolean; search: string; startIndex: number }>({ active: false, search: '', startIndex: -1 });
  const [mentionSelectedIndex, setMentionSelectedIndex] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isMultiline, setIsMultiline] = useState(false);
  const [waveLevels, setWaveLevels] = useState<number[]>(() => Array(WAVEFORM_BARS).fill(0.18));

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const mentionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingModeRef = useRef<'speech' | 'recorder' | null>(null);
  const transcriptionIdRef = useRef(0);
  const isMountedRef = useRef(true);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const expandedAtLengthRef = useRef<number | null>(null);

  const hasContent = Boolean(userInput.trim() || selectedImage);
  const isStacked = Boolean(selectedImage) || (isMultiline && !isListening && !isTranscribing);

  const hasSpeechRecognition = typeof window !== 'undefined' && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  const hasMediaRecorder = typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  const canUseVoiceInput = hasSpeechRecognition || hasMediaRecorder;

  const stopWaveform = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => { });
      audioContextRef.current = null;
    }
    analyserRef.current = null;
  }, []);

  const startWaveform = useCallback((stream?: MediaStream) => {
    stopWaveform();

    if (stream && typeof AudioContext !== 'undefined') {
      try {
        const audioCtx = new AudioContext();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.75;
        source.connect(analyser);

        audioContextRef.current = audioCtx;
        analyserRef.current = analyser;
      } catch {
        // Fall back to gentle synthetic animation below
      }
    }

    const dataArray = analyserRef.current ? new Uint8Array(analyserRef.current.frequencyBinCount) : null;
    let lastUpdate = 0;

    const tick = (now: number) => {
      if (!isMountedRef.current) return;
      if (now - lastUpdate > 50) {
        lastUpdate = now;
        if (analyserRef.current && dataArray) {
          analyserRef.current.getByteFrequencyData(dataArray);
          const next = Array.from({ length: WAVEFORM_BARS }, (_, i) => {
            const idx = Math.floor((i / WAVEFORM_BARS) * dataArray.length);
            const normalized = dataArray[idx] / 255;
            return Math.max(0.14, Math.min(1, normalized * 1.15 + 0.14));
          });
          setWaveLevels(next);
        } else {
          // Subtle synthetic wave for SpeechRecognition mode (no raw MediaStream)
          const tSec = now / 180;
          const next = Array.from({ length: WAVEFORM_BARS }, (_, i) => {
            const wave = Math.sin(tSec + i * 0.45) * 0.28 + Math.cos(tSec * 0.7 - i * 0.25) * 0.18;
            return Math.max(0.14, Math.min(0.95, 0.35 + wave));
          });
          setWaveLevels(next);
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [stopWaveform]);

  const stopMediaStream = useCallback(() => {
    stopWaveform();
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
  }, [stopWaveform]);

  const reportVoiceError = useCallback((err: unknown, fallback: string) => {
    let message = fallback;
    if (err instanceof Error) {
      const msg = err.message;
      const knownErrors = [
        'errApiKeyNotConfigured',
        'errInvalidApiKey',
        'errApiQuotaExceeded',
        'errNetworkError',
        'errApiUnknown'
      ];
      if (knownErrors.includes(msg)) {
        message = t(msg as any);
      } else if (msg.startsWith('errApiUnknown:')) {
        message = `${t('errApiUnknown' as any)} (${msg.replace('errApiUnknown:', '').trim()})`;
      } else if (msg) {
        message = msg;
      }
    }
    onVoiceError?.(message);
  }, [onVoiceError, t]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      transcriptionIdRef.current += 1;
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch { }
        recognitionRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.onstop = null;
          mediaRecorderRef.current.stop();
        } catch { }
        mediaRecorderRef.current = null;
      }
      stopMediaStream();
    };
  }, [stopMediaStream]);

  useEffect(() => {
    if (!isListening) {
      stopWaveform();
      setWaveLevels(Array(WAVEFORM_BARS).fill(0.18));
    }
  }, [isListening, stopWaveform]);

  const appendTranscript = useCallback((transcript: string) => {
    const cleaned = transcript.trim();
    if (!cleaned || !isMountedRef.current) return;
    setUserInput(prev => prev ? `${prev.trimEnd()} ${cleaned}` : cleaned);
    textareaRef.current?.focus();
  }, [setUserInput]);

  const startMediaRecorder = useCallback(async () => {
    if (!hasMediaRecorder) {
      onVoiceError?.('Voice input is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isMountedRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const mimeType = getSupportedAudioMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const effectiveMimeType = recorder.mimeType || mimeType || 'audio/webm';

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        stopMediaStream();
        mediaRecorderRef.current = null;
        recordingModeRef.current = null;
        if (isMountedRef.current) {
          setIsListening(false);
          setIsTranscribing(false);
          onVoiceError?.('Microphone recording failed.');
        }
      };

      recorder.onstop = async () => {
        stopMediaStream();
        mediaRecorderRef.current = null;
        recordingModeRef.current = null;
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];

        if (!isMountedRef.current) return;
        setIsListening(false);

        if (chunks.length === 0) return;
        const audioBlob = new Blob(chunks, { type: effectiveMimeType });
        if (audioBlob.size < 200) return;

        const currentId = ++transcriptionIdRef.current;
        setIsTranscribing(true);
        try {
          const base64 = await blobToBase64(audioBlob);
          const transcript = await transcribeAudioWithGemini(base64, effectiveMimeType, geminiApiKey, normalizeSpeechLang(lang));
          if (transcriptionIdRef.current !== currentId) return; // cancelled
          appendTranscript(transcript);
        } catch (err) {
          if (transcriptionIdRef.current !== currentId) return; // cancelled
          reportVoiceError(err, 'Could not transcribe audio.');
        } finally {
          if (isMountedRef.current && transcriptionIdRef.current === currentId) {
            setIsTranscribing(false);
          }
        }
      };

      mediaRecorderRef.current = recorder;
      recordingModeRef.current = 'recorder';
      setIsListening(true);
      startWaveform(stream);
      recorder.start();
    } catch (err: any) {
      stopMediaStream();
      mediaRecorderRef.current = null;
      recordingModeRef.current = null;
      if (isMountedRef.current) {
        setIsListening(false);
      }
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        onVoiceError?.('Microphone permission was denied.');
      } else {
        onVoiceError?.('Could not access the microphone.');
      }
    }
  }, [appendTranscript, geminiApiKey, hasMediaRecorder, lang, onVoiceError, reportVoiceError, startWaveform, stopMediaStream]);

  const toggleVoiceInput = () => {
    if (!canUseVoiceInput) return;

    if (isTranscribing) {
      transcriptionIdRef.current += 1; // invalidate in-flight transcription
      setIsTranscribing(false);
      return;
    }

    if (isListening) {
      if (recordingModeRef.current === 'speech' && recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch { }
        recognitionRef.current = null;
        recordingModeRef.current = null;
        setIsListening(false);
        return;
      }
      if (recordingModeRef.current === 'recorder' && mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try { mediaRecorderRef.current.stop(); } catch { }
        return;
      }
      setIsListening(false);
      return;
    }

    if (!hasSpeechRecognition) {
      void startMediaRecorder();
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = normalizeSpeechLang(lang);
    recognition.interimResults = false;
    recognition.continuous = false;

    let shouldFallbackToRecorder = false;

    recognition.onresult = (event: any) => {
      const transcript = Array.from(event.results)
        .map((r: any) => r[0]?.transcript || '')
        .join(' ')
        .trim();
      appendTranscript(transcript);
    };

    recognition.onerror = (event: any) => {
      const code = event?.error;
      if (code === 'not-allowed') {
        onVoiceError?.('Microphone permission was denied.');
      } else if (code === 'audio-capture') {
        onVoiceError?.('No microphone was found.');
      } else if (code && code !== 'no-speech' && code !== 'aborted' && hasMediaRecorder) {
        shouldFallbackToRecorder = true;
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      recordingModeRef.current = null;
      setIsListening(false);
      if (shouldFallbackToRecorder && isMountedRef.current) {
        void startMediaRecorder();
      }
    };

    recognitionRef.current = recognition;
    recordingModeRef.current = 'speech';
    setIsListening(true);
    startWaveform();
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      recordingModeRef.current = null;
      setIsListening(false);
      if (hasMediaRecorder) {
        void startMediaRecorder();
      }
    }
  };

  const allMentionableItems = useMemo(() => {
    if (appMode === 'build' || !keyData) return [];
    const entities = Array.from(keyData.allEntities.values()).map((e: any) => ({ type: 'entity' as const, id: e.id, name: e.name }));
    const features = Array.from(keyData.allFeatures.values()).map((f: any) => {
      const name = f.parentName ? `${f.parentName}: ${f.name}` : f.name;
      return { type: 'feature' as const, id: f.id, name };
    });
    return [...entities, ...features].sort((a, b) => b.name.length - a.name.length);
  }, [keyData, appMode]);

  const mentionOptions = useMemo(() => {
    if (!mentionState.active || appMode === 'build' || !keyData) return [];
    const search = mentionState.search.toLowerCase();
    if (!search) return allMentionableItems.slice(0, 30);
    return allMentionableItems.filter(item => item.name.toLowerCase().includes(search)).slice(0, 30);
  }, [mentionState.active, mentionState.search, allMentionableItems, appMode, keyData]);

  useEffect(() => {
    if (mentionState.active && mentionRefs.current[mentionSelectedIndex]) {
      mentionRefs.current[mentionSelectedIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }, [mentionSelectedIndex, mentionState.active]);

  let placeholder = t('aiWaiting');
  if (!geminiApiKey) placeholder = t('aiNeedApi');
  else if (!isEnabled) placeholder = t('aiNeedKey');
  else if (isTranscribing) placeholder = 'Transcribing audio...';
  else placeholder = t('aiDescribe');

  const adjustHeight = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea || textarea.offsetWidth === 0) return;

    textarea.style.height = '0px';
    const scrollHeight = textarea.scrollHeight;
    textarea.style.height = `${scrollHeight}px`;

    // Single line is ~46px (pt-3 + pb-2 + text-base leading-relaxed); 2 lines is ~72px
    const isWrapped = userInput.includes('\n') || scrollHeight > 54;

    if (!userInput) {
      expandedAtLengthRef.current = null;
      setIsMultiline(false);
    } else if (isWrapped) {
      if (expandedAtLengthRef.current === null) {
        expandedAtLengthRef.current = userInput.length;
      }
      setIsMultiline(true);
    } else if (
      expandedAtLengthRef.current !== null &&
      userInput.length < expandedAtLengthRef.current - 4
    ) {
      expandedAtLengthRef.current = null;
      setIsMultiline(false);
    }
  }, [userInput]);

  useEffect(() => {
    if (!isListening && !isTranscribing) adjustHeight();
  }, [userInput, selectedImage, placeholder, isListening, isTranscribing, adjustHeight]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    let lastWidth = textarea.offsetWidth;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const newWidth = entry.contentRect.width;
        if (newWidth !== lastWidth) {
          lastWidth = newWidth;
          adjustHeight();
        }
      }
    });
    ro.observe(textarea);
    return () => ro.disconnect();
  }, [adjustHeight]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processAndSetImage(file);
    e.target.value = '';
  };

  const removeSelectedImage = () => {
    if (selectedImage) {
      URL.revokeObjectURL(selectedImage.url);
      setSelectedImage(null);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        e.preventDefault();
        const file = items[i].getAsFile();
        if (!file) continue;
        processAndSetImage(file);
        break;
      }
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setUserInput(val);

    const cursor = e.target.selectionStart;
    const textBeforeCursor = val.slice(0, cursor);
    const lastAt = textBeforeCursor.lastIndexOf('@');

    if (lastAt !== -1) {
      const searchStr = textBeforeCursor.slice(lastAt + 1);
      if (!searchStr.includes('\n') && searchStr.length < 50) {
        setMentionState({ active: true, search: searchStr, startIndex: lastAt });
        setMentionSelectedIndex(0);
      } else {
        setMentionState({ active: false, search: '', startIndex: -1 });
      }
    } else {
      setMentionState({ active: false, search: '', startIndex: -1 });
    }
  };

  const insertMention = (item: { name: string }) => {
    const before = userInput.slice(0, mentionState.startIndex);
    const after = userInput.slice(textareaRef.current?.selectionStart ?? userInput.length);
    const newVal = `${before}@${item.name} ${after}`;
    setUserInput(newVal);
    setMentionState({ active: false, search: '', startIndex: -1 });

    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        const newPos = before.length + item.name.length + 2;
        textareaRef.current.selectionStart = newPos;
        textareaRef.current.selectionEnd = newPos;
      }
    }, 0);
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    onSubmit();
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionState.active && mentionOptions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionSelectedIndex(prev => (prev + 1) % mentionOptions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionSelectedIndex(prev => (prev - 1 + mentionOptions.length) % mentionOptions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        insertMention(mentionOptions[mentionSelectedIndex]);
        return;
      }
      if (e.key === 'Escape') {
        setMentionState({ active: false, search: '', startIndex: -1 });
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const renderHighlights = () => {
    if (!userInput) return null;
    let elements: React.ReactNode[] = [];
    let remaining = userInput;
    let keyCounter = 0;

    while (remaining) {
      const atIndex = remaining.indexOf('@');
      if (atIndex === -1) {
        elements.push(<span key={keyCounter++}>{remaining}</span>);
        break;
      }
      if (atIndex > 0) {
        elements.push(<span key={keyCounter++}>{remaining.slice(0, atIndex)}</span>);
      }
      remaining = remaining.slice(atIndex);

      let matchedName = null;
      let matchedType = null;
      for (const item of allMentionableItems) {
        if (remaining.substring(1).toLowerCase().startsWith(item.name.toLowerCase())) {
          const nextChar = remaining.charAt(1 + item.name.length);
          if (!nextChar || /^[\s,.'";:!?()\[\]{}]+$/.test(nextChar)) {
            matchedName = item.name;
            matchedType = item.type;
            break;
          }
        }
      }

      if (matchedName) {
        const matchText = remaining.slice(0, 1 + matchedName.length);
        const colorClass = matchedType === 'entity' ? 'bg-accent/20 text-accent' : 'bg-green-500/20 text-green-600';
        elements.push(<span key={keyCounter++} className={`rounded-sm ${colorClass}`}>{matchText}</span>);
        remaining = remaining.slice(1 + matchedName.length);
      } else {
        elements.push(<span key={keyCounter++}>@</span>);
        remaining = remaining.slice(1);
      }
    }
    return elements;
  };

  return (
    <form onSubmit={handleSubmit} className="p-3 pt-1 relative flex flex-col shrink-0">
      {mentionState.active && mentionOptions.length > 0 && (
        <div className="absolute bottom-full left-3 right-3 bg-panel-bg border border-border rounded-xl shadow-lg mb-2 max-h-48 overflow-y-auto z-10 flex flex-col py-1 animate-fade-in-up">
          {mentionOptions.map((opt, idx) => (
            <button
              key={`${opt.type}-${opt.id}`}
              ref={el => { mentionRefs.current[idx] = el; }}
              type="button"
              className={`text-left px-3 py-2 text-sm transition-colors ${idx === mentionSelectedIndex ? 'bg-accent/10 text-accent' : 'hover:bg-hover-bg text-text'}`}
              onClick={() => insertMention(opt)}
            >
              <span className="text-[10px] font-bold opacity-50 uppercase mr-2 inline-block w-8">{opt.type === 'entity' ? t('ent') : t('feat')}</span>
              {opt.name}
            </button>
          ))}
        </div>
      )}
      <div className={`relative flex w-full border border-white/20 dark:border-white/10 rounded-3xl bg-bg/80 backdrop-blur-md shadow-inner transition-all focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20 ${isStacked ? 'flex-wrap items-center px-1.5 pb-1.5' : 'items-center'} ${(!isEnabled || isThinking || !geminiApiKey) ? 'opacity-60 grayscale-30' : ''}`}>
        <div className={`shrink-0 flex items-center justify-center ${isStacked ? 'order-2 mr-auto' : 'pl-1.5'}`}>
          <input type="file" ref={imageInputRef} onChange={handleImageChange} accept="image/*" className="hidden" />
          <button type="button" onClick={() => imageInputRef.current?.click()} disabled={!isEnabled || isThinking || !geminiApiKey || isListening || isTranscribing} className="w-9 h-9 text-gray-500 hover:text-accent rounded-full flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed disabled:hover:text-gray-500 hover:bg-hover-bg" title={t('uploadImage')}>
            <Icon name="Image" size={20} />
          </button>
        </div>
        <div className={`relative overflow-hidden flex flex-col justify-center ${isStacked ? 'order-1 w-full px-1' : 'flex-1 min-w-0'}`}>
          {selectedImage && (
            <div className="pt-3 px-2 pb-1">
              <div className="relative inline-block">
                <img
                  src={selectedImage.url}
                  alt={t('preview')}
                  onClick={() => onImageClick?.(selectedImage.url)}
                  className="h-16 w-16 object-cover rounded-md border border-border cursor-pointer hover:opacity-90 transition-opacity"
                />
                <button type="button" onClick={removeSelectedImage} className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-0.5 hover:bg-red-600 transition-colors shadow-sm cursor-pointer z-20">
                  <Icon name="X" size={12} />
                </button>
              </div>
            </div>
          )}
          {isListening || isTranscribing ? (
            <div
              className={`flex items-center justify-center gap-[3px] h-11 px-4 w-full ${isTranscribing ? 'opacity-60 animate-pulse' : ''}`}
              aria-label={isTranscribing ? 'Transcribing audio' : 'Recording audio'}
              role="status"
            >
              {waveLevels.map((level, i) => (
                <span
                  key={i}
                  className="w-[2px] rounded-full bg-gray-400 dark:bg-gray-300 transition-[height] duration-75"
                  style={{ height: `${Math.round(level * 22)}px` }}
                />
              ))}
            </div>
          ) : (
            <div className="relative w-full">
              <div
                ref={backdropRef}
                className="absolute inset-0 w-full h-full pt-3 pb-2 px-3 text-base pointer-events-none whitespace-pre-wrap wrap-break-word overflow-y-auto font-sans text-text leading-relaxed"
                style={{ maxHeight: '120px' }}
                aria-hidden="true"
              >
                {!userInput ? <span className="text-gray-400">{placeholder}</span> : <>{renderHighlights()}{userInput.endsWith('\n') ? '\u200b' : null}</>}
              </div>
              <textarea
                ref={textareaRef}
                rows={1}
                value={userInput}
                onChange={handleInputChange}
                onKeyDown={handleTextareaKeyDown}
                onScroll={(e) => { if (backdropRef.current) backdropRef.current.scrollTop = e.currentTarget.scrollTop; }}
                onPaste={handlePaste}
                placeholder={placeholder}
                disabled={!isEnabled || isThinking || !geminiApiKey}
                className="w-full pt-3 pb-2 px-3 text-base bg-transparent resize-none overflow-y-auto focus:outline-none z-10 font-sans placeholder-transparent leading-relaxed whitespace-pre-wrap wrap-break-word selection:bg-accent/25"
                style={{ maxHeight: '120px', color: 'inherit', WebkitTextFillColor: 'transparent', caretColor: 'currentColor' }}
                spellCheck="false"
              />
            </div>
          )}
        </div>
        <div className={`shrink-0 flex items-center justify-center ${isStacked ? 'order-3' : 'pr-1.5'}`}>
          {canUseVoiceInput && (
            <button
              type="button"
              onClick={toggleVoiceInput}
              disabled={!isEnabled || isThinking || !geminiApiKey}
              className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed ${isListening || isTranscribing
                ? 'bg-gray-500/20 text-text hover:bg-gray-500/30'
                : 'text-gray-500 hover:text-accent hover:bg-hover-bg disabled:hover:text-gray-500'
                }`}
              title={isTranscribing ? 'Cancel transcription' : (isListening ? 'Stop recording' : 'Voice input')}
              aria-label={isTranscribing ? 'Cancel transcription' : (isListening ? 'Stop recording' : 'Voice input')}
            >
              {isTranscribing && (
                <span
                  className="absolute inset-0 rounded-full border-2 border-transparent border-t-accent animate-spin pointer-events-none"
                  aria-hidden="true"
                />
              )}
              <Icon
                name={isListening || isTranscribing ? 'Square' : 'Mic'}
                size={isListening || isTranscribing ? 12 : 18}
                className={isListening || isTranscribing ? 'fill-current' : undefined}
              />
            </button>
          )}
          {(hasContent || isListening || isTranscribing) && (
            <button
              type="submit"
              disabled={!isEnabled || isThinking || !geminiApiKey || isListening || isTranscribing}
              className="w-9 h-9 ml-1 shrink-0 bg-accent text-white rounded-full flex items-center justify-center disabled:bg-accent/50 transition-colors hover:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-bg focus:ring-accent cursor-pointer disabled:cursor-not-allowed shadow-md animate-fade-in"
            >
              <Icon name="ArrowUp" size={20} />
            </button>
          )}
        </div>
      </div>
    </form>
  );
});
