/** The plain address of an Instagram reel or post, without what tells who shared it. */
export const reelOf = (u: URL): string | null => { const m = /(^|\.)instagram\.com$/.test(u.hostname) && /^\/(?:(?!share\/)[\w.]+\/)?(reels?|p|tv|share(?:\/(?:reel|p))?)\/([\w-]{5,})\/?$/.exec(u.pathname); return m ? `https://www.instagram.com/${m[1] === 'reels' ? 'reel' : m[1]}/${m[2]}/` : null; };
