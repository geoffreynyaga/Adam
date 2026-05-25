const DEFAULT_SETTINGS = {
  baseUrl: "https://adam.geoffreynyaga.com",
  token: "",
  jobContext: "personal",
};

const form = document.querySelector("#options-form");
const statusEl = document.querySelector("#status");
const contextList = document.querySelector("#job-contexts");
const testButton = document.querySelector("#test");
const connectButton = document.querySelector("#connect");
const connectedAs = document.querySelector("#connected-as");

document.addEventListener("DOMContentLoaded", restoreOptions);
form.addEventListener("submit", saveOptions);
testButton.addEventListener("click", testConnection);
connectButton.addEventListener("click", connectToAdam);
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && (changes.token || changes.baseUrl)) {
    restoreOptions();
  }
});

async function restoreOptions() {
  const settings = await chrome.storage.local.get(DEFAULT_SETTINGS);
  form.baseUrl.value = settings.baseUrl || DEFAULT_SETTINGS.baseUrl;
  form.token.value = settings.token || "";
  form.jobContext.value = settings.jobContext || DEFAULT_SETTINGS.jobContext;
  connectedAs.textContent = settings.token ? "Connected. Right-click any page to capture." : "";

  if (settings.token) {
    await loadJobContexts();
  }
}

async function connectToAdam() {
  const settings = readForm();
  const connectUrl = new URL("/accounts/browser-extension/connect/", settings.baseUrl);
  connectUrl.searchParams.set("extension_id", chrome.runtime.id);
  await chrome.tabs.create({ url: connectUrl.toString() });
  setStatus("Finish sign-in in the tab that opened.");
}

async function saveOptions(event) {
  event.preventDefault();
  const settings = readForm();
  await chrome.storage.local.set(settings);
  setStatus("Saved.");
  await loadJobContexts();
}

async function testConnection() {
  const settings = readForm();
  try {
    const user = await adamGet(settings, "/api/accounts/me/");
    await chrome.storage.local.set(settings);
    await loadJobContexts();
    setStatus(`Connected as ${user.email}.`);
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Connection failed.", true);
  }
}

async function loadJobContexts() {
  const settings = readForm();
  try {
    const contexts = await adamGet(settings, "/api/core/job-contexts/");
    contextList.replaceChildren(
      ...contexts.map((context) => {
        const option = document.createElement("option");
        option.value = context.slug;
        option.label = context.name;
        return option;
      }),
    );
  } catch {
    contextList.replaceChildren();
  }
}

function readForm() {
  return {
    baseUrl: normalizeBaseUrl(form.baseUrl.value),
    token: form.token.value.trim(),
    jobContext: form.jobContext.value.trim(),
  };
}

async function adamGet(settings, path) {
  const response = await fetch(`${settings.baseUrl}${path}`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Token ${settings.token}`,
    },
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

  return response.json();
}

function normalizeBaseUrl(value) {
  return String(value || "").trim().replace(/\/+$/, "");
}

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.dataset.state = isError ? "error" : "ok";
}
