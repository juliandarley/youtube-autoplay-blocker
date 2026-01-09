// YouTube Autoplay Blocker - Background Service Worker

// Handle messages from content script and popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  
  // Test notification button from popup
  if (message.type === 'TEST_NOTIFICATION') {
    console.log('[YT Autoplay Blocker] Testing Windows notification...');
    
    chrome.notifications.create('test-notification-' + Date.now(), {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: '🔔 Notification Test',
      message: 'If you see this in your Windows tray, notifications are working!',
      priority: 2,
      requireInteraction: true
    }, (notificationId) => {
      if (chrome.runtime.lastError) {
        console.error('[YT Autoplay Blocker] Notification error:', chrome.runtime.lastError);
      } else {
        console.log('[YT Autoplay Blocker] Notification created:', notificationId);
      }
    });
    
    sendResponse({ success: true });
    return true;
  }
  
  if (message.type === 'VIDEO_BLOCKED') {
    // Generate unique notification ID
    const notificationId = 'yt-autoplay-' + Date.now();
    
    // Show persistent system tray notification via Chrome
    chrome.notifications.create(notificationId, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: '⚠️ YouTube Autoplay BLOCKED',
      message: `Video stopped: "${message.videoTitle}"`,
      priority: 2,
      requireInteraction: true,  // Stays in tray until dismissed
      silent: false
    });

    // Log for debugging
    console.log('[YT Autoplay Blocker] Blocked video:', message.videoTitle);
    
    // Tell content script to play alert sound
    if (sender.tab && sender.tab.id) {
      chrome.tabs.sendMessage(sender.tab.id, { type: 'PLAY_ALERT_SOUND' });
    }
    
    // ALSO send to PowerShell notification server (more reliable for Windows tray)
    fetch('http://localhost:9876/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: '⚠️ YouTube Autoplay BLOCKED',
        message: message.videoTitle,
        url: message.url
      })
    }).then(() => {
      console.log('[YT Autoplay Blocker] Sent to Windows notification server');
    }).catch(e => {
      console.log('[YT Autoplay Blocker] Windows server not running:', e.message);
    });
  }
});

// Handle notification click - focus the YouTube tab
chrome.notifications.onClicked.addListener((notificationId) => {
  if (notificationId.startsWith('yt-autoplay-')) {
    // Find and focus a YouTube tab
    chrome.tabs.query({ url: '*://*.youtube.com/*' }, (tabs) => {
      if (tabs.length > 0) {
        chrome.tabs.update(tabs[0].id, { active: true });
        chrome.windows.update(tabs[0].windowId, { focused: true });
      }
    });
    chrome.notifications.clear(notificationId);
  }
});

// Refresh all YouTube tabs (to load fresh content script)
async function refreshAllYouTubeTabs() {
  const tabs = await chrome.tabs.query({ url: '*://*.youtube.com/*' });
  console.log(`[YT Autoplay Blocker] Refreshing ${tabs.length} YouTube tabs...`);
  
  for (const tab of tabs) {
    try {
      await chrome.tabs.reload(tab.id);
    } catch (e) {
      console.log(`[YT Autoplay Blocker] Could not refresh tab ${tab.id}:`, e);
    }
  }
  
  return tabs.length;
}

// Handle refresh request from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'REFRESH_YOUTUBE_TABS') {
    refreshAllYouTubeTabs().then(count => {
      sendResponse({ success: true, count: count });
    });
    return true; // Keep channel open for async response
  }
});

// Initialize storage on install
chrome.runtime.onInstalled.addListener((details) => {
  chrome.storage.sync.set({
    enabled: true,
    blockedCount: 0
  });
  
  console.log('[YT Autoplay Blocker] Extension installed and ready');
  
  // Auto-refresh YouTube tabs when extension is updated/reloaded
  if (details.reason === 'update' || details.reason === 'install') {
    // Small delay to let the extension fully initialize
    setTimeout(() => {
      refreshAllYouTubeTabs();
    }, 1000);
  }
});
