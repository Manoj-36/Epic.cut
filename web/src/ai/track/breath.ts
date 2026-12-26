let port: MessagePort | null = null; const line: (() => void)[] = [];
/** Lets a worker take what other workers have sent in the meantime. A timer would do too, but Safari makes every one of them wait four milliseconds. */
export const breath = (): Promise<void> => new Promise((ok) => { if (!port) { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => line.shift()?.(); port = port2; } line.push(ok); port.postMessage(0); });
