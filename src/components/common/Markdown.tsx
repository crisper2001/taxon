import React, { useMemo } from 'react';
import { marked } from 'marked';

const ALLOWED_TAGS = new Set([
  'P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'DEL',
  'CODE', 'PRE', 'BLOCKQUOTE', 'UL', 'OL', 'LI',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HR',
  'A', 'IMG', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'SPAN'
]);

const DROP_WITH_CONTENT_TAGS = new Set([
  'SCRIPT', 'STYLE', 'IFRAME', 'FRAME', 'FRAMESET', 'OBJECT', 'EMBED', 'APPLET', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'MATH'
]);

const ALLOWED_SPAN_CLASSES = new Set([
  'clickable-entity', 'text-accent', 'font-semibold', 'cursor-pointer', 'hover:underline'
]);

const isSafeUrl = (rawUrl: string, allowDataImage = false): boolean => {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#') || trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
    return true;
  }
  const lower = trimmed.replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase();
  if (lower.startsWith('http://') || lower.startsWith('https://') || lower.startsWith('mailto:')) {
    return true;
  }
  if (allowDataImage && (lower.startsWith('blob:') || /^data:image\/(png|jpe?g|gif|webp|avif);/i.test(lower))) {
    return true;
  }
  return !/^[a-z][a-z0-9+.-]*:/i.test(lower);
};

const sanitizeNode = (node: Node): void => {
  const children = Array.from(node.childNodes);
  for (const child of children) {
    if (child.nodeType === Node.COMMENT_NODE) {
      node.removeChild(child);
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) {
      continue;
    }

    const el = child as Element;
    const tag = el.tagName.toUpperCase();

    if (DROP_WITH_CONTENT_TAGS.has(tag)) {
      node.removeChild(el);
      continue;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      sanitizeNode(el);
      while (el.firstChild) {
        node.insertBefore(el.firstChild, el);
      }
      node.removeChild(el);
      continue;
    }

    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value;

      if (tag === 'A' && name === 'href') {
        if (!isSafeUrl(val)) el.removeAttribute(attr.name);
        continue;
      }
      if (tag === 'A' && name === 'title') continue;
      if (tag === 'IMG' && name === 'src') {
        if (!isSafeUrl(val, true)) el.removeAttribute(attr.name);
        continue;
      }
      if (tag === 'IMG' && (name === 'alt' || name === 'title')) continue;
      if (tag === 'SPAN' && name === 'data-id') continue;
      if (tag === 'SPAN' && name === 'class') {
        const filtered = val.split(/\s+/).filter(c => ALLOWED_SPAN_CLASSES.has(c)).join(' ');
        if (filtered) el.setAttribute('class', filtered);
        else el.removeAttribute('class');
        continue;
      }
      if ((tag === 'TH' || tag === 'TD') && (name === 'colspan' || name === 'rowspan')) {
        if (!/^\d+$/.test(val.trim())) el.removeAttribute(attr.name);
        continue;
      }
      if (tag === 'CODE' && name === 'class') {
        const filtered = val.split(/\s+/).filter(c => /^language-[a-z0-9_-]+$/i.test(c)).join(' ');
        if (filtered) el.setAttribute('class', filtered);
        else el.removeAttribute('class');
        continue;
      }

      el.removeAttribute(attr.name);
    }

    if (tag === 'A') {
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
    }

    sanitizeNode(el);
  }
};

const sanitizeHtml = (rawHtml: string): string => {
  if (typeof DOMParser === 'undefined') {
    return rawHtml;
  }
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  sanitizeNode(doc.body);
  return doc.body.innerHTML;
};

interface MarkdownProps {
  content: string;
  className?: string;
}

export const Markdown: React.FC<MarkdownProps> = ({ content, className = '' }) => {
  const html = useMemo(() => {
    const parsed = marked.parse(content || '') as string;
    return sanitizeHtml(parsed);
  }, [content]);

  return (
    <div
      className={`markdown-body text-text leading-relaxed [&>p]:mb-3 [&>p:last-child]:mb-0 [&_ul]:list-disc [&_ul]:list-inside [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:list-inside [&_ol]:mb-3 [&_strong]:font-bold [&_em]:italic [&_a]:underline [&_a]:text-accent hover:[&_a]:text-accent-hover [&_h1]:font-bold [&_h1]:text-lg [&_h2]:font-bold [&_h3]:font-semibold wrap-break-words ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
