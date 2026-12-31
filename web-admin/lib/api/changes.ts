/** Sent after every saved change and with every new notification: the cached answers of other pages may be old. */
export const DATA_CHANGED = 'sh:data-changed';

export const announceChange = (): void => void window.dispatchEvent(new Event(DATA_CHANGED));
