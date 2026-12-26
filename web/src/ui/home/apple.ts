/** Phones and tablets by Apple. */
export const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
/** Any phone or tablet, also an Android that asks for the pages of a computer: its first pointer is a finger. */
export const isPhone = () => isApple() || /Android|Mobile/i.test(navigator.userAgent) || !!(navigator as { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
