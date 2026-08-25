const MENU = {
  PAGE: "adam-add-page",
  LINK: "adam-add-link",
  SELECTION: "adam-add-selection",
};

const DEFAULT_SETTINGS = {
  baseUrl: "https://adam.geoffreynyaga.com",
  token: "",
  jobContext: "personal",
};

chrome.runtime.onInstalled.addListener((details) => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU.PAGE,
      title: "Add page to ADAM",
      contexts: ["page"],
    });
    chrome.contextMenus.create({
      id: MENU.LINK,
      title: "Add link to ADAM",
      contexts: ["link"],
    });
    chrome.contextMenus.create({
      id: MENU.SELECTION,
      title: "Add selection to ADAM",
      contexts: ["selection"],
    });
  });

  if (details.reason === "install") {
    chrome.runtime.openOptionsPage();
  }
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  captureToAdam(info, tab);
});

chrome.action.onClicked.addListener((tab) => {
  captureToAdam({ menuItemId: MENU.PAGE }, tab);
});

chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  if (message?.type !== "ADAM_CONNECT_TOKEN") {
    return false;
  }

  const origin = sender?.url ? new URL(sender.url).origin : "";
  const baseUrl = normalizeBaseUrl(message.baseUrl);
  const isAllowedOrigin =
    origin === "https://adam.geoffreynyaga.com" ||
    origin.startsWith("http://localhost:") ||
    origin.startsWith("http://127.0.0.1:");

  if (!isAllowedOrigin || !baseUrl || !message.token) {
    sendResponse({ ok: false });
    return false;
  }

  chrome.storage.local.set(
    {
      baseUrl,
      token: String(message.token).trim(),
    },
    () => {
      showBadge("OK", `Connected to ADAM as ${message.userEmail || "user"}.`);
      sendResponse({ ok: true });
    },
  );
  return true;
});

async function captureToAdam(info, tab) {
  try {
    const settings = await chrome.storage.local.get(DEFAULT_SETTINGS);
    const baseUrl = normalizeBaseUrl(settings.baseUrl);
    const token = String(settings.token || "").trim();
    const jobContext = String(settings.jobContext || DEFAULT_SETTINGS.jobContext).trim();

    if (!baseUrl || !token || !jobContext) {
      await showToast(tab?.id, {
        kind: "error",
        message: "ADAM not set up. Opening options.",
        sticky: false,
      });
      await showBadge("SET", "Open ADAM Capture options and set URL, token, and context.");
      chrome.runtime.openOptionsPage();
      return;
    }

    await showToast(tab?.id, { kind: "loading", message: "Submitting to ADAM...", sticky: true });

    const raw = buildRawText(info, tab);
    const processed = await adamFetch(baseUrl, token, "/api/tasks/capture/process/", {
      raw,
      job_context: jobContext,
    });

    let confirmedCount = 0;
    for (const preview of processed.previews || []) {
      await adamFetch(baseUrl, token, "/api/tasks/capture/confirm/", {
        task: preview.task,
        claude_output: preview.claude_output,
        raw: processed.raw || raw,
        job_context: processed.job_context || jobContext,
        outcome: "confirmed",
      });
      confirmedCount += 1;
    }

    const autoCompletedCount = Array.isArray(processed.auto_completed)
      ? processed.auto_completed.length
      : 0;
    const total = confirmedCount + autoCompletedCount;
    await showBadge(total > 0 ? "OK" : "0", `Sent ${total} capture${total === 1 ? "" : "s"} to ADAM.`);
    await showToast(tab?.id, {
      kind: "success",
      message:
        total > 0
          ? `Sent ${total} capture${total === 1 ? "" : "s"} to ADAM.`
          : "ADAM returned no captures for this.",
      sticky: false,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "ADAM capture failed.";
    await showBadge("ERR", message);
    await showToast(tab?.id, { kind: "error", message, sticky: false });
  }
}

async function showToast(tabId, state) {
  if (!tabId) {
    return;
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (state) => {
        const TOAST_ID = "adam-capture-toast";
        const STYLE_ID = "adam-capture-toast-style";

        if (!document.getElementById(STYLE_ID)) {
          const style = document.createElement("style");
          style.id = STYLE_ID;
          style.textContent = `
            @keyframes adam-toast-spin {
              to { transform: rotate(360deg); }
            }
            @keyframes adam-toast-in {
              from { opacity: 0; transform: translateY(-8px); }
              to { opacity: 1; transform: translateY(0); }
            }
          `;
          document.documentElement.appendChild(style);
        }

        let toast = document.getElementById(TOAST_ID);
        if (!toast) {
          toast = document.createElement("div");
          toast.id = TOAST_ID;
          toast.style.cssText = [
            "position: fixed",
            "top: 16px",
            "right: 16px",
            "z-index: 2147483647",
            "display: flex",
            "align-items: center",
            "gap: 10px",
            "max-width: 340px",
            "padding: 10px 14px",
            "border-radius: 8px",
            "background: #191919",
            "color: #ffffff",
            "font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif",
            "font-size: 13px",
            "line-height: 1.4",
            "box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25)",
            "animation: adam-toast-in 150ms ease-out",
          ].join(";");
          document.documentElement.appendChild(toast);
        }

        const spinnerId = `${TOAST_ID}-spinner`;
        let spinner = document.getElementById(spinnerId);
        if (state.kind === "loading") {
          if (!spinner) {
            spinner = document.createElement("span");
            spinner.id = spinnerId;
            spinner.style.cssText = [
              "width: 14px",
              "height: 14px",
              "flex-shrink: 0",
              "border: 2px solid rgba(255, 255, 255, 0.3)",
              "border-top-color: #ffffff",
              "border-radius: 50%",
              "animation: adam-toast-spin 700ms linear infinite",
            ].join(";");
            toast.prepend(spinner);
          }
        } else if (spinner) {
          spinner.remove();
        }

        const dotId = `${TOAST_ID}-dot`;
        let dot = document.getElementById(dotId);
        if (state.kind !== "loading") {
          if (!dot) {
            dot = document.createElement("span");
            dot.id = dotId;
            dot.style.cssText = "width: 8px; height: 8px; flex-shrink: 0; border-radius: 50%;";
            toast.prepend(dot);
          }
          dot.style.background = state.kind === "success" ? "#4ade80" : "#f87171";
        } else if (dot) {
          dot.remove();
        }

        toast.textContent = "";
        if (spinner) toast.appendChild(spinner);
        if (dot) toast.appendChild(dot);
        const text = document.createElement("span");
        text.textContent = state.message;
        toast.appendChild(text);

        clearTimeout(toast._adamHideTimer);
        if (!state.sticky) {
          toast._adamHideTimer = setTimeout(() => toast.remove(), 4000);
        }
      },
      args: [state],
    });
  } catch {
    // Injection can fail on chrome:// pages or the web store. The badge still shows status.
  }
}

function buildRawText(info, tab = {}) {
  const pageTitle = tab.title || "Untitled page";
  const pageUrl = info.pageUrl || tab.url || "";
  const capturedAt = new Date().toISOString();

  if (info.selectionText) {
    return [
      "capture_kind: browser_selection",
      `Captured at: ${capturedAt}`,
      `Page title: ${pageTitle}`,
      `Page URL: ${pageUrl}`,
      "",
      "Selected text:",
      info.selectionText,
    ].join("\n");
  }

  if (info.linkUrl) {
    return [
      "capture_kind: browser_link",
      `Captured at: ${capturedAt}`,
      `Page title: ${pageTitle}`,
      `Source page: ${pageUrl}`,
      `Link target: ${info.linkUrl}`,
      "",
      `Create a task from this link: ${info.linkUrl}`,
    ].join("\n");
  }

  return [
    "capture_kind: browser_page",
    `Captured at: ${capturedAt}`,
    `Page title: ${pageTitle}`,
    `Page URL: ${pageUrl}`,
    "",
    `Create a task from this page: ${pageTitle}`,
  ].join("\n");
}

async function adamFetch(baseUrl, token, path, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Token ${token}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    let message = `ADAM API failed (${response.status})`;
    try {
      const data = await response.json();
      message = data.detail || data.error || data.message || message;
    } catch {
      // Keep the generic HTTP status message.
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return null;
  }
  return response.json();
}

function normalizeBaseUrl(value) {
  return String(value || "").trim().replace(/\/+$/, "");
}

async function showBadge(text, title) {
  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color: text === "ERR" ? "#B91C1C" : "#166534" });
  if (title) {
    await chrome.action.setTitle({ title });
  }
  setTimeout(() => {
    chrome.action.setBadgeText({ text: "" });
    chrome.action.setTitle({ title: "Send to ADAM" });
  }, 2500);
}
