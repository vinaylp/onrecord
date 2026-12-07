// The toolbar button opens the same app as the website, bundled inside the extension, so it works offline.
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('app/index.html') });
});
