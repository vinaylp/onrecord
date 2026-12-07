# Mac Wrapped 2026 🌙

> Archived. This is the Mac Screen Time year in review the repo started as, kept as it was. It is not maintained; On Record, at the top of this repo, replaced it.

> Your Mac usage, beautifully wrapped. 100% local, 9 slides, 12 themes.

[![Python](https://img.shields.io/badge/python-3.8+-blue.svg)](https://www.python.org/downloads/)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](../../LICENSE)
[![Platform](https://img.shields.io/badge/platform-macOS-lightgrey.svg)](https://www.apple.com/macos/)

Transform your Mac Screen Time data into beautiful, shareable moments. All processing happens locally on your Mac—your data never leaves your computer.


## ✨ What Makes This 10x Better

**vs. wrap2025:**
- ✅ **One script** instead of 5 separate scripts
- ✅ **Built-in screenshots** (8 save buttons) vs manual screenshots
- ✅ **12 wild themes** vs just dark/light
- ✅ **Cleaner UI** with 9 polished slides
- ✅ **All your apps** (Screen Time data) vs just messaging
- ✅ **Square (1:1) output** perfect for Instagram

## 🎯 Features

### 📸 Built-in Screenshot System
- 8 save buttons across 9 slides
- Square (1:1) output perfect for social sharing
- Watermark appears only during capture
- Attribution separated from screenshots

### 🎨 12 Wild Themes
- **v40.in** (default) - Moonlight minimalism with starfield canvas
- **Deep Space** - Purple nebula vibes
- **Cyberpunk** - Neon-soaked dystopia
- **Midnight Blue** - Ocean depths aesthetic
- **Neon Red** - Tokyo nights energy
- **Teal Dream** - Calm waters flow
- **Sunset Glow** - Golden hour warmth
- **Forest Night** - Dark woodland mystery
- **Pink Haze** - Dreamy pastel fog
- **Gold Rush** - Luxury amber tones
- **Arctic** - Icy blue minimalism
- **Lava** - Molten rock intensity

### 📊 9 Shareable Slides

1. **Title Slide** - Your wrapped year intro
2. **Top 5 Apps** - Your most-used applications
3. **Your #1** - Individual spotlight on top app
4. **Category Breakdown** - Work vs play analysis
5. **Workflow DNA** - Category percentages with bars
6. **Behavioral Patterns** - Peak hours & night owl stats
7. **Peak Performance** - Your most productive hour
8. **Busiest Day** - Most chaotic day of the year
9. **Summary** - Complete stats overview

### 🔒 Privacy First
- **100% local processing** - No servers, no uploads
- **Zero network access** - All data stays on your Mac
- **Open source** - Audit the code yourself
- **No dependencies** - Pure Python 3

## 🚀 Installation

### Requirements
- **macOS** (tested on Ventura+)
- **Python 3** (pre-installed on macOS)
- **Full Disk Access** for Terminal

### Quick Start

**1. Download the script**
```bash
curl -O https://raw.githubusercontent.com/vinaylp/onrecord/main/archive/mac-wrapped/mac_wrapped.py
```

**2. Grant Full Disk Access**
- Open System Settings
- Go to Privacy & Security → Full Disk Access
- Enable Terminal (or your terminal app)

**3. Run it**
```bash
python3 mac_wrapped.py
```

That's it! Your wrapped report will open in your browser automatically.

## 🎨 Usage

### Basic Usage
```bash
python3 mac_wrapped.py
```

The script will prompt you to:
1. Select time period (current month, last 30 days, custom range, or 2025 data)
2. Choose analysis options (storage analysis, etc.)
3. Pick a theme (or use default v40.in)

### Command Line Options
```bash
# Use 2025 data (fallback if insufficient 2026 data)
python3 mac_wrapped.py --use-2025

# Analyze last 30 days
python3 mac_wrapped.py --last-30-days

# Specify output file
python3 mac_wrapped.py -o my_wrapped.html
```

### Saving Slides as Images

Each slide has a "Save" button in the bottom center. Click to download as PNG:
- Square (1:1) format perfect for Instagram
- 2x resolution for crisp quality
- Watermark appears only in saved image
- Attribution text excluded from screenshot

## 📊 What Gets Analyzed

### App Usage Data
- Total app switches
- Top 5 most-used apps
- Usage by category (Development, Browser, AI Assistant, etc.)
- Time patterns (peak hours, night owl percentage)
- Daily activity (busiest day, average switches)

### Data Source
Reads from macOS Screen Time database: `~/Library/Application Support/Knowledge/knowledgeC.db`

**What we read:**
- App name and bundle ID
- Timestamp of app switches
- Usage counts (not duration)

**What we DON'T read:**
- Actual screen time duration
- Websites visited
- Keystrokes or screenshots
- Personal content

## 🎨 Themes Gallery

<table>
<tr>
<td align="center">
<img src="themes/v40.png" width="200px" alt="v40.in theme"/><br/>
<b>v40.in</b><br/>
<code>Default</code>
</td>
<td align="center">
<img src="themes/deep-space.png" width="200px" alt="Deep Space theme"/><br/>
<b>Deep Space</b><br/>
<code>Purple nebula</code>
</td>
<td align="center">
<img src="themes/cyberpunk.png" width="200px" alt="Cyberpunk theme"/><br/>
<b>Cyberpunk</b><br/>
<code>Neon dystopia</code>
</td>
</tr>
<tr>
<td align="center">
<img src="themes/midnight-blue.png" width="200px" alt="Midnight Blue theme"/><br/>
<b>Midnight Blue</b><br/>
<code>Ocean depths</code>
</td>
<td align="center">
<img src="themes/neon-red.png" width="200px" alt="Neon Red theme"/><br/>
<b>Neon Red</b><br/>
<code>Tokyo nights</code>
</td>
<td align="center">
<img src="themes/teal-dream.png" width="200px" alt="Teal Dream theme"/><br/>
<b>Teal Dream</b><br/>
<code>Calm waters</code>
</td>
</tr>
</table>

## 🛠️ Technical Details

### Technologies
- **Python 3** - Core logic and data processing
- **SQLite3** - Database queries for Screen Time data
- **HTML/CSS/JS** - Interactive report generation
- **html2canvas** - Client-side screenshot capture
- **Canvas API** - Starfield animation (v40.in theme only)

### File Structure
```
onrecord/archive/mac-wrapped/
├── mac_wrapped.py          # Main script (1900+ lines)
├── index.html              # Landing page
├── README.md               # This file
└── ../../LICENSE          # MIT License
```

### How It Works

1. **Data Collection** - Queries macOS Screen Time database (`knowledgeC.db`)
2. **Analysis** - Processes app switches, categorizes apps, calculates patterns
3. **HTML Generation** - Builds interactive report with selected theme
4. **Screenshot System** - Client-side capture with html2canvas
5. **Local Output** - Saves HTML file, opens in browser

### Performance
- **Generation time:** ~30 seconds
- **File size:** ~45KB HTML
- **Database queries:** Read-only, minimal overhead
- **Network usage:** Zero (everything is local)

## 🔐 Privacy & Security

### What This Script Does
- Reads Screen Time database (requires Full Disk Access)
- Processes data locally on your Mac
- Generates static HTML file
- Zero network requests

### What This Script Does NOT Do
- Upload your data anywhere
- Make any network requests
- Track or log your usage
- Require account sign-up
- Store data externally

### Open Source Transparency
All code is open source on GitHub. Audit it yourself:
```bash
# Review the code before running
curl https://raw.githubusercontent.com/vinaylp/onrecord/main/archive/mac-wrapped/mac_wrapped.py | less
```

## 🤔 FAQ

### Why macOS only?
Screen Time database (`knowledgeC.db`) is macOS-specific. Windows/Linux track usage differently.

### Why Full Disk Access?
Screen Time database is in a protected directory. Full Disk Access allows Terminal to read it.

### Is this safe to run?
Yes. The script is open source, runs locally, and makes zero network requests. Review the code yourself.

### Can I analyze 2025 data?
Yes! Use `--use-2025` flag or select "Use 2025 data" in the interactive prompt.

### Why no OG image generation?
We removed automatic OG generation because:
1. The generated images weren't great
2. You can now save any slide as PNG with built-in screenshot buttons
3. Removes PIL/Pillow dependency

### How do I share my results?
Click "Save" on any slide to download as PNG. Perfect for Instagram, Twitter, etc.

## 📝 License

MIT License - see [LICENSE](../../LICENSE) file for details.

## 💚 Credits

**Built by [Vinay](https://twitter.com/vinay)** • Founder, [Layerpath](https://layerpath.com)

Inspired by:
- [Spotify Wrapped](https://www.spotify.com/wrapped/)
- [wrap2025](https://wrap2025.com/) by [@nikunj](https://twitter.com/nikunj)
- The moonlight builders community

## 🌙 Keep Building

For the ones who code at 3 AM. For the night owls. For the builders.

Your data, your Mac, your wrapped.

---

<p align="center">
  <a href="https://v40.in">v40.in</a> •
  <a href="https://twitter.com/vinay">@vinay</a> •
  <a href="https://layerpath.com">Layerpath</a>
</p>

<p align="center">
  <i>💚 Built in the moonlight</i>
</p>
