// Whether the page runs in the Android app (android/) or in a browser, and what people know it as.
export const HOME = 'https://appassets.androidplatform.net';
/** Only in the app, and only the main page: the frame that reads links must not reach the phone. */
export const inShell = () => typeof location !== 'undefined' && location.origin === HOME && self === top;
/** For sentences such as "This browser cannot play that file". */
export const here = () => (inShell() ? 'phone' : 'browser');
