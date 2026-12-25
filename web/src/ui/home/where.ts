// Whether the page runs in one of the phone apps (android/, ios/) or in a browser, and what people know it as.
export const HOME = 'https://appassets.androidplatform.net';
/** The iPhone app. Told by the parts of its address, because browsers do not agree on the origin of a scheme they do not know. */
export const onApple = () => location.protocol === 'epiccut:' && location.host === 'localhost';
/** Only in the app, and only the main page: the frame that reads links must not reach the phone. */
export const inShell = () => typeof location !== 'undefined' && (location.origin === HOME || onApple()) && self === top;
/** For sentences such as "This browser cannot play that file". */
export const here = () => (inShell() ? 'phone' : 'browser');
