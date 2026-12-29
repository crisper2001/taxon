import React, { useEffect, useId, useMemo, useState } from 'react';
import { useAppContext } from '../../context/AppContext';

type SpotProps = {
    /**
     * The primary fill color for the SVG shape (originally black).
     * @default '#000000'
     */
    primaryColor?: string;
    /**
     * The secondary fill color for the SVG shape (originally off-white/white).
     * @default '#f8fafb'
     */
    secondaryColor?: string;
    /**
     * Determines whether to render the full body or just the head.
     * @default 'body'
     */
    mode?: 'body' | 'head';
} & React.SVGProps<SVGSVGElement>;

interface ParsedSpotSvg {
    viewBox: string;
    innerHtml: string;
}

const PRIMARY_TOKEN = '__SPOT_PRIMARY__';
const SECONDARY_TOKEN = '__SPOT_SECONDARY__';

const svgCache = new Map<string, ParsedSpotSvg>();
const pendingRequests = new Map<string, Promise<ParsedSpotSvg>>();

function parseAndTokenizeSvg(rawSvg: string): ParsedSpotSvg {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawSvg, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');

    if (!svgEl) {
        return { viewBox: '0 0 100 100', innerHtml: '' };
    }

    const viewBox = svgEl.getAttribute('viewBox') || '0 0 100 100';

    // Convert class-based fills (.s0 / .s1 in spot.svg & spot-head.svg) to inline fills
    // so multiple Spot instances on the same page don't share conflicting <style> rules.
    const classToFill = new Map<string, string>();
    svgEl.querySelectorAll('style').forEach((styleEl) => {
        const css = styleEl.textContent || '';
        const ruleRegex = /\.([\w-]+)\s*\{[^}]*fill\s*:\s*([^;}\s]+)/gi;
        let match: RegExpExecArray | null;
        while ((match = ruleRegex.exec(css)) !== null) {
            const [, className, fillValue] = match;
            const lower = fillValue.toLowerCase();
            if (lower === '#000000' || lower === '#000') {
                classToFill.set(className, PRIMARY_TOKEN);
            } else if (lower === '#ffffff' || lower === '#fff' || lower === '#fefefe' || lower === '#f8fafb') {
                classToFill.set(className, SECONDARY_TOKEN);
            }
        }
        styleEl.remove();
    });

    svgEl.querySelectorAll('[class]').forEach((el) => {
        const classList = el.getAttribute('class')?.split(/\s+/) || [];
        for (const cls of classList) {
            const token = classToFill.get(cls);
            if (token && !el.getAttribute('fill')) {
                el.setAttribute('fill', token);
            }
        }
        el.removeAttribute('class');
    });

    svgEl.querySelectorAll('[fill]').forEach((el) => {
        const fill = (el.getAttribute('fill') || '').toLowerCase();
        if (fill === '#000000' || fill === '#000') {
            el.setAttribute('fill', PRIMARY_TOKEN);
        } else if (fill === '#ffffff' || fill === '#fff' || fill === '#fefefe' || fill === '#f8fafb') {
            el.setAttribute('fill', SECONDARY_TOKEN);
        }
    });

    return {
        viewBox,
        innerHtml: svgEl.innerHTML,
    };
}

function loadSpotSvg(fileName: string): Promise<ParsedSpotSvg> {
    const cached = svgCache.get(fileName);
    if (cached) return Promise.resolve(cached);

    const existing = pendingRequests.get(fileName);
    if (existing) return existing;

    const url = `${import.meta.env.BASE_URL}${fileName}`;
    const promise = fetch(url)
        .then((res) => {
            if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
            return res.text();
        })
        .then((text) => {
            const parsed = parseAndTokenizeSvg(text);
            svgCache.set(fileName, parsed);
            pendingRequests.delete(fileName);
            return parsed;
        })
        .catch((err) => {
            pendingRequests.delete(fileName);
            throw err;
        });

    pendingRequests.set(fileName, promise);
    return promise;
}

/**
 * Renders the Spot (or Spot-chan in Japanese) SVG loaded directly from `public/`.
 * Supports customizable primary/secondary gradient colors and body/head modes.
 */
export const Spot: React.FC<SpotProps> = ({
    primaryColor = '#000000',
    secondaryColor = '#f8fafb',
    mode = 'body',
    ...props
}) => {
    const { lang } = useAppContext();
    const isSpotChan = lang === 'ja';
    const isHeadOnly = mode === 'head';

    const fileName = isSpotChan
        ? (isHeadOnly ? 'spot-chan-head.svg' : 'spot-chan.svg')
        : (isHeadOnly ? 'spot-head.svg' : 'spot.svg');

    const [parsedSvg, setParsedSvg] = useState<ParsedSpotSvg | null>(() => svgCache.get(fileName) || null);

    useEffect(() => {
        const cached = svgCache.get(fileName);
        if (cached) {
            setParsedSvg(cached);
            return;
        }

        let cancelled = false;
        loadSpotSvg(fileName)
            .then((data) => {
                if (!cancelled) setParsedSvg(data);
            })
            .catch(() => {
                // Keep empty SVG placeholder if loading fails
            });

        return () => {
            cancelled = true;
        };
    }, [fileName]);

    const uniqueId = useId().replace(/:/g, '');
    const primaryGradId = `spot-prim-${uniqueId}`;
    const secondaryGradId = `spot-sec-${uniqueId}`;

    const primaryWhiteMix = isHeadOnly ? '15%' : '30%';
    const primaryBlackMix = isHeadOnly ? '10%' : '20%';
    const secondaryWhiteMix = isHeadOnly ? '10%' : '20%';
    const secondaryBlackMix = isHeadOnly ? '5%' : '10%';

    const contentHtml = useMemo(() => {
        if (!parsedSvg) return '';
        return parsedSvg.innerHtml
            .replaceAll(PRIMARY_TOKEN, `url(#${primaryGradId})`)
            .replaceAll(SECONDARY_TOKEN, `url(#${secondaryGradId})`);
    }, [parsedSvg, primaryGradId, secondaryGradId]);

    const fallbackViewBox = isSpotChan
        ? (isHeadOnly ? '36 72 952 738' : '0 0 695 1472')
        : (isHeadOnly ? '0 0 586 406' : '0 0 303 641');

    const gradY1 = isSpotChan ? '100%' : '0%';
    const gradY2 = isSpotChan ? '0%' : '100%';

    return (
        <svg
            version="1.2"
            xmlns="http://www.w3.org/2000/svg"
            viewBox={parsedSvg?.viewBox || fallbackViewBox}
            {...props}
        >
            <defs>
                <linearGradient id={primaryGradId} x1="0%" y1={gradY1} x2="100%" y2={gradY2}>
                    <stop offset="0%" stopColor={primaryColor} style={{ stopColor: `color-mix(in srgb, ${primaryColor}, white ${primaryWhiteMix})` }} />
                    <stop offset="100%" stopColor={primaryColor} style={{ stopColor: `color-mix(in srgb, ${primaryColor}, black ${primaryBlackMix})` }} />
                </linearGradient>
                <linearGradient id={secondaryGradId} x1="0%" y1={gradY1} x2="100%" y2={gradY2}>
                    <stop offset="0%" stopColor={secondaryColor} style={{ stopColor: `color-mix(in srgb, ${secondaryColor}, white ${secondaryWhiteMix})` }} />
                    <stop offset="100%" stopColor={secondaryColor} style={{ stopColor: `color-mix(in srgb, ${secondaryColor}, black ${secondaryBlackMix})` }} />
                </linearGradient>
            </defs>
            {contentHtml && <g dangerouslySetInnerHTML={{ __html: contentHtml }} />}
        </svg>
    );
};
