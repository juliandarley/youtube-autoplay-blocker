// YouTube Autoplay Blocker - Popup Script

document.addEventListener('DOMContentLoaded', () => {
  const enableToggle = document.getElementById('enableToggle');
  const blockedCountEl = document.getElementById('blockedCount');
  const sessionCountEl = document.getElementById('sessionCount');
  const statusIndicator = document.getElementById('statusIndicator');
  const statusText = document.getElementById('statusText');
  const resetBtn = document.getElementById('resetBtn');

  // Session count (resets when popup closes)
  let sessionCount = 0;

  // Load current settings
  chrome.storage.sync.get(['enabled', 'blockedCount'], (result) => {
    enableToggle.checked = result.enabled !== false;
    blockedCountEl.textContent = result.blockedCount || 0;
    updateStatusDisplay(enableToggle.checked);
  });

  // Handle toggle change
  enableToggle.addEventListener('change', () => {
    const enabled = enableToggle.checked;
    chrome.storage.sync.set({ enabled });
    updateStatusDisplay(enabled);
  });

  // Update status indicator
  function updateStatusDisplay(enabled) {
    if (enabled) {
      statusIndicator.classList.remove('disabled');
      statusText.textContent = 'Monitoring YouTube tabs...';
    } else {
      statusIndicator.classList.add('disabled');
      statusText.textContent = 'Protection disabled';
    }
  }

  // Listen for storage changes (blocked count updates)
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.blockedCount) {
      blockedCountEl.textContent = changes.blockedCount.newValue;
      sessionCount++;
      sessionCountEl.textContent = sessionCount;
    }
  });

  // Refresh all YouTube tabs
  const refreshTabsBtn = document.getElementById('refreshTabsBtn');
  refreshTabsBtn.addEventListener('click', () => {
    refreshTabsBtn.disabled = true;
    refreshTabsBtn.textContent = '⏳ Refreshing...';
    
    chrome.runtime.sendMessage({ type: 'REFRESH_YOUTUBE_TABS' }, (response) => {
      if (response && response.success) {
        refreshTabsBtn.textContent = `✓ Refreshed ${response.count} tabs!`;
        setTimeout(() => {
          refreshTabsBtn.disabled = false;
          refreshTabsBtn.textContent = '🔄 Refresh All YouTube Tabs';
        }, 2000);
      } else {
        refreshTabsBtn.textContent = '❌ Error';
        refreshTabsBtn.disabled = false;
      }
    });
  });

  // Reset counter
  resetBtn.addEventListener('click', () => {
    chrome.storage.sync.set({ blockedCount: 0 });
    blockedCountEl.textContent = '0';
    sessionCount = 0;
    sessionCountEl.textContent = '0';
  });

  // Check if notification server is running
  const serverDot = document.getElementById('serverDot');
  const serverText = document.getElementById('serverText');
  
  async function checkServer() {
    try {
      const response = await fetch('http://localhost:9876/ping', { method: 'GET' });
      if (response.ok) {
        serverDot.className = 'server-dot online';
        serverText.textContent = 'Notification server running ✓';
        return true;
      }
    } catch (e) {
      serverDot.className = 'server-dot offline';
      serverText.textContent = 'Server offline - run notification-server.ps1';
      return false;
    }
    return false;
  }
  
  checkServer();

  // Restart server button
  const restartServerBtn = document.getElementById('restartServerBtn');
  restartServerBtn.addEventListener('click', async () => {
    restartServerBtn.classList.add('spinning');
    serverText.textContent = 'Restarting...';
    
    try {
      await fetch('http://localhost:9876/restart', { method: 'POST' });
    } catch (e) {
      // Server will close connection during restart, this is expected
    }
    
    // Wait for server to come back up
    setTimeout(async () => {
      restartServerBtn.classList.remove('spinning');
      await checkServer();
    }, 2000);
  });

  // Test Windows notification directly
  const testNotifBtn = document.getElementById('testNotifBtn');
  testNotifBtn.addEventListener('click', async () => {
    // Try the PowerShell server first (more reliable)
    try {
      const response = await fetch('http://localhost:9876/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: '🔔 Notification Test',
          message: 'Windows notifications are working!'
        })
      });
      
      if (response.ok) {
        serverDot.className = 'server-dot online';
        serverText.textContent = 'Notification sent! ✓';
        return;
      }
    } catch (e) {
      // Server not running, fall back to Chrome notifications
    }
    
    // Fall back to Chrome notification
    chrome.runtime.sendMessage({ type: 'TEST_NOTIFICATION' }, (response) => {
      if (chrome.runtime.lastError) {
        alert('Error: ' + chrome.runtime.lastError.message);
      }
    });
  });

  // Test button - simulate autoplay
  const testBtn = document.getElementById('testBtn');
  testBtn.addEventListener('click', async () => {
    // Check if there's already a YouTube tab open
    const tabs = await chrome.tabs.query({ url: '*://*.youtube.com/watch*' });
    
    if (tabs.length > 0) {
      // Use existing YouTube tab
      const tab = tabs[0];
      await chrome.tabs.update(tab.id, { active: true });
      await chrome.windows.update(tab.windowId, { focused: true });
      
      // Wait a moment then trigger test
      setTimeout(() => {
        chrome.tabs.sendMessage(tab.id, { type: 'TEST_AUTOPLAY' });
      }, 500);
    } else {
      // Open a new YouTube video tab
      const newTab = await chrome.tabs.create({ 
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        active: true
      });
      
      // Wait for page to load, then trigger test
      chrome.tabs.onUpdated.addListener(function listener(tabId, info) {
        if (tabId === newTab.id && info.status === 'complete') {
          chrome.tabs.onUpdated.removeListener(listener);
          // Wait a bit more for video element to be ready
          setTimeout(() => {
            chrome.tabs.sendMessage(newTab.id, { type: 'TEST_AUTOPLAY' });
          }, 2000);
        }
      });
    }
    
    // Close popup
    window.close();
  });
});
