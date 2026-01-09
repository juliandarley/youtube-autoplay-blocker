// YouTube Autoplay Blocker - Content Script
// Detects autonomous video playback and stops it

(function() {
  'use strict';

  // Track user interactions
  let lastUserInteraction = 0;
  const INTERACTION_THRESHOLD = 5000; // 5 seconds - if video plays within this time of interaction, it's user-initiated
  let blockedCount = 0;
  let isEnabled = true;
  let videoObservers = new Map();
  let extensionValid = true;
  
  // Cooldown tracking to prevent blocking loops
  let lastBlockTime = 0;
  const BLOCK_COOLDOWN = 30000; // 30 seconds GLOBAL cooldown
  
  // Load shared cooldown from storage (shared across ALL tabs)
  safeChromeCall(() => {
    chrome.storage.local.get(['lastGlobalBlockTime'], (result) => {
      if (result.lastGlobalBlockTime) {
        lastBlockTime = result.lastGlobalBlockTime;
      }
    });
  });
  
  // Listen for cooldown updates from other tabs
  safeChromeCall(() => {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.lastGlobalBlockTime) {
        lastBlockTime = changes.lastGlobalBlockTime.newValue;
      }
    });
  });
  
  // Function to update shared cooldown
  function updateGlobalCooldown() {
    const now = Date.now();
    lastBlockTime = now;
    safeChromeCall(() => {
      chrome.storage.local.set({ lastGlobalBlockTime: now });
    });
  }
  
  // Helper to safely call chrome APIs (handles extension reload/invalidation)
  function safeChromeCall(fn) {
    if (!extensionValid) return;
    try {
      fn();
    } catch (e) {
      if (e.message && e.message.includes('Extension context invalidated')) {
        extensionValid = false;
        console.log('[YT Autoplay Blocker] Extension was reloaded - please refresh this page');
      } else {
        console.error('[YT Autoplay Blocker] Chrome API error:', e);
      }
    }
  }

  // Load settings
  safeChromeCall(() => {
    chrome.storage.sync.get(['enabled', 'blockedCount'], (result) => {
      if (chrome.runtime.lastError) {
        extensionValid = false;
        return;
      }
      isEnabled = result.enabled !== false; // Default to enabled
      blockedCount = result.blockedCount || 0;
    });
  });

  // Listen for settings changes
  safeChromeCall(() => {
    chrome.storage.onChanged.addListener((changes) => {
      if (changes.enabled) {
        isEnabled = changes.enabled.newValue;
        console.log('[YT Autoplay Blocker] ' + (isEnabled ? 'Enabled' : 'Disabled'));
      }
    });
  });

  // Track user interactions - these indicate intentional playback
  const userInteractionEvents = ['click', 'keydown', 'touchstart', 'mousedown'];
  
  // Video-related selectors - if user interacts with these, definitely intentional
  const videoRelatedSelectors = [
    'video',
    '.ytp-play-button',
    '.ytp-large-play-button', 
    '.ytp-cued-thumbnail-overlay',
    '.ytp-cued-thumbnail-overlay-image',
    'ytd-thumbnail',
    'a[href*="watch"]',
    'a[href*="shorts"]',
    '#movie_player',
    '.html5-video-player',
    '.ytp-progress-bar',
    '.ytp-chrome-bottom',
    'ytd-compact-video-renderer',
    'ytd-video-renderer',
    'ytd-rich-item-renderer',
    'ytd-playlist-panel-video-renderer',
    'button[aria-label*="Play"]',
    '.ytd-shorts'
  ];
  
  userInteractionEvents.forEach(eventType => {
    document.addEventListener(eventType, (e) => {
      const target = e.target;
      
      // Check if interaction is on video-related element
      const isVideoRelated = videoRelatedSelectors.some(selector => target.closest(selector));
      
      if (isVideoRelated) {
        lastUserInteraction = Date.now();
        console.log('[YT Autoplay Blocker] User interaction detected on video element');
      }
      
      // Also track spacebar and K key (YouTube play/pause shortcuts)
      if (eventType === 'keydown' && (e.code === 'Space' || e.code === 'KeyK')) {
        lastUserInteraction = Date.now();
        console.log('[YT Autoplay Blocker] User pressed play/pause key');
      }
    }, true);
  });
  
  // ALSO: Any click anywhere on the page gives a shorter grace period
  // This helps catch cases where YouTube UI elements aren't in our list
  document.addEventListener('click', () => {
    // Only update if we haven't had a recent video-related interaction
    if (Date.now() - lastUserInteraction > 1000) {
      lastUserInteraction = Date.now() - 3000; // Give 2 second grace period for any click
    }
  }, true);

  // Track if tab is visible/focused
  let tabIsVisible = !document.hidden;
  let tabWasRecentlyVisible = true;
  let lastVisibleTime = Date.now();
  
  document.addEventListener('visibilitychange', () => {
    tabIsVisible = !document.hidden;
    if (tabIsVisible) {
      lastVisibleTime = Date.now();
      tabWasRecentlyVisible = true;
    }
  });
  
  window.addEventListener('focus', () => {
    tabIsVisible = true;
    lastVisibleTime = Date.now();
    tabWasRecentlyVisible = true;
  });
  
  window.addEventListener('blur', () => {
    // Don't immediately mark as not visible - give 10 second grace period
    setTimeout(() => {
      if (document.hidden) {
        tabWasRecentlyVisible = false;
      }
    }, 10000);
  });

  // Function to check if playback was user-initiated
  function wasUserInitiated() {
    // If tab is visible or was recently visible, assume user-initiated
    if (tabIsVisible) return true;
    if (Date.now() - lastVisibleTime < 10000) return true; // 10 second grace after leaving tab
    
    // Also check interaction time
    const timeSinceInteraction = Date.now() - lastUserInteraction;
    return timeSinceInteraction < INTERACTION_THRESHOLD;
  }

  // Function to handle video play event
  function handleVideoPlay(video, videoId) {
    if (!isEnabled) return;
    
    // Check if this was user-initiated
    if (wasUserInitiated()) {
      console.log('[YT Autoplay Blocker] Playback appears user-initiated, allowing');
      return;
    }
    
    const currentUrl = window.location.href;
    const now = Date.now();
    
    // Check GLOBAL cooldown - don't spam notifications
    if ((now - lastBlockTime) < BLOCK_COOLDOWN) {
      console.log('[YT Autoplay Blocker] Global cooldown active, silently pausing');
      video.pause(); // Still pause, just don't notify
      return;
    }

    // STOP THE VIDEO
    video.pause();
    blockedCount++;
    updateGlobalCooldown(); // Update shared cooldown across all tabs
    
    // Save updated count (safely)
    safeChromeCall(() => {
      chrome.storage.sync.set({ blockedCount: blockedCount });
    });

    // Get video title for the notification - try multiple selectors
    let videoTitle = 'Unknown Video';
    const titleSelectors = [
      'h1.ytd-watch-metadata yt-formatted-string',
      '#title h1 yt-formatted-string',
      'h1.title yt-formatted-string', 
      '#title yt-formatted-string',
      'h1.ytd-video-primary-info-renderer',
      '#container h1',
      'yt-formatted-string.ytd-video-primary-info-renderer',
      '#movie_player .ytp-title-link',
      '.ytp-title-link',
      'title'
    ];
    
    for (const selector of titleSelectors) {
      const el = document.querySelector(selector);
      if (el && el.textContent && el.textContent.trim()) {
        videoTitle = el.textContent.trim();
        // Clean up page title suffix
        if (selector === 'title') {
          videoTitle = videoTitle.replace(' - YouTube', '');
        }
        break;
      }
    }
    
    if (videoTitle.length > 60) {
      videoTitle = videoTitle.substring(0, 60) + '...';
    }

    console.log(`[YT Autoplay Blocker] ⛔ BLOCKED autonomous playback: "${videoTitle}"`);
    console.log(`[YT Autoplay Blocker] URL: ${currentUrl}`);

    // Send message to background script for notification (safely)
    safeChromeCall(() => {
      chrome.runtime.sendMessage({
        type: 'VIDEO_BLOCKED',
        videoTitle: videoTitle,
        url: currentUrl,
        timestamp: now
      });
    });

    // Also try to send to local notification server for reliable Windows notifications
    sendToNotificationServer(videoTitle, currentUrl);

    // Show on-page alert
    showOnPageAlert(videoTitle);
  }

  // Create and show an on-page alert
  function showOnPageAlert(videoTitle) {
    // Remove any existing alert
    const existingAlert = document.getElementById('yt-autoplay-blocker-alert');
    if (existingAlert) existingAlert.remove();

    const alert = document.createElement('div');
    alert.id = 'yt-autoplay-blocker-alert';
    alert.innerHTML = `
      <div style="
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 999999;
        background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
        border: 2px solid #e94560;
        border-radius: 12px;
        padding: 16px 20px;
        max-width: 350px;
        box-shadow: 0 8px 32px rgba(233, 69, 96, 0.3);
        font-family: 'Segoe UI', system-ui, sans-serif;
        animation: slideIn 0.3s ease-out;
      ">
        <style>
          @keyframes slideIn {
            from { transform: translateX(100%); opacity: 0; }
            to { transform: translateX(0); opacity: 1; }
          }
          @keyframes fadeOut {
            from { opacity: 1; }
            to { opacity: 0; transform: translateY(-20px); }
          }
        </style>
        <div style="display: flex; align-items: flex-start; gap: 12px;">
          <div style="
            width: 36px;
            height: 36px;
            background: #e94560;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
          ">
            <span style="font-size: 20px;">⏸️</span>
          </div>
          <div style="flex: 1;">
            <div style="
              color: #e94560;
              font-weight: 700;
              font-size: 14px;
              margin-bottom: 4px;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            ">Autoplay Blocked</div>
            <div style="
              color: #eee;
              font-size: 13px;
              line-height: 1.4;
            ">${escapeHtml(videoTitle)}</div>
            <div style="
              color: #888;
              font-size: 11px;
              margin-top: 8px;
            ">Video was paused automatically</div>
          </div>
          <button onclick="this.closest('#yt-autoplay-blocker-alert').remove()" style="
            background: none;
            border: none;
            color: #888;
            cursor: pointer;
            font-size: 18px;
            padding: 0;
            line-height: 1;
          ">×</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(alert);

    // Auto-remove after 5 seconds
    setTimeout(() => {
      if (alert.parentNode) {
        alert.querySelector('div').style.animation = 'fadeOut 0.3s ease-out forwards';
        setTimeout(() => alert.remove(), 300);
      }
    }, 5000);
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // Get video title using multiple methods
  function getVideoTitle() {
    const titleSelectors = [
      'h1.ytd-watch-metadata yt-formatted-string',
      '#title h1 yt-formatted-string',
      '#title yt-formatted-string',
      'h1.ytd-video-primary-info-renderer',
      '#container h1',
      '.ytp-title-link',
      '#movie_player .ytp-title-link',
      'title'
    ];
    
    for (const selector of titleSelectors) {
      const el = document.querySelector(selector);
      if (el && el.textContent && el.textContent.trim()) {
        let title = el.textContent.trim();
        if (selector === 'title') {
          title = title.replace(' - YouTube', '');
        }
        if (title.length > 60) {
          title = title.substring(0, 60) + '...';
        }
        return title;
      }
    }
    return 'Unknown Video';
  }

  // Play alert sound when autoplay is blocked
  function playAlertSound() {
    // Create an audio context for a custom alert tone
    try {
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      
      // Play two-tone alert (more attention-grabbing)
      const playTone = (freq, startTime, duration) => {
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        oscillator.frequency.value = freq;
        oscillator.type = 'sine';
        
        gainNode.gain.setValueAtTime(0.3, startTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, startTime + duration);
        
        oscillator.start(startTime);
        oscillator.stop(startTime + duration);
      };
      
      const now = audioContext.currentTime;
      // Alert pattern: high-low-high (like a warning)
      playTone(880, now, 0.15);        // A5
      playTone(660, now + 0.18, 0.15); // E5
      playTone(880, now + 0.36, 0.2);  // A5
      
    } catch (e) {
      console.log('[YT Autoplay Blocker] Could not play alert sound:', e);
    }
  }

  // Send notification to local PowerShell server for reliable Windows toasts
  async function sendToNotificationServer(videoTitle, url) {
    try {
      await fetch('http://localhost:9876/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: '⚠️ YouTube Autoplay BLOCKED',
          message: videoTitle,
          url: url || window.location.href
        })
      });
      console.log('[YT Autoplay Blocker] Sent notification to Windows server');
    } catch (e) {
      console.log('[YT Autoplay Blocker] Windows notification server not running (optional)');
    }
  }

  // Listen for messages from background script and popup
  safeChromeCall(() => {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.type === 'PLAY_ALERT_SOUND') {
        playAlertSound();
      }
      
      if (message.type === 'TEST_AUTOPLAY') {
        // Simulate autonomous autoplay for testing
        console.log('[YT Autoplay Blocker] 🧪 TEST: Simulating autonomous autoplay...');
        
        const video = document.querySelector('video');
        if (video) {
          // First pause the video if playing
          video.pause();
          
          // Wait a moment, then trigger play WITHOUT user interaction
          // This simulates what YouTube does when it randomly auto-starts
          setTimeout(() => {
            console.log('[YT Autoplay Blocker] 🧪 TEST: Triggering video.play()...');
            video.play().catch(e => {
              console.log('[YT Autoplay Blocker] 🧪 TEST: Play was blocked (expected):', e.message);
            });
          }, 500);
        } else {
          console.log('[YT Autoplay Blocker] 🧪 TEST: No video element found!');
        }
      }
    });
  });

  // Monitor a video element
  function monitorVideo(video) {
    if (videoObservers.has(video)) return;

    const videoId = 'video_' + Math.random().toString(36).substr(2, 9);
    
    // IMMEDIATELY pause if video is already playing and no recent user interaction
    const currentUrl = window.location.href;
    const now = Date.now();
    
    if (!video.paused && !wasUserInitiated() && isEnabled) {
      console.log('[YT Autoplay Blocker] Found already-playing video, stopping it');
      video.pause();
      
      // Check global cooldown before notifying
      if ((now - lastBlockTime) >= BLOCK_COOLDOWN) {
        let videoTitle = getVideoTitle();
        
        updateGlobalCooldown();
        
        showOnPageAlert(videoTitle);
        sendToNotificationServer(videoTitle, currentUrl);
        blockedCount++;
        safeChromeCall(() => chrome.storage.sync.set({ blockedCount }));
      }
    }
    
    // Listen for play events
    const playHandler = () => handleVideoPlay(video, videoId);
    video.addEventListener('play', playHandler);
    
    // Also listen for 'playing' event (fires when playback actually starts)
    const playingHandler = () => {
      if (!wasUserInitiated() && isEnabled) {
        console.log('[YT Autoplay Blocker] Caught via "playing" event');
        handleVideoPlay(video, videoId);
      }
    };
    video.addEventListener('playing', playingHandler);

    // Store reference for cleanup
    videoObservers.set(video, { playHandler, playingHandler, videoId });

    console.log('[YT Autoplay Blocker] Now monitoring video element');
  }

  // Find and monitor all videos
  function findAndMonitorVideos() {
    const videos = document.querySelectorAll('video');
    videos.forEach(monitorVideo);
  }

  // Set up MutationObserver to catch dynamically added videos
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          if (node.tagName === 'VIDEO') {
            monitorVideo(node);
          } else if (node.querySelectorAll) {
            node.querySelectorAll('video').forEach(monitorVideo);
          }
        }
      }
    }
  });

  // Start observing when DOM is ready
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
    findAndMonitorVideos();
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      observer.observe(document.body, { childList: true, subtree: true });
      findAndMonitorVideos();
    });
  }

  // Also check periodically for videos that might have been missed
  setInterval(findAndMonitorVideos, 2000);
  
  // Check every 3 seconds for any playing videos without user interaction (less aggressive)
  setInterval(() => {
    if (!isEnabled) return;
    
    const currentUrl = window.location.href;
    const now = Date.now();
    
    const videos = document.querySelectorAll('video');
    videos.forEach(video => {
      if (!video.paused && !wasUserInitiated()) {
        video.pause(); // Always pause
        
        // Only notify if outside cooldown
        if ((now - lastBlockTime) >= BLOCK_COOLDOWN) {
          console.log('[YT Autoplay Blocker] Periodic check caught playing video!');
          
          // Get title using improved method
          let videoTitle = getVideoTitle();
          
          // Update shared cooldown
          updateGlobalCooldown();
          
          showOnPageAlert(videoTitle);
          sendToNotificationServer(videoTitle, currentUrl);
          blockedCount++;
          safeChromeCall(() => chrome.storage.sync.set({ blockedCount }));
        }
      }
    });
  }, 3000);

  console.log('[YT Autoplay Blocker] Content script loaded and monitoring YouTube');
})();
