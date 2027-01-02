import React, { useEffect, useCallback, useState } from 'react';
import { Icon } from './Icon';

interface MarkdownToolbarProps {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onChange: (value: string) => void;
  value: string;
  defaultMode?: 'simple' | 'extended';
}

export const MarkdownToolbar: React.FC<MarkdownToolbarProps> = ({
  textareaRef,
  onChange,
  value,
  defaultMode = 'simple',
}) => {
  const [isExtended, setIsExtended] = useState(defaultMode === 'extended');

  const insertFormatting = useCallback(
    (prefix: string, suffix: string = '') => {
      if (!textareaRef.current) return;
      const textarea = textareaRef.current;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const selectedText = value.substring(start, end);

      const newText = value.substring(0, start) + prefix + selectedText + suffix + value.substring(end);
      onChange(newText);

      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(start + prefix.length, end + prefix.length);
      }, 0);
    },
    [textareaRef, value, onChange]
  );

  const insertBlockFormatting = useCallback(
    (prefix: string) => {
      if (!textareaRef.current) return;
      const textarea = textareaRef.current;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;

      let lineStart = value.lastIndexOf('\n', start - 1);
      lineStart = lineStart === -1 ? 0 : lineStart + 1;

      const newText = value.substring(0, lineStart) + prefix + value.substring(lineStart);
      onChange(newText);

      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(start + prefix.length, end + prefix.length);
      }, 0);
    },
    [textareaRef, value, onChange]
  );

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === 'b') {
          e.preventDefault();
          insertFormatting('**', '**');
        } else if (e.key.toLowerCase() === 'i') {
          e.preventDefault();
          insertFormatting('*', '*');
        } else if (e.key.toLowerCase() === 'k') {
          e.preventDefault();
          insertFormatting('[', '](url)');
        } else if (e.key.toLowerCase() === 'e') {
          e.preventDefault();
          insertFormatting('`', '`');
        }
      }
    };

    textarea.addEventListener('keydown', handleKeyDown);
    return () => textarea.removeEventListener('keydown', handleKeyDown);
  }, [insertFormatting]);

  const btnClass =
    'p-1 hover:bg-hover-bg rounded text-gray-500 hover:text-accent transition-colors cursor-pointer shrink-0';
  const dividerClass = 'w-px h-3 bg-border mx-1 shrink-0';

  return (
    <div
      className="flex items-center gap-0.5 p-1 bg-panel-bg/80 backdrop-blur-sm border border-white/20 dark:border-white/10 rounded-lg w-max max-w-full overflow-x-auto custom-scrollbar shadow-sm"
      onMouseDown={(e) => e.preventDefault()}
    >
      {/* Heading (Extended only) */}
      {isExtended && (
        <>
          <button
            type="button"
            onClick={() => insertBlockFormatting('## ')}
            className={btnClass}
            title="Heading"
          >
            <Icon name="Heading" size={14} />
          </button>
          <div className={dividerClass} />
        </>
      )}

      {/* Text styles */}
      <button type="button" onClick={() => insertFormatting('**', '**')} className={btnClass} title="Bold (Ctrl/Cmd+B)">
        <Icon name="Bold" size={14} />
      </button>
      <button type="button" onClick={() => insertFormatting('*', '*')} className={btnClass} title="Italic (Ctrl/Cmd+I)">
        <Icon name="Italic" size={14} />
      </button>
      {isExtended && (
        <button type="button" onClick={() => insertFormatting('~~', '~~')} className={btnClass} title="Strikethrough">
          <Icon name="Strikethrough" size={14} />
        </button>
      )}

      <div className={dividerClass} />

      {/* Lists & quotes */}
      <button type="button" onClick={() => insertBlockFormatting('- ')} className={btnClass} title="Bulleted List">
        <Icon name="List" size={14} />
      </button>
      <button type="button" onClick={() => insertBlockFormatting('1. ')} className={btnClass} title="Numbered List">
        <Icon name="ListOrdered" size={14} />
      </button>
      {isExtended && (
        <>
          <button type="button" onClick={() => insertBlockFormatting('- [ ] ')} className={btnClass} title="Task List">
            <Icon name="CheckSquare" size={14} />
          </button>
          <button type="button" onClick={() => insertBlockFormatting('> ')} className={btnClass} title="Quote">
            <Icon name="Quote" size={14} />
          </button>
        </>
      )}

      {/* Code (Extended only) */}
      {isExtended && (
        <>
          <div className={dividerClass} />
          <button
            type="button"
            onClick={() => insertFormatting('`', '`')}
            className={btnClass}
            title="Inline Code (Ctrl/Cmd+E)"
          >
            <Icon name="Code" size={14} />
          </button>
          <button
            type="button"
            onClick={() => insertFormatting('```\n', '\n```')}
            className={btnClass}
            title="Code Block"
          >
            <Icon name="SquareCode" size={14} />
          </button>
        </>
      )}

      <div className={dividerClass} />

      {/* Inserts */}
      <button type="button" onClick={() => insertFormatting('[', '](url)')} className={btnClass} title="Link (Ctrl/Cmd+K)">
        <Icon name="Link" size={14} />
      </button>
      {isExtended && (
        <>
          <button type="button" onClick={() => insertFormatting('![alt](', ')')} className={btnClass} title="Image">
            <Icon name="Image" size={14} />
          </button>
          <button type="button" onClick={() => insertFormatting('\n---\n')} className={btnClass} title="Horizontal Rule">
            <Icon name="Minus" size={14} />
          </button>
        </>
      )}

      <div className={dividerClass} />

      {/* Mode toggle */}
      <button
        type="button"
        onClick={() => setIsExtended((prev) => !prev)}
        className={btnClass}
        title={isExtended ? 'Simple toolbar' : 'More formatting options'}
      >
        <Icon name={isExtended ? 'ChevronLeft' : 'ChevronRight'} size={14} />
      </button>
    </div>
  );
};
