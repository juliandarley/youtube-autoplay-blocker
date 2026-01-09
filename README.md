# YouTube Autoplay Blocker

A Chrome extension that detects and stops YouTube videos that start playing autonomously without user interaction.

## Features

- **Autonomous Playback Detection**: Monitors all YouTube video elements and detects when they start playing without user interaction
- **Automatic Pause**: Immediately pauses videos that start playing on their own
- **Visual Alert**: Shows an on-page notification when a video is blocked
- **System Notification**: Sends a Windows notification when a video is blocked
- **Statistics**: Tracks how many videos have been blocked
- **Toggle Control**: Easy on/off switch in the popup

## Installation

### Step 1: Generate Icons

1. Open `icons/generate-icons.html` in your browser
2. Click "Download All Icons"
3. Save all three PNG files to the `icons/` folder

### Step 2: Load the Extension in Chrome

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable **Developer mode** (toggle in the top right)
3. Click **Load unpacked**
4. Select the `youtube-autoplay-blocker` folder (`C:\_CODE\youtube-autoplay-blocker`)
5. The extension should now appear in your extensions list

### Step 3: Pin the Extension (Optional)

1. Click the puzzle piece icon in Chrome's toolbar
2. Find "YouTube Autoplay Blocker" and click the pin icon

## How It Works

The extension uses a content script that:

1. **Tracks user interactions** - Monitors clicks, keyboard presses, and touch events on video-related elements
2. **Monitors video elements** - Uses MutationObserver to detect all video elements on YouTube pages
3. **Detects autonomous playback** - When a video starts playing, it checks if there was a recent user interaction
4. **Pauses unwanted playback** - If no user interaction was detected within the last 2 seconds, the video is paused

## Configuration

Click the extension icon to access the popup where you can:

- **Toggle protection on/off**
- **View blocked video count**
- **Reset the counter**

## Files

- `manifest.json` - Extension configuration
- `content.js` - Content script that runs on YouTube pages
- `background.js` - Service worker for notifications
- `popup.html` / `popup.js` - Extension popup UI
- `icons/` - Extension icons

## Troubleshooting

**Videos still auto-playing?**
- Make sure the extension is enabled (check the popup)
- Refresh the YouTube page after installing

**Not seeing notifications?**
- Check Windows notification settings for Chrome
- Make sure Chrome has notification permissions

**Extension not loading?**
- Ensure all icon files are present in the `icons/` folder
- Check the Chrome extensions page for any errors

## License

MIT License - Use freely!
