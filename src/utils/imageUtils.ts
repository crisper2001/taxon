import type { KeyData } from '../types';

export const revokeKeyDataMedia = (keyData: KeyData | null): void => {
  if (!keyData) return;
  const revoked = new Set<string>();
  const revokeList = (mediaMap: Map<string, { url: string }[]>) => {
    for (const items of mediaMap.values()) {
      for (const item of items) {
        if (item.url && item.url.startsWith('blob:') && !revoked.has(item.url)) {
          revoked.add(item.url);
          URL.revokeObjectURL(item.url);
        }
      }
    }
  };
  revokeList(keyData.entityMedia);
  revokeList(keyData.featureMedia);
};

export const processImage = (file: File, maxDim: number = 1024): Promise<{ base64: string; mimeType: string; url: string }> => {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    const fallbackReader = () => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = (reader.result as string).split(',')[1];
        resolve({ base64, mimeType: file.type, url: objectUrl });
      };
      reader.readAsDataURL(file);
    };

    img.onload = () => {
      let { width, height } = img;

      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        const base64 = dataUrl.split(',')[1];
        resolve({ base64, mimeType: 'image/jpeg', url: objectUrl });
      } else {
        fallbackReader();
      }
    };
    img.onerror = fallbackReader;
    img.src = objectUrl;
  });
};
