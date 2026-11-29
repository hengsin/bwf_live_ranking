import { dispatchApiRequest } from '../bwfApiCore.ts';

interface ApiMessage {
  type?: string;
  method?: string;
  path?: string;
  body?: Record<string, unknown>;
}

interface ChromeTabLike {
  id?: number;
  windowId?: number;
}

interface ChromeGlobal {
  runtime?: {
    getURL?: (path: string) => string;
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
  action?: {
    onClicked?: {
      addListener: (listener: () => void | Promise<void>) => void;
    };
  };
  tabs?: {
    query: (queryInfo: { url: string }) => Promise<ChromeTabLike[]>;
    update: (tabId: number, updateProperties: { active: boolean }) => Promise<unknown>;
    create: (createProperties: { url: string }) => Promise<unknown>;
  };
  windows?: {
    update: (windowId: number, updateInfo: { focused: boolean }) => Promise<unknown>;
  };
}

const chromeApi = (globalThis as unknown as { chrome?: ChromeGlobal }).chrome;

// Open (or focus existing) full browser tab when the toolbar icon is clicked
chromeApi?.action?.onClicked?.addListener(async () => {
  const appUrl = chromeApi.runtime?.getURL?.('index.html');
  if (!appUrl || !chromeApi.tabs) return;

  try {
    const existingTabs = await chromeApi.tabs.query({ url: `${appUrl}*` });
    const existing = existingTabs[0];
    if (existing?.id !== undefined) {
      await chromeApi.tabs.update(existing.id, { active: true });
      if (existing.windowId !== undefined && chromeApi.windows) {
        await chromeApi.windows.update(existing.windowId, { focused: true });
      }
      return;
    }
  } catch {
    // Fall back to opening a new tab
  }

  await chromeApi.tabs.create({ url: appUrl });
});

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
