#!/usr/bin/env python3
"""
Wrapped 2026 - Mac Usage Analytics
Generates a Spotify Wrapped-style report of your Mac app usage.

Privacy: 100% local processing. Your data never leaves your computer.
"""

import sqlite3
import subprocess
import sys
import os
from datetime import datetime, timedelta
from collections import defaultdict, Counter
import json
import argparse

# ANSI color codes for terminal output
class Colors:
    GREEN = '\033[92m'
    BLUE = '\033[94m'
    YELLOW = '\033[93m'
    RED = '\033[91m'
    GRAY = '\033[90m'
    BOLD = '\033[1m'
    END = '\033[0m'

def print_header(text):
    """Print styled header"""
    print(f"\n{Colors.BOLD}{Colors.GREEN}{'=' * 60}{Colors.END}")
    print(f"{Colors.BOLD}{Colors.GREEN}{text.center(60)}{Colors.END}")
    print(f"{Colors.BOLD}{Colors.GREEN}{'=' * 60}{Colors.END}\n")

def print_info(text):
    """Print info message"""
    print(f"{Colors.BLUE}ℹ {text}{Colors.END}")

def print_success(text):
    """Print success message"""
    print(f"{Colors.GREEN}✓ {text}{Colors.END}")

def print_warning(text):
    """Print warning message"""
    print(f"{Colors.YELLOW}⚠ {text}{Colors.END}")

def print_error(text):
    """Print error message"""
    print(f"{Colors.RED}✗ {text}{Colors.END}")

def check_permissions():
    """Check if we have access to the knowledgeC.db database"""
    db_path = os.path.expanduser("~/Library/Application Support/Knowledge/knowledgeC.db")

    if not os.path.exists(db_path):
        print_error("Screen Time database not found.")
        print_info("Make sure Screen Time is enabled in System Settings.")
        return False

    try:
        conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
        conn.close()
        return True
    except sqlite3.OperationalError:
        print_error("Permission denied to access Screen Time database.")
        print_info("You need to grant Full Disk Access to Terminal:")
        print_info("  1. Open System Settings")
        print_info("  2. Go to Privacy & Security → Full Disk Access")
        print_info("  3. Click + and add Terminal")
        print_info("  4. Restart Terminal and run this script again")

        # Try to open System Settings
        try:
            subprocess.run(['open', 'x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles'])
        except:
            pass

        return False

def get_date_range():
    """Interactive date range selector"""
    print_header("SELECT TIME PERIOD")

    print("What time period would you like to analyze?\n")
    print("1. Current month (January 2026)")
    print("2. Last 30 days")
    print("3. Custom date range")
    print("4. Use 2025 data (if insufficient 2026 data)")

    while True:
        choice = input(f"\n{Colors.BOLD}Enter choice (1-4):{Colors.END} ").strip()

        if choice == '1':
            # Current month
            now = datetime.now()
            start_date = datetime(now.year, now.month, 1)
            end_date = now
            return start_date, end_date, f"{start_date.strftime('%B %Y')}"

        elif choice == '2':
            # Last 30 days
            end_date = datetime.now()
            start_date = end_date - timedelta(days=30)
            return start_date, end_date, "Last 30 Days"

        elif choice == '3':
            # Custom range
            print("\nEnter start date (YYYY-MM-DD):")
            start_str = input(f"{Colors.BOLD}Start date:{Colors.END} ").strip()
            print("\nEnter end date (YYYY-MM-DD):")
            end_str = input(f"{Colors.BOLD}End date:{Colors.END} ").strip()

            try:
                start_date = datetime.strptime(start_str, "%Y-%m-%d")
                end_date = datetime.strptime(end_str, "%Y-%m-%d")
                return start_date, end_date, f"{start_str} to {end_str}"
            except ValueError:
                print_error("Invalid date format. Please use YYYY-MM-DD.")
                continue

        elif choice == '4':
            # 2025 data
            start_date = datetime(2025, 1, 1)
            end_date = datetime(2025, 12, 31)
            return start_date, end_date, "2025"

        else:
            print_error("Invalid choice. Please enter 1-4.")

def get_analysis_options():
    """Ask user what to include in analysis"""
    print_header("ANALYSIS OPTIONS")

    print("What would you like to include?\n")

    options = {}

    # Apps analysis (always included)
    options['apps'] = True
    print_success("App usage analysis (always included)")

    # Storage analysis
    response = input(f"\n{Colors.BOLD}Include storage analysis? (y/n):{Colors.END} ").strip().lower()
    options['storage'] = response == 'y'

    return options

def get_theme_choice():
    """Ask user for theme preference"""
    print_header("CHOOSE YOUR THEME")

    print("How should your wrapped look?\n")
    print("1. v40.in style (dark green minimalist - Vinay's signature look)")
    print("2. Surprise me! (Wild card theme based on your preferences)")

    while True:
        choice = input(f"\n{Colors.BOLD}Enter choice (1-2):{Colors.END} ").strip()

        if choice == '1':
            return {'type': 'v40', 'preferences': None}
        elif choice == '2':
            # Ask 3 theme questions
            print_header("THEME PREFERENCES")

            print("\n1. What's your color vibe?\n")
            print("   a) Light (bright, airy, minimal)")
            print("   b) Dark (moody, focused, night mode)")
            print("   c) Vibrant (bold colors, high energy)")
            color_vibe = input(f"\n{Colors.BOLD}Choice (a/b/c):{Colors.END} ").strip().lower()

            print("\n2. How much data do you want to see?\n")
            print("   a) Minimal (less is more)")
            print("   b) Balanced (just right)")
            print("   c) Detailed (show me everything)")
            density = input(f"\n{Colors.BOLD}Choice (a/b/c):{Colors.END} ").strip().lower()

            print("\n3. What tone feels right?\n")
            print("   a) Playful (fun, quirky)")
            print("   b) Serious (professional, clean)")
            print("   c) Poetic (thoughtful, evocative)")
            tone = input(f"\n{Colors.BOLD}Choice (a/b/c):{Colors.END} ").strip().lower()

            preferences = {
                'color_vibe': {'a': 'light', 'b': 'dark', 'c': 'vibrant'}.get(color_vibe, 'dark'),
                'density': {'a': 'minimal', 'b': 'balanced', 'c': 'detailed'}.get(density, 'balanced'),
                'tone': {'a': 'playful', 'b': 'serious', 'c': 'poetic'}.get(tone, 'serious')
            }

            return {'type': 'surprise', 'preferences': preferences}
        else:
            print_error("Invalid choice. Please enter 1 or 2.")

def generate_wild_card_theme(preferences):
    """Generate a wild card theme based on user preferences (no AI needed!)"""
    import random

    color_vibe = preferences['color_vibe']
    density = preferences['density']
    tone = preferences['tone']

    # Curated, tested themes with good contrast
    themes = {
        'light': {
            'Minimalist': {
                'bg': '#ffffff', 'fg': '#1a1a1a', 'muted': '#666666', 'accent': '#0066cc',
                'fonts': ('Inter', 'Georgia'),
                'css': ''
            },
            'Warm Paper': {
                'bg': '#faf8f3', 'fg': '#2d2d2d', 'muted': '#7a7a7a', 'accent': '#d97706',
                'fonts': ('Merriweather', 'Source Serif Pro'),
                'css': ''
            },
            'Soft Blue': {
                'bg': '#f0f4f8', 'fg': '#1e293b', 'muted': '#64748b', 'accent': '#3b82f6',
                'fonts': ('Inter', 'Lora'),
                'css': ''
            }
        },
        'dark': {
            'Deep Space': {
                'bg': '#0d1117', 'fg': '#e6edf3', 'muted': '#7d8590', 'accent': '#58a6ff',
                'fonts': ('JetBrains Mono', 'Inter'),
                'css': ''
            },
            'Midnight': {
                'bg': '#1a1a2e', 'fg': '#eee', 'muted': '#888', 'accent': '#16c79a',
                'fonts': ('JetBrains Mono', 'Space Grotesk'),
                'css': ''
            },
            'Charcoal': {
                'bg': '#1e1e1e', 'fg': '#d4d4d4', 'muted': '#858585', 'accent': '#4ec9b0',
                'fonts': ('Consolas', 'Inter'),
                'css': ''
            },
            'Nord': {
                'bg': '#2e3440', 'fg': '#eceff4', 'muted': '#81a1c1', 'accent': '#88c0d0',
                'fonts': ('Fira Code', 'Inter'),
                'css': ''
            }
        },
        'vibrant': {
            'Cyberpunk': {
                'bg': '#0a0e27', 'fg': '#e0e0e0', 'muted': '#888', 'accent': '#00f5ff',
                'fonts': ('Orbitron', 'Rajdhani'),
                'css': 'h1, .big-number { text-shadow: 0 0 10px var(--accent), 0 0 20px var(--accent); }'
            },
            'Neon Dreams': {
                'bg': '#120458', 'fg': '#f0f0f0', 'muted': '#a0a0a0', 'accent': '#ff006e',
                'fonts': ('Exo 2', 'Audiowide'),
                'css': '.stat-card { box-shadow: 0 0 20px rgba(255, 0, 110, 0.3); }'
            },
            'Sunset': {
                'bg': '#1a0b2e', 'fg': '#ffffff', 'muted': '#bbb', 'accent': '#ff6b35',
                'fonts': ('Outfit', 'Righteous'),
                'css': ''
            },
            'Electric': {
                'bg': '#000000', 'fg': '#ffffff', 'muted': '#888', 'accent': '#7df9ff',
                'fonts': ('Electrolize', 'Orbitron'),
                'css': 'h1 { text-shadow: 0 0 20px var(--accent); }'
            }
        }
    }

    # Select random theme from the color vibe category
    theme_options = themes[color_vibe]
    theme_name = random.choice(list(theme_options.keys()))
    theme_data = theme_options[theme_name]

    # Helper to convert hex to rgba
    def hex_to_rgba(hex_color, alpha):
        hex_color = hex_color.lstrip('#')
        r, g, b = tuple(int(hex_color[i:i+2], 16) for i in (0, 2, 4))
        return f"rgba({r}, {g}, {b}, {alpha})"

    # Build CSS variables
    css_vars = {
        '--bg': theme_data['bg'],
        '--fg': theme_data['fg'],
        '--muted': theme_data['muted'],
        '--accent': theme_data['accent'],
        '--accent-dim': hex_to_rgba(theme_data['accent'], 0.1),
        '--border': hex_to_rgba(theme_data['accent'], 0.2)
    }

    # Build font URL
    primary_font = theme_data['fonts'][0]
    secondary_font = theme_data['fonts'][1]
    font_families = f"{primary_font}:wght@400;600;700;800&family={secondary_font}:wght@400;600;700"
    font_url = f"https://fonts.googleapis.com/css2?family={font_families.replace(' ', '+')}&display=swap"

    return {
        'name': theme_name,
        'description': f"{color_vibe.title()} theme with {tone} vibes",
        'css_variables': css_vars,
        'fonts': {
            'primary': primary_font,
            'secondary': secondary_font
        },
        'font_url': font_url,
        'custom_css': theme_data['css']
    }

def get_app_usage_data(start_date, end_date):
    """Query knowledgeC.db for app usage statistics"""
    db_path = os.path.expanduser("~/Library/Application Support/Knowledge/knowledgeC.db")

    print_info(f"Analyzing app usage from {start_date.strftime('%Y-%m-%d')} to {end_date.strftime('%Y-%m-%d')}...")

    # Convert to Unix timestamp (macOS uses 2001-01-01 epoch)
    mac_epoch = datetime(2001, 1, 1)
    start_timestamp = (start_date - mac_epoch).total_seconds()
    end_timestamp = (end_date - mac_epoch).total_seconds()

    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    cursor = conn.cursor()

    # Query app usage events
    query = """
    SELECT
        ZOBJECT.ZVALUESTRING as app_bundle_id,
        COUNT(*) as usage_count,
        datetime(MAX(ZOBJECT.ZSTARTDATE) + 978307200, 'unixepoch') as last_used
    FROM ZOBJECT
    WHERE ZSTREAMNAME = '/app/usage'
        AND ZOBJECT.ZSTARTDATE >= ?
        AND ZOBJECT.ZSTARTDATE <= ?
        AND ZOBJECT.ZVALUESTRING IS NOT NULL
    GROUP BY ZOBJECT.ZVALUESTRING
    ORDER BY usage_count DESC
    """

    cursor.execute(query, (start_timestamp, end_timestamp))
    results = cursor.fetchall()

    # Query hourly patterns
    hour_query = """
    SELECT
        CAST(strftime('%H', datetime(ZOBJECT.ZSTARTDATE + 978307200, 'unixepoch')) AS INTEGER) as hour,
        COUNT(*) as count
    FROM ZOBJECT
    WHERE ZSTREAMNAME = '/app/usage'
        AND ZOBJECT.ZSTARTDATE >= ?
        AND ZOBJECT.ZSTARTDATE <= ?
    GROUP BY hour
    ORDER BY hour
    """

    cursor.execute(hour_query, (start_timestamp, end_timestamp))
    hourly_data = cursor.fetchall()

    # Query daily activity
    daily_query = """
    SELECT
        date(datetime(ZOBJECT.ZSTARTDATE + 978307200, 'unixepoch')) as day,
        COUNT(*) as count
    FROM ZOBJECT
    WHERE ZSTREAMNAME = '/app/usage'
        AND ZOBJECT.ZSTARTDATE >= ?
        AND ZOBJECT.ZSTARTDATE <= ?
    GROUP BY day
    """

    cursor.execute(daily_query, (start_timestamp, end_timestamp))
    daily_data = cursor.fetchall()

    conn.close()

    return results, hourly_data, daily_data

def get_app_name(bundle_id):
    """Convert bundle ID to human-readable app name using mdls"""
    # Common app name mappings
    common_apps = {
        'com.apple.Terminal': 'Terminal',
        'com.openai.chat': 'ChatGPT',
        'com.google.Chrome': 'Google Chrome',
        'com.apple.finder': 'Finder',
        'com.visualstudio.code.oss': 'VS Code',
        'com.brave.Browser': 'Brave Browser',
        'com.apple.Safari': 'Safari',
        'com.notion.id': 'Notion',
        'com.figma.Desktop': 'Figma',
        'com.tinyspeck.slackmacgap': 'Slack',
        'com.spotify.client': 'Spotify',
        'com.claude.chat': 'Claude',
        'com.perplexity.app': 'Perplexity',
    }

    if bundle_id in common_apps:
        return common_apps[bundle_id]

    # Try to find app by bundle ID
    try:
        result = subprocess.run(
            ['mdfind', f'kMDItemCFBundleIdentifier == "{bundle_id}"'],
            capture_output=True,
            text=True,
            timeout=2
        )

        if result.returncode == 0 and result.stdout.strip():
            app_path = result.stdout.strip().split('\n')[0]
            # Get app name from path
            app_name = os.path.basename(app_path).replace('.app', '')
            return app_name
    except:
        pass

    # Fallback: use last part of bundle ID
    return bundle_id.split('.')[-1].title()

def categorize_app(bundle_id, app_name):
    """Categorize app by type"""
    ai_apps = ['chatgpt', 'claude', 'perplexity', 'copilot', 'openai']
    dev_apps = ['terminal', 'code', 'vscode', 'xcode', 'iterm', 'warp']
    browsers = ['chrome', 'safari', 'firefox', 'brave', 'arc']
    communication = ['slack', 'discord', 'telegram', 'whatsapp', 'messages', 'mail', 'zoom', 'teams']
    productivity = ['notion', 'obsidian', 'bear', 'things', 'todoist', 'calendar']
    design = ['figma', 'sketch', 'photoshop', 'illustrator', 'canva']

    name_lower = app_name.lower()
    bundle_lower = bundle_id.lower()

    if any(ai in name_lower or ai in bundle_lower for ai in ai_apps):
        return 'AI Assistant'
    elif any(dev in name_lower or dev in bundle_lower for dev in dev_apps):
        return 'Development'
    elif any(browser in name_lower or browser in bundle_lower for browser in browsers):
        return 'Browser'
    elif any(comm in name_lower or comm in bundle_lower for comm in communication):
        return 'Communication'
    elif any(prod in name_lower or prod in bundle_lower for prod in productivity):
        return 'Productivity'
    elif any(design in name_lower or design in bundle_lower for design in design):
        return 'Design'
    elif 'finder' in name_lower or 'system' in name_lower:
        return 'System'
    else:
        return 'Other'

def analyze_data(app_data, hourly_data, daily_data):
    """Process raw data into insights"""
    print_info("Processing data...")

    # Process apps
    apps = []
    total_events = 0
    category_counts = defaultdict(int)

    for bundle_id, count, last_used in app_data:
        app_name = get_app_name(bundle_id)
        category = categorize_app(bundle_id, app_name)

        apps.append({
            'name': app_name,
            'bundle_id': bundle_id,
            'count': count,
            'category': category,
            'last_used': last_used
        })

        total_events += count
        category_counts[category] += count

    # Calculate percentages
    for app in apps:
        app['percentage'] = (app['count'] / total_events * 100) if total_events > 0 else 0

    # Hourly patterns
    hours = {h: 0 for h in range(24)}
    for hour, count in hourly_data:
        hours[hour] = count

    # Find peak hours
    sorted_hours = sorted(hours.items(), key=lambda x: x[1], reverse=True)
    peak_hour = sorted_hours[0][0] if sorted_hours else 0

    # Calculate night owl percentage (10 PM - 6 AM)
    night_hours = sum(hours[h] for h in range(22, 24)) + sum(hours[h] for h in range(0, 6))
    night_percentage = (night_hours / total_events * 100) if total_events > 0 else 0

    # Active days
    active_days = len(daily_data)
    avg_switches_per_day = total_events / active_days if active_days > 0 else 0

    # Find busiest day
    busiest_day = None
    busiest_count = 0
    if daily_data:
        busiest_day_data = max(daily_data, key=lambda x: x[1])
        busiest_day = busiest_day_data[0]
        busiest_count = busiest_day_data[1]

    # Calculate category percentages
    category_percentages = {}
    for category, count in category_counts.items():
        category_percentages[category] = (count / total_events * 100) if total_events > 0 else 0

    # Get peak hour count
    peak_hour_count = sorted_hours[0][1] if sorted_hours else 0

    return {
        'apps': apps,
        'total_events': total_events,
        'category_counts': dict(category_counts),
        'category_percentages': category_percentages,
        'hourly_patterns': hours,
        'peak_hour': peak_hour,
        'peak_hour_count': peak_hour_count,
        'night_percentage': night_percentage,
        'active_days': active_days,
        'avg_switches_per_day': int(avg_switches_per_day),
        'busiest_day': busiest_day,
        'busiest_count': busiest_count
    }

def generate_html(stats, time_period, theme=None):
    """Generate the HTML report"""
    print_info("Generating HTML report...")

    # Get top 5 apps
    top_apps = stats['apps'][:5]

    # Get category breakdown for top 10 apps
    category_summary = defaultdict(int)
    for app in stats['apps'][:10]:
        category_summary[app['category']] += 1

    # Calculate AI usage percentage
    ai_percentage = sum(
        app['percentage'] for app in stats['apps']
        if app['category'] == 'AI Assistant'
    )

    # Generate hourly chart data
    hour_bars = []
    max_hour_count = max(stats['hourly_patterns'].values()) if stats['hourly_patterns'] else 1
    for hour in range(24):
        count = stats['hourly_patterns'].get(hour, 0)
        height = int((count / max_hour_count) * 100) if max_hour_count > 0 else 0
        hour_bars.append(f'<div class="hour-bar" style="height: {height}%" title="{hour}:00 - {count} events"></div>')

    # Determine theme and fonts
    is_v40_theme = not (theme and isinstance(theme, dict))

    if theme and isinstance(theme, dict):
        # Custom wild card theme
        theme_name = theme.get('name', 'Custom Theme')
        print_info(f"Applying custom theme: {theme_name}")

        # Build CSS variables from theme
        css_vars = theme.get('css_variables', {})
        fonts = theme.get('fonts', {})
        custom_css = theme.get('custom_css', '')

        # Default v40.in values as fallback
        default_vars = {
            '--bg': '#050608',
            '--fg': '#e5e5e5',
            '--muted': '#666',
            '--accent': '#c3ff7b',
            '--accent-dim': 'rgba(195, 255, 123, 0.1)',
            '--border': 'rgba(195, 255, 123, 0.2)'
        }

        # Merge with defaults
        final_vars = {**default_vars, **css_vars}

        # Build CSS variable string
        css_vars_str = '\n            '.join([f"{k}: {v};" for k, v in final_vars.items()])

        # Font URLs
        primary_font = fonts.get('primary', 'JetBrains Mono')
        secondary_font = fonts.get('secondary', 'Cormorant Garamond')

        # Build Google Fonts URL if needed
        font_url = theme.get('font_url', 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,600;0,700;1,400&family=JetBrains+Mono:wght@400;500;600;700;800&display=swap')

    else:
        # Default v40.in theme
        css_vars_str = """--bg: #050608;
            --fg: #e5e5e5;
            --muted: #666;
            --accent: #c3ff7b;
            --accent-dim: rgba(195, 255, 123, 0.1);
            --border: rgba(195, 255, 123, 0.2);"""

        primary_font = 'JetBrains Mono'
        secondary_font = 'Cormorant Garamond'
        font_url = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,600;0,700;1,400&family=JetBrains+Mono:wght@400;500;600;700;800&display=swap'
        custom_css = ''

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Mac Wrapped 2026 - {time_period}</title>

    <meta property="og:type" content="article">
    <meta property="og:title" content="Mac Wrapped - {time_period}">
    <meta property="og:description" content="{stats['total_events']:,} app switches • {stats['active_days']} active days • {stats['night_percentage']:.0f}% night owl activity">

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="{font_url}" rel="stylesheet">
    <script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>

    <style>
        * {{ margin: 0; padding: 0; box-sizing: border-box; }}

        :root {{
            {css_vars_str}
        }}

        html {{
            scroll-behavior: smooth;
            scroll-snap-type: y mandatory;
        }}

        body {{
            font-family: 'JetBrains Mono', monospace;
            background: var(--bg);
            color: var(--fg);
            overflow-x: hidden;
            position: relative;
            {f'cursor: none;' if is_v40_theme else ''}
        }}

        {f'''/* Custom cursor */
        @media (min-width: 768px) {{
            #cursor {{
                position: fixed;
                width: 20px;
                height: 20px;
                border: 1px solid var(--accent);
                border-radius: 50%;
                pointer-events: none;
                z-index: 10000;
                transition: transform 0.15s ease;
                mix-blend-mode: difference;
            }}
            #cursor.hover {{
                transform: scale(1.5);
                background: var(--accent-dim);
            }}
        }}

        /* Scanlines effect */
        body::before {{
            content: '';
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: repeating-linear-gradient(
                0deg,
                rgba(0, 0, 0, 0.1) 0px,
                transparent 1px,
                transparent 2px,
                rgba(0, 0, 0, 0.1) 3px
            );
            pointer-events: none;
            z-index: 9999;
            opacity: 0.3;
        }}

        /* Vignette */
        body::after {{
            content: '';
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: radial-gradient(circle at center, transparent 0%, rgba(5, 6, 8, 0.8) 100%);
            pointer-events: none;
            z-index: 9998;
        }}''' if is_v40_theme else ''}

        .slide {{
            min-height: 100vh;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            padding: 80px 32px;
            scroll-snap-align: start;
            position: relative;
            overflow: hidden;
        }}

        canvas {{
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            z-index: 0;
            opacity: 0.4;
        }}

        .slide > * {{
            position: relative;
            z-index: 1;
        }}

        .content {{
            max-width: 700px;
            text-align: center;
            width: 100%;
            padding-bottom: 80px;
        }}

        .serif {{
            font-family: 'Cormorant Garamond', serif;
        }}

        .logo {{
            font-size: 11px;
            letter-spacing: 4px;
            text-transform: uppercase;
            color: var(--accent);
            margin-bottom: 24px;
            opacity: 0;
            animation: fadeIn 0.8s ease forwards;
            font-weight: 600;
        }}

        h1 {{
            font-family: 'Cormorant Garamond', serif;
            font-size: clamp(48px, 10vw, 84px);
            font-weight: 700;
            line-height: 1.1;
            margin-bottom: 20px;
            opacity: 0;
            animation: slideUp 0.8s ease forwards 0.2s;
            letter-spacing: -0.02em;
            color: var(--fg);
        }}

        h1 .accent {{
            color: var(--accent);
        }}

        .year {{
            font-family: 'JetBrains Mono', monospace;
            font-size: clamp(80px, 20vw, 160px);
            font-weight: 900;
            color: var(--accent);
            line-height: 0.9;
            opacity: 0;
            animation: scaleIn 0.8s ease forwards 0.4s;
            letter-spacing: -4px;
        }}

        .subtitle {{
            font-size: 16px;
            color: var(--muted);
            margin-top: 20px;
            opacity: 0;
            animation: fadeIn 0.8s ease forwards 0.6s;
            line-height: 1.6;
        }}

        .badge {{
            display: inline-block;
            background: var(--accent-dim);
            border: 1px solid var(--border);
            color: var(--accent);
            font-size: 10px;
            font-weight: 700;
            padding: 8px 16px;
            border-radius: 4px;
            margin-bottom: 24px;
            letter-spacing: 2px;
            text-transform: uppercase;
        }}

        .big-number {{
            font-family: 'JetBrains Mono', monospace;
            font-size: clamp(64px, 16vw, 120px);
            font-weight: 900;
            line-height: 1;
            margin: 24px 0;
            color: var(--accent);
        }}

        .label {{
            font-size: 24px;
            font-weight: 700;
            color: var(--fg);
            margin-bottom: 8px;
            letter-spacing: -0.02em;
        }}

        .sublabel {{
            font-size: 15px;
            color: var(--muted);
            line-height: 1.5;
        }}

        .stat-grid {{
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 16px;
            margin: 40px 0;
            width: 100%;
        }}

        .stat-card {{
            background: rgba(255, 255, 255, 0.02);
            backdrop-filter: blur(20px);
            border: 1px solid var(--border);
            border-radius: 4px;
            padding: 32px 24px;
            text-align: center;
            transition: all 0.3s ease;
        }}

        .stat-card:hover {{
            transform: translateY(-4px);
            border-color: var(--accent);
            box-shadow: 0 20px 60px var(--accent-dim);
            background: var(--accent-dim);
        }}

        .stat-card .number {{
            font-family: 'JetBrains Mono', monospace;
            font-size: 40px;
            font-weight: 800;
            color: var(--accent);
        }}

        .stat-card .text {{
            font-size: 13px;
            color: var(--muted);
            margin-top: 8px;
            font-weight: 500;
        }}

        .category-pills {{
            display: flex;
            flex-wrap: wrap;
            gap: 12px;
            justify-content: center;
            margin: 30px 0;
        }}

        .category-pill {{
            background: rgba(255, 255, 255, 0.02);
            backdrop-filter: blur(10px);
            border: 1px solid var(--border);
            border-radius: 4px;
            padding: 14px 24px;
            font-size: 14px;
            font-weight: 600;
            transition: all 0.3s ease;
            display: flex;
            align-items: center;
            gap: 8px;
        }}

        .category-pill:hover {{
            background: var(--accent-dim);
            border-color: var(--accent);
            transform: scale(1.05);
        }}

        .category-pill .count {{
            color: var(--accent);
            font-weight: 800;
        }}

        .leaderboard {{
            width: 100%;
            max-width: 600px;
            margin: 30px 0;
        }}

        .leader-row {{
            display: flex;
            align-items: center;
            gap: 16px;
            padding: 20px;
            margin: 12px 0;
            background: rgba(255, 255, 255, 0.02);
            backdrop-filter: blur(20px);
            border-radius: 4px;
            border: 1px solid var(--border);
            transition: all 0.3s ease;
        }}

        .leader-row:hover {{
            background: var(--accent-dim);
            transform: translateX(8px);
            border-color: var(--accent);
        }}

        .rank {{
            font-family: 'JetBrains Mono', monospace;
            font-size: 28px;
            font-weight: 800;
            min-width: 50px;
            text-align: center;
            color: var(--accent);
        }}

        .rank-1 {{ color: #FFD700; }}
        .rank-2 {{ color: #C0C0C0; }}
        .rank-3 {{ color: #CD7F32; }}

        .leader-info {{
            flex: 1;
            text-align: left;
        }}

        .leader-name {{
            font-weight: 700;
            font-size: 17px;
            margin-bottom: 4px;
        }}

        .leader-stat {{
            font-size: 13px;
            color: var(--muted);
        }}

        .personality-card {{
            background: var(--accent-dim);
            border: 2px solid var(--border);
            border-radius: 4px;
            padding: 40px;
            margin: 30px 0;
            text-align: center;
        }}

        .personality-card h2 {{
            font-family: 'Cormorant Garamond', serif;
            font-size: 32px;
            font-weight: 700;
            color: var(--accent);
            margin-bottom: 16px;
        }}

        .personality-card .trait {{
            font-size: 18px;
            margin: 12px 0;
            color: var(--fg);
        }}

        .quote-block {{
            background: rgba(255, 255, 255, 0.02);
            backdrop-filter: blur(20px);
            border-left: 4px solid var(--accent);
            padding: 28px;
            border-radius: 0 4px 4px 0;
            margin: 30px 0;
            text-align: left;
        }}

        .quote-text {{
            font-size: 18px;
            font-style: italic;
            line-height: 1.7;
            color: var(--fg);
        }}

        .hour-chart {{
            display: flex;
            align-items: flex-end;
            gap: 4px;
            height: 150px;
            margin: 40px 0;
            width: 100%;
            max-width: 600px;
        }}

        .hour-bar {{
            flex: 1;
            background: var(--accent);
            border-radius: 4px 4px 0 0;
            opacity: 0.7;
            transition: all 0.3s ease;
            position: relative;
        }}

        .hour-bar:hover {{
            opacity: 1;
            transform: scaleY(1.1);
        }}

        .scroll-hint {{
            position: absolute;
            bottom: 40px;
            left: 50%;
            transform: translateX(-50%);
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 8px;
            color: var(--muted);
            font-size: 12px;
            animation: bounce 2s ease infinite;
        }}

        .scroll-hint svg {{
            width: 24px;
            height: 24px;
            stroke: currentColor;
        }}

        .slide-indicator {{
            position: fixed;
            right: 24px;
            top: 50%;
            transform: translateY(-50%);
            display: flex;
            flex-direction: column;
            gap: 10px;
            z-index: 100;
        }}

        .dot {{
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: rgba(255, 255, 255, 0.2);
            transition: all 0.3s ease;
        }}

        .dot.active {{
            background: var(--accent);
            transform: scale(1.5);
            box-shadow: 0 0 20px var(--accent);
        }}

        @keyframes fadeIn {{
            from {{ opacity: 0; }}
            to {{ opacity: 1; }}
        }}

        @keyframes slideUp {{
            from {{ opacity: 0; transform: translateY(30px); }}
            to {{ opacity: 1; transform: translateY(0); }}
        }}

        @keyframes scaleIn {{
            from {{ opacity: 0; transform: scale(0.9); }}
            to {{ opacity: 1; transform: scale(1); }}
        }}

        @keyframes bounce {{
            0%, 20%, 50%, 80%, 100% {{ transform: translateX(-50%) translateY(0); }}
            40% {{ transform: translateX(-50%) translateY(-10px); }}
            60% {{ transform: translateX(-50%) translateY(-5px); }}
        }}

        /* Screenshot save button */
        .slide-save-btn {{
            position: absolute;
            bottom: 90px;
            left: 50%;
            transform: translateX(-50%);
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            background: var(--accent);
            color: var(--bg);
            border: none;
            padding: 12px 24px;
            border-radius: 8px;
            font-family: 'JetBrains Mono', monospace;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.2s;
            opacity: 0;
            z-index: 100;
        }}

        .slide.active .slide-save-btn {{
            opacity: 1;
            animation: buttonSlide 0.4s ease-out 0.5s forwards;
        }}

        @keyframes buttonSlide {{
            from {{ opacity: 0; transform: translateX(-50%) translateY(10px); }}
            to {{ opacity: 1; transform: translateX(-50%) translateY(0); }}
        }}

        .slide-save-btn:hover {{
            transform: translateX(-50%) scale(1.05);
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
        }}

        .slide-save-btn:active {{
            transform: translateX(-50%) scale(0.98);
        }}

        .save-icon {{
            width: 16px;
            height: 16px;
        }}

        /* Watermark (hidden by default, shown during screenshot) */
        .slide-watermark {{
            position: absolute;
            bottom: 24px;
            left: 50%;
            transform: translateX(-50%);
            font-family: 'JetBrains Mono', monospace;
            font-size: 10px;
            color: var(--accent);
            opacity: 0.6;
            display: none;
            z-index: 99;
        }}

        /* Force all elements visible for screenshot capture */
        .slide.capturing,
        .slide.capturing * {{
            animation: none !important;
            opacity: 1 !important;
        }}

        @media (max-width: 600px) {{
            body {{
                cursor: auto;
            }}
            #cursor {{
                display: none;
            }}
            .stat-grid {{
                grid-template-columns: 1fr;
            }}
            .slide-indicator {{
                display: none;
            }}
            .slide {{
                padding: 60px 24px;
            }}
        }}

        /* Custom theme CSS */
        {custom_css}
    </style>
</head>
<body>
    {f'<!-- Custom cursor -->' if is_v40_theme else ''}
    {f'<div id="cursor"></div>' if is_v40_theme else ''}

    <!-- Slide Indicators -->
    <div class="slide-indicator">
        <div class="dot active"></div>
        <div class="dot"></div>
        <div class="dot"></div>
        <div class="dot"></div>
        <div class="dot"></div>
        <div class="dot"></div>
        <div class="dot"></div>
        <div class="dot"></div>
        <div class="dot"></div>
    </div>

    <!-- 1. INTRO -->
    <section class="slide" {f'data-canvas="starfield"' if is_v40_theme else ''}>
        {f'<canvas></canvas>' if is_v40_theme else ''}
        <div class="content">
            <div class="logo">YOUR MAC • {time_period.upper()}</div>
            <h1 class="serif">Mac</h1>
            <div class="year">2026</div>
            <h1 class="serif">Wrapped</h1>
            <p class="subtitle">Your Mac knows things about you<br>that LinkedIn never will.</p>
        </div>
        <div class="scroll-hint">
            <span>Scroll to explore</span>
            <svg viewBox="0 0 24 24" fill="none" stroke-width="2">
                <path d="M12 5v14M5 12l7 7 7-7"/>
            </svg>
        </div>
    </section>

    <!-- 2. TOP APPS -->
    <section class="slide" {f'data-canvas="grid"' if is_v40_theme else ''}>
        {f'<canvas></canvas>' if is_v40_theme else ''}
        <div class="content">
            <span class="badge">THE LEADERBOARD</span>
            <h1 class="serif">Your top <span class="accent">apps</span></h1>

            <div class="leaderboard">
"""

    # Add top 5 apps
    for i, app in enumerate(top_apps, 1):
        rank_class = f"rank-{i}" if i <= 3 else ""
        html += f"""                <div class="leader-row">
                    <div class="rank {rank_class}">{i}</div>
                    <div class="leader-info">
                        <div class="leader-name">{app['name']}</div>
                        <div class="leader-stat">{app['count']:,} events • {app['percentage']:.1f}% of usage</div>
                    </div>
                </div>
"""

    html += f"""            </div>

            <div class="quote-block">
                <p class="quote-text">"Your digital fingerprint lives here. These {len(top_apps)} apps define how you think, build, and move through the world."</p>
            </div>
        </div>
        <button class="slide-save-btn" onclick="saveSlide(this.parentElement, 'wrapped_top_apps.png', this)">
            <svg class="save-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="18" height="18" rx="2"/>
                <circle cx="8.5" cy="8.5" r="1.5"/>
                <path d="M21 15l-5-5L5 21"/>
            </svg>
            Save
        </button>
        <div class="slide-watermark">v40.in</div>
    </section>

    <!-- 2.5. YOUR #1 -->
    <section class="slide" {f'data-canvas="starfield"' if is_v40_theme else ''}>
        {f'<canvas></canvas>' if is_v40_theme else ''}
        <div class="content">
            <span class="badge">YOUR #1</span>
            <h1 class="serif"><span class="accent">{top_apps[0]['name']}</span></h1>

            <div class="big-number">{top_apps[0]['count']:,}</div>
            <div class="label">app switches</div>

            <div class="stat-grid" style="margin-top: 40px;">
                <div class="stat-card">
                    <div class="number">{top_apps[0]['percentage']:.1f}%</div>
                    <div class="text">Of your time</div>
                </div>
                <div class="stat-card">
                    <div class="number">{top_apps[0]['category']}</div>
                    <div class="text">Category</div>
                </div>
            </div>

            <div class="quote-block">
                <p class="quote-text">"You don't just use this. You <em>live</em> here."</p>
            </div>
        </div>
        <button class="slide-save-btn" onclick="saveSlide(this.parentElement, 'wrapped_your_number_one.png', this)">
            <svg class="save-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="18" height="18" rx="2"/>
                <circle cx="8.5" cy="8.5" r="1.5"/>
                <path d="M21 15l-5-5L5 21"/>
            </svg>
            Save
        </button>
        <div class="slide-watermark">v40.in</div>
    </section>

    <!-- 3. PERSONALITY -->
    <section class="slide" {f'data-canvas="radar"' if is_v40_theme else ''}>
        {f'<canvas></canvas>' if is_v40_theme else ''}
        <div class="content">
            <span class="badge">YOUR WORK DNA</span>
            <h1 class="serif">The Digital<br><span class="accent">You</span></h1>

            <div class="stat-grid">
                <div class="stat-card">
                    <div class="number">{stats['total_events']:,}</div>
                    <div class="text">App switches</div>
                </div>
                <div class="stat-card">
                    <div class="number">{stats['avg_switches_per_day']}</div>
                    <div class="text">Switches/day</div>
                </div>
                <div class="stat-card">
                    <div class="number">{stats['active_days']}</div>
                    <div class="text">Active days</div>
                </div>
                <div class="stat-card">
                    <div class="number">{len(stats['apps'])}</div>
                    <div class="text">Apps used</div>
                </div>
            </div>

            <div class="quote-block">
                <p class="quote-text">"Context switching at {stats['avg_switches_per_day']} times a day. You don't just multitask—you parallel process."</p>
            </div>
        </div>
        <button class="slide-save-btn" onclick="saveSlide(this.parentElement, 'wrapped_digital_you.png', this)">
            <svg class="save-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="18" height="18" rx="2"/>
                <circle cx="8.5" cy="8.5" r="1.5"/>
                <path d="M21 15l-5-5L5 21"/>
            </svg>
            Save
        </button>
        <div class="slide-watermark">v40.in</div>
    </section>

    <!-- 3.5. CATEGORY BREAKDOWN -->
"""
    # Get top categories sorted by percentage
    top_categories = sorted(stats['category_percentages'].items(), key=lambda x: x[1], reverse=True)[:4]

    html += f"""    <section class="slide" {f'data-canvas="grid"' if is_v40_theme else ''}>
        {f'<canvas></canvas>' if is_v40_theme else ''}
        <div class="content">
            <span class="badge">YOUR WORKFLOW DNA</span>
            <h1 class="serif">You are a<br><span class="accent">{top_categories[0][0]}</span></h1>

            <div class="category-bars" style="width: 100%; max-width: 500px; margin: 40px auto;">
"""

    for category, percentage in top_categories:
        html += f"""                <div class="category-bar-item" style="margin-bottom: 16px;">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                        <span style="font-size: 14px; font-weight: 600;">{category}</span>
                        <span style="font-family: 'JetBrains Mono', monospace; color: var(--accent); font-weight: 600;">{percentage:.1f}%</span>
                    </div>
                    <div style="width: 100%; height: 8px; background: rgba(255,255,255,0.1); border-radius: 4px; overflow: hidden;">
                        <div style="width: {percentage}%; height: 100%; background: var(--accent); border-radius: 4px;"></div>
                    </div>
                </div>
"""

    html += f"""            </div>

            <div class="quote-block">
                <p class="quote-text">"Your stack defines you. {top_categories[0][0]} at {top_categories[0][1]:.0f}%—this is your element."</p>
            </div>
        </div>
        <button class="slide-save-btn" onclick="saveSlide(this.parentElement, 'wrapped_workflow_dna.png', this)">
            <svg class="save-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="18" height="18" rx="2"/>
                <circle cx="8.5" cy="8.5" r="1.5"/>
                <path d="M21 15l-5-5L5 21"/>
            </svg>
            Save
        </button>
        <div class="slide-watermark">v40.in</div>
    </section>

    <!-- 4. PATTERNS -->
    <section class="slide" {f'data-canvas="wave"' if is_v40_theme else ''}>
        {f'<canvas></canvas>' if is_v40_theme else ''}
        <div class="content">
            <span class="badge">WHEN YOU WORK</span>
            <h1 class="serif">When the world quiets,<br>your stack gets <span class="accent">louder</span></h1>

            <div class="big-number">{stats['night_percentage']:.0f}%</div>
            <div class="label">of activity after 10 PM</div>

            <div class="hour-chart">
                {"".join(hour_bars)}
            </div>

            <div class="quote-block">
                <p class="quote-text">"Peak signal: {stats['peak_hour']} {'AM' if stats['peak_hour'] < 12 else 'PM'}. Your circadian rhythm doesn't negotiate with calendars."</p>
            </div>
        </div>
        <button class="slide-save-btn" onclick="saveSlide(this.parentElement, 'wrapped_night_owl.png', this)">
            <svg class="save-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="18" height="18" rx="2"/>
                <circle cx="8.5" cy="8.5" r="1.5"/>
                <path d="M21 15l-5-5L5 21"/>
            </svg>
            Save
        </button>
        <div class="slide-watermark">v40.in</div>
    </section>

    <!-- 4.5. PEAK PERFORMANCE -->
    <section class="slide" {f'data-canvas="radar"' if is_v40_theme else ''}>
        {f'<canvas></canvas>' if is_v40_theme else ''}
        <div class="content">
            <span class="badge">PEAK PERFORMANCE</span>
            <h1 class="serif">Your flow state<br>unlocks at <span class="accent">{stats['peak_hour'] if stats['peak_hour'] <= 12 else stats['peak_hour']-12}{'AM' if stats['peak_hour'] < 12 else 'PM'}</span></h1>

            <div class="big-number">{stats['peak_hour_count']:,}</div>
            <div class="label">app switches in your peak hour</div>

            <div class="quote-block">
                <p class="quote-text">"This is when you're unstoppable. The world fades. The code flows."</p>
            </div>
        </div>
        <button class="slide-save-btn" onclick="saveSlide(this.parentElement, 'wrapped_peak_performance.png', this)">
            <svg class="save-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="18" height="18" rx="2"/>
                <circle cx="8.5" cy="8.5" r="1.5"/>
                <path d="M21 15l-5-5L5 21"/>
            </svg>
            Save
        </button>
        <div class="slide-watermark">v40.in</div>
    </section>

    <!-- 4.7. BUSIEST DAY -->
"""

    # Format busiest day
    busiest_day_str = "Unknown"
    if stats['busiest_day']:
        try:
            from datetime import datetime
            busiest_day_obj = datetime.strptime(stats['busiest_day'], '%Y-%m-%d')
            busiest_day_str = busiest_day_obj.strftime('%B %d')
        except:
            busiest_day_str = stats['busiest_day']

    html += f"""    <section class="slide" {f'data-canvas="wave"' if is_v40_theme else ''}>
        {f'<canvas></canvas>' if is_v40_theme else ''}
        <div class="content">
            <span class="badge">BUSIEST DAY</span>
            <h1 class="serif">Your most<br><span class="accent">chaotic</span> day</h1>

            <div style="font-size: 48px; font-weight: 700; color: var(--accent); margin: 24px 0;">{busiest_day_str}</div>
            <div class="big-number">{stats['busiest_count']:,}</div>
            <div class="label">app switches in one day</div>

            <div class="quote-block">
                <p class="quote-text">"What deadline were you racing? What fire were you fighting?"</p>
            </div>
        </div>
        <button class="slide-save-btn" onclick="saveSlide(this.parentElement, 'wrapped_busiest_day.png', this)">
            <svg class="save-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="18" height="18" rx="2"/>
                <circle cx="8.5" cy="8.5" r="1.5"/>
                <path d="M21 15l-5-5L5 21"/>
            </svg>
            Save
        </button>
        <div class="slide-watermark">v40.in</div>
    </section>

    <!-- 5. OUTRO -->
    <section class="slide" {f'data-canvas="starfield"' if is_v40_theme else ''}>
        {f'<canvas></canvas>' if is_v40_theme else ''}
        <div class="content">
            <div class="logo">YOUR MAC • {time_period.upper()}</div>
            <h1 class="serif">Keep building<br>in the <span class="accent">moonlight</span></h1>

            <div class="stat-grid" style="margin-top: 40px;">
                <div class="stat-card">
                    <div class="number">{stats['total_events']:,}</div>
                    <div class="text">Total events</div>
                </div>
                <div class="stat-card">
                    <div class="number">{stats['active_days']}</div>
                    <div class="text">Active days</div>
                </div>
                <div class="stat-card">
                    <div class="number">{stats['night_percentage']:.0f}%</div>
                    <div class="text">After 10 PM</div>
                </div>
                <div class="stat-card">
                    <div class="number">{ai_percentage:.0f}%</div>
                    <div class="text">AI usage</div>
                </div>
            </div>

            <div class="quote-block" style="margin-top: 40px;">
                <p class="quote-text">"Generated with <a href="https://github.com/vinaylp/wrapped-2026" target="_blank" style="color: var(--accent); text-decoration: none;">Wrapped 2026</a> • 100% local processing, zero network requests"</p>
            </div>
        </div>
        <button class="slide-save-btn" onclick="saveSlide(this.parentElement, 'wrapped_summary.png', this)">
            <svg class="save-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="18" height="18" rx="2"/>
                <circle cx="8.5" cy="8.5" r="1.5"/>
                <path d="M21 15l-5-5L5 21"/>
            </svg>
            Save
        </button>
        <div class="slide-watermark">v40.in</div>
        <p class="slide-attribution" style="position: absolute; bottom: 20px; left: 50%; transform: translateX(-50%); font-size: 12px; color: var(--muted); text-align: center; z-index: 101;">
            {datetime.now().strftime('%B %d, %Y')}<br>
            <span style="opacity: 0.6;">💚 Built by <a href="https://linkedin.com/in/ivinayc" target="_blank" style="color: var(--accent); text-decoration: none;">Vinay</a> • Founder, <a href="https://layerpath.com" target="_blank" style="color: var(--accent); text-decoration: none;">Layerpath</a></span>
        </p>
    </section>

    <script>
        {f'''// Custom cursor
        const cursor = document.getElementById('cursor');
        if (cursor && window.innerWidth >= 768) {{
            document.addEventListener('mousemove', (e) => {{
                cursor.style.left = e.clientX + 'px';
                cursor.style.top = e.clientY + 'px';
            }});

            document.querySelectorAll('a, button, .stat-card, .leader-row').forEach(el => {{
                el.addEventListener('mouseenter', () => cursor.classList.add('hover'));
                el.addEventListener('mouseleave', () => cursor.classList.remove('hover'));
            }});
        }}

        // Canvas effects''' if is_v40_theme else '// Canvas effects disabled for custom themes'}
        class StarfieldCanvas {{
            constructor(canvas) {{
                this.canvas = canvas;
                this.ctx = canvas.getContext('2d');
                this.stars = [];
                this.resize();
                this.init();
            }}

            resize() {{
                this.canvas.width = this.canvas.offsetWidth;
                this.canvas.height = this.canvas.offsetHeight;
            }}

            init() {{
                for (let i = 0; i < 100; i++) {{
                    this.stars.push({{
                        x: Math.random() * this.canvas.width,
                        y: Math.random() * this.canvas.height,
                        radius: Math.random() * 1.5,
                        speed: Math.random() * 0.5 + 0.1
                    }});
                }}
                this.animate();
            }}

            animate() {{
                this.ctx.fillStyle = 'rgba(5, 6, 8, 0.1)';
                this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

                this.stars.forEach(star => {{
                    star.y += star.speed;
                    if (star.y > this.canvas.height) {{
                        star.y = 0;
                        star.x = Math.random() * this.canvas.width;
                    }}

                    this.ctx.fillStyle = '#c3ff7b';
                    this.ctx.beginPath();
                    this.ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
                    this.ctx.fill();
                }});

                requestAnimationFrame(() => this.animate());
            }}
        }}

        class GridCanvas {{
            constructor(canvas) {{
                this.canvas = canvas;
                this.ctx = canvas.getContext('2d');
                this.resize();
                this.animate();
            }}

            resize() {{
                this.canvas.width = this.canvas.offsetWidth;
                this.canvas.height = this.canvas.offsetHeight;
            }}

            animate() {{
                this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
                this.ctx.strokeStyle = 'rgba(195, 255, 123, 0.1)';
                this.ctx.lineWidth = 1;

                const gridSize = 50;
                for (let x = 0; x < this.canvas.width; x += gridSize) {{
                    this.ctx.beginPath();
                    this.ctx.moveTo(x, 0);
                    this.ctx.lineTo(x, this.canvas.height);
                    this.ctx.stroke();
                }}

                for (let y = 0; y < this.canvas.height; y += gridSize) {{
                    this.ctx.beginPath();
                    this.ctx.moveTo(0, y);
                    this.ctx.lineTo(this.canvas.width, y);
                    this.ctx.stroke();
                }}

                requestAnimationFrame(() => this.animate());
            }}
        }}

        class RadarCanvas {{
            constructor(canvas) {{
                this.canvas = canvas;
                this.ctx = canvas.getContext('2d');
                this.angle = 0;
                this.resize();
                this.animate();
            }}

            resize() {{
                this.canvas.width = this.canvas.offsetWidth;
                this.canvas.height = this.canvas.offsetHeight;
            }}

            animate() {{
                const width = this.canvas.width;
                const height = this.canvas.height;
                const centerX = width * 0.8;
                const centerY = height * 0.2;
                const maxRadius = Math.min(width, height) * 0.6;

                this.ctx.fillStyle = 'rgba(5, 6, 8, 0.1)';
                this.ctx.fillRect(0, 0, width, height);

                this.ctx.strokeStyle = 'rgba(195, 255, 123, 0.2)';
                this.ctx.lineWidth = 1;
                for (let i = 1; i <= 4; i++) {{
                    this.ctx.beginPath();
                    this.ctx.arc(centerX, centerY, (maxRadius / 4) * i, 0, Math.PI * 2);
                    this.ctx.stroke();
                }}

                this.ctx.strokeStyle = 'rgba(195, 255, 123, 0.6)';
                this.ctx.lineWidth = 2;
                this.ctx.beginPath();
                this.ctx.moveTo(centerX, centerY);
                this.ctx.lineTo(
                    centerX + Math.cos(this.angle) * maxRadius,
                    centerY + Math.sin(this.angle) * maxRadius
                );
                this.ctx.stroke();

                this.angle += 0.02;
                requestAnimationFrame(() => this.animate());
            }}
        }}

        class WaveCanvas {{
            constructor(canvas) {{
                this.canvas = canvas;
                this.ctx = canvas.getContext('2d');
                this.time = 0;
                this.resize();
                this.animate();
            }}

            resize() {{
                this.canvas.width = this.canvas.offsetWidth;
                this.canvas.height = this.canvas.offsetHeight;
            }}

            animate() {{
                const width = this.canvas.width;
                const height = this.canvas.height;
                const centerY = height / 2;

                this.ctx.fillStyle = 'rgba(5, 6, 8, 0.1)';
                this.ctx.fillRect(0, 0, width, height);

                this.ctx.strokeStyle = '#c3ff7b';
                this.ctx.lineWidth = 2;
                this.ctx.beginPath();

                for (let x = 0; x < width; x++) {{
                    const progress = Math.max(0, (x / width) - 0.2) * 1.5;
                    const chaos = (1 - progress) * 50;
                    const y = centerY + Math.sin(x * 0.02 + this.time) * (20 + chaos);

                    if (x === 0) this.ctx.moveTo(x, y);
                    else this.ctx.lineTo(x, y);
                }}

                this.ctx.stroke();
                this.time += 0.05;
                requestAnimationFrame(() => this.animate());
            }}
        }}

        {f'''// Initialize canvases
        document.querySelectorAll('.slide').forEach(slide => {{
            const canvas = slide.querySelector('canvas');
            if (!canvas) return;

            const type = slide.dataset.canvas;
            switch(type) {{
                case 'starfield':
                    new StarfieldCanvas(canvas);
                    break;
                case 'grid':
                    new GridCanvas(canvas);
                    break;
                case 'radar':
                    new RadarCanvas(canvas);
                    break;
                case 'wave':
                    new WaveCanvas(canvas);
                    break;
            }}
        }});''' if is_v40_theme else ''}

        // Update slide indicators
        const slides = document.querySelectorAll('.slide');
        const dots = document.querySelectorAll('.dot');

        const observer = new IntersectionObserver((entries) => {{
            entries.forEach(entry => {{
                if (entry.isIntersecting) {{
                    const index = Array.from(slides).indexOf(entry.target);
                    // Update slide indicators
                    dots.forEach((dot, i) => {{
                        dot.classList.toggle('active', i === index);
                    }});
                    // Mark slide as active to trigger button animation
                    slides.forEach(s => s.classList.remove('active'));
                    entry.target.classList.add('active');
                }}
            }});
        }}, {{ threshold: 0.5 }});

        slides.forEach(slide => observer.observe(slide));

        // Animate numbers
        const animateValue = (element, start, end, duration) => {{
            let startTimestamp = null;
            const step = (timestamp) => {{
                if (!startTimestamp) startTimestamp = timestamp;
                const progress = Math.min((timestamp - startTimestamp) / duration, 1);
                const value = Math.floor(progress * (end - start) + start);
                element.textContent = value.toLocaleString();
                if (progress < 1) {{
                    window.requestAnimationFrame(step);
                }}
            }};
            window.requestAnimationFrame(step);
        }};

        const numberObserver = new IntersectionObserver((entries) => {{
            entries.forEach(entry => {{
                if (entry.isIntersecting && !entry.target.classList.contains('animated')) {{
                    entry.target.classList.add('animated');
                    const text = entry.target.textContent.trim();

                    if (text.includes('%')) {{
                        const num = parseInt(text.replace('%', ''));
                        if (!isNaN(num)) {{
                            animateValue(entry.target, 0, num, 1000);
                            setTimeout(() => {{
                                entry.target.textContent = num + '%';
                            }}, 1000);
                        }}
                    }} else {{
                        const cleanText = text.replace(/,/g, '').replace(/\\s/g, '');
                        const num = parseInt(cleanText);
                        if (!isNaN(num) && num < 1000000) {{
                            animateValue(entry.target, 0, num, 1500);
                        }}
                    }}
                }}
            }});
        }}, {{ threshold: 0.5 }});

        document.querySelectorAll('.big-number, .stat-card .number').forEach(el => {{
            numberObserver.observe(el);
        }});

        // Screenshot save function
        async function saveSlide(slideEl, filename, btn) {{
            btn.innerHTML = '⏳ Saving...';
            btn.disabled = true;

            // Show watermark for screenshot
            const watermark = slideEl.querySelector('.slide-watermark');
            if (watermark) watermark.style.display = 'block';

            // Hide the save button and attribution temporarily
            btn.style.visibility = 'hidden';
            const attribution = slideEl.querySelector('.slide-attribution');
            if (attribution) attribution.style.visibility = 'hidden';

            // Add capturing class to force all animations to complete
            slideEl.classList.add('capturing');

            // Wait for browser to apply styles
            await new Promise(r => setTimeout(r, 100));

            // Get computed background color
            const computedBg = getComputedStyle(slideEl).backgroundColor;
            const bgColor = computedBg && computedBg !== 'rgba(0, 0, 0, 0)' ? computedBg : '#050608';

            try {{
                const canvas = await html2canvas(slideEl, {{
                    backgroundColor: bgColor,
                    scale: 2,
                    logging: false,
                    useCORS: true,
                    width: slideEl.offsetWidth,
                    height: slideEl.offsetHeight
                }});

                // Crop to square (centered)
                const size = Math.min(canvas.width, canvas.height);
                const squareCanvas = document.createElement('canvas');
                squareCanvas.width = size;
                squareCanvas.height = size;
                const ctx = squareCanvas.getContext('2d');

                const srcX = (canvas.width - size) / 2;
                const srcY = (canvas.height - size) / 2;

                // Draw centered portion
                ctx.drawImage(canvas, srcX, srcY, size, size, 0, 0, size, size);

                // Download
                const link = document.createElement('a');
                link.download = filename;
                link.href = squareCanvas.toDataURL('image/png');
                link.click();

                btn.innerHTML = '✓ Saved!';
                setTimeout(() => {{
                    btn.innerHTML = '<svg class="save-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg> Save';
                    btn.disabled = false;
                    btn.style.visibility = 'visible';
                }}, 2000);
            }} catch (err) {{
                console.error('Screenshot failed:', err);
                btn.innerHTML = '✗ Failed';
                setTimeout(() => {{
                    btn.innerHTML = '<svg class="save-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg> Save';
                    btn.disabled = false;
                    btn.style.visibility = 'visible';
                }}, 2000);
            }} finally {{
                // Hide watermark
                if (watermark) watermark.style.display = 'none';
                // Restore attribution visibility
                if (attribution) attribution.style.visibility = 'visible';
                // Remove capturing class
                slideEl.classList.remove('capturing');
            }}
        }}
    </script>
</body>
</html>"""

    return html

def main():
    """Main execution flow"""
    print_header("WRAPPED 2026")
    print("Generate your Mac usage wrapped report.\n")
    print("💚 100% local processing • Your data never leaves your computer\n")

    # Parse command line arguments
    parser = argparse.ArgumentParser(description='Generate Mac usage wrapped report')
    parser.add_argument('--use-2025', action='store_true', help='Use 2025 data instead of 2026')
    parser.add_argument('--last-30-days', action='store_true', help='Analyze last 30 days')
    parser.add_argument('-o', '--output', help='Custom output filename')
    args = parser.parse_args()

    # Check permissions
    if not check_permissions():
        return 1

    # Get date range
    if args.use_2025:
        start_date = datetime(2025, 1, 1)
        end_date = datetime(2025, 12, 31)
        time_period = "2025"
    elif args.last_30_days:
        end_date = datetime.now()
        start_date = end_date - timedelta(days=30)
        time_period = "Last 30 Days"
    else:
        start_date, end_date, time_period = get_date_range()

    # Get analysis options
    options = get_analysis_options()

    # Get theme choice
    theme_choice = get_theme_choice()

    # Handle custom theme generation
    custom_theme = None
    if theme_choice['type'] == 'surprise':
        print_header("GENERATING THEME")
        print_info("Creating a wild card theme based on your preferences...")
        custom_theme = generate_wild_card_theme(theme_choice['preferences'])
        print_success(f"Theme generated: {custom_theme['name']}")
        print_info(f"Description: {custom_theme['description']}")

    # Collect data
    print_header("COLLECTING DATA")
    app_data, hourly_data, daily_data = get_app_usage_data(start_date, end_date)

    if not app_data:
        print_error("No data found for the selected time period.")
        print_info("Try selecting a different date range or enabling Screen Time.")
        return 1

    print_success(f"Found {len(app_data)} apps with usage data")

    # Analyze data
    print_header("ANALYZING")
    stats = analyze_data(app_data, hourly_data, daily_data)

    # Generate HTML
    print_header("GENERATING REPORT")
    html = generate_html(stats, time_period, theme=custom_theme)

    # Save output
    if args.output:
        output_file = args.output
    else:
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        output_file = f"wrapped_2026_{timestamp}.html"

    with open(output_file, 'w', encoding='utf-8') as f:
        f.write(html)

    print_success(f"Report generated: {output_file}")

    # Open in browser
    try:
        subprocess.run(['open', output_file])
        print_success("Opening in browser...")
    except:
        print_info(f"Open {output_file} in your browser to view your report")

    print_header("DONE")
    print(f"💚 Your Mac Wrapped is ready!")
    print(f"📁 File: {output_file}")
    print(f"🌙 Keep building in the moonlight\n")

    return 0

if __name__ == '__main__':
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print(f"\n\n{Colors.YELLOW}⚠ Cancelled by user{Colors.END}")
        sys.exit(1)
    except Exception as e:
        print_error(f"An error occurred: {str(e)}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
