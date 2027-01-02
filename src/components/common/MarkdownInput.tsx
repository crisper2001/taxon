import React, { useRef, useState } from 'react';
import { MarkdownToolbar } from './MarkdownToolbar';
import { Markdown } from './Markdown';

interface MarkdownInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  maxLength?: number;
  toolbarMode?: 'simple' | 'extended';
}

export const MarkdownInput: React.FC<MarkdownInputProps> = ({
  label,
  value,
  onChange,
  rows = 3,
  maxLength,
  toolbarMode = 'simple',
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [isFocused, setIsFocused] = useState(false);

  const handleValueChange = (val: string) => {
    if (maxLength !== undefined && val.length > maxLength) {
      onChange(val.slice(0, maxLength));
    } else {
      onChange(val);
    }
  };

  const focusEditor = () => {
    setIsFocused(true);
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 0);
  };

  const minHeight = `calc(${rows} * 1.25rem + 1.5rem + 2px)`;

  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      <div className="flex items-end justify-between min-h-[32px] gap-2 min-w-0">
        <span onClick={focusEditor} className="text-sm font-semibold opacity-80 shrink-0 cursor-pointer">
          {label}
        </span>
        <div
          className={`transition-opacity duration-200 min-w-0 ${
            isFocused ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <MarkdownToolbar
            textareaRef={textareaRef}
            value={value}
            onChange={handleValueChange}
            defaultMode={toolbarMode}
          />
        </div>
      </div>

      {isFocused ? (
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => handleValueChange(e.target.value)}
          onBlur={() => setIsFocused(false)}
          className="input-base text-sm resize-none"
          rows={rows}
          maxLength={maxLength}
        />
      ) : (
        <div
          role="textbox"
          tabIndex={0}
          onClick={focusEditor}
          onFocus={focusEditor}
          className="input-base overflow-y-auto text-sm cursor-text"
          style={{ minHeight, maxHeight: minHeight }}
        >
          {value ? <Markdown content={value} className="text-sm" /> : null}
        </div>
      )}

      {maxLength !== undefined && (
        <div className="flex justify-end mt-1">
          <span className="text-xs font-normal opacity-60">
            {value.length} / {maxLength}
          </span>
        </div>
      )}
    </div>
  );
};
