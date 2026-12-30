import { useState, useRef, useCallback, useEffect } from 'react';

export const useAutoHideFooter = (delay: number = 300) => {
  const [isFooterVisible, setIsFooterVisible] = useState(false);
  const hideTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showFooter = useCallback(() => {
    if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
    setIsFooterVisible(true);
  }, []);

  const hideFooter = useCallback(() => {
    hideTimeoutRef.current = setTimeout(() => {
      setIsFooterVisible(false);
    }, delay);
  }, [delay]);

  useEffect(() => {
    return () => {
      if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
    };
  }, []);

  return { isFooterVisible, showFooter, hideFooter };
};
