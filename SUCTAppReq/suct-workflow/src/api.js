import { browserEngineApi } from './engine/browser-engine.js';

export const api = browserEngineApi;

export function downloadText(filename, text, type = 'application/xml') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
