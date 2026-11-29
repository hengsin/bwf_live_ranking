import { dispatchApiRequest } from '../bwfApiCore.ts';

interface ApiMessage {
  type?: string;
  method?: string;
  path?: string;
  body?: Record<string, unknown>;
}

interface ChromeGlobal {
  runtime?: {
    onMessage?: {
      addListener: (
        listener: (
          message: ApiMessage,
          sender: unknown,
          sendResponse: (response: { status: number; data: unknown }) => void,
        ) => boolean | void,
      ) => void;
    };
  };
  sidePanel?: {
    setPanelBehavior?: (options: { openPanelOnActionClick: boolean }) => Promise<void>;
  };
}

const chromeApi = (globalThis as unknown as { chrome?: ChromeGlobal }).chrome;

chromeApi?.runtime?.onMessage?.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== 'SHUTTLERANK_API' || typeof message.path !== 'string') {
    return;
  }

  dispatchApiRequest(message.method ?? 'GET', message.path, message.body)
    .then((result) => {
      sendResponse(result);
    })
    .catch((err) => {
      const errorMessage = err instanceof Error ? err.message : 'Unable to complete BWF API request.';
      sendResponse({ status: 502, data: { error: errorMessage } });
    });

  // Keep the message channel open for async response
  return true;
});
