"""Finds and starts the browsers the Python scripts and tests verify pages in, shared by verify.py, gif.py and the frame-check driver.

Chrome: CHROME_PATH, then Chrome or Chromium on PATH, then the macOS app, then the Windows install folders; a candidate
counts only when its file exists. Firefox and WebKit are Playwright's own builds (python -m playwright install firefox webkit).
"""
import os
import shutil
from pathlib import Path

BROWSERS = ('chrome', 'firefox', 'webkit')
PATH_NAMES = ('google-chrome', 'google-chrome-stable', 'chrome', 'chromium', 'chromium-browser')
MAC_APP = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
WINDOWS_RELATIVE = Path('Google/Chrome/Application/chrome.exe')


def windows_candidates():
    """Chrome's default install locations on Windows: the per-user folder, then the two Program Files folders.

    Returns:
        list of str: candidate paths; environment variables that are not set are skipped.
    """
    roots = [os.environ.get('LOCALAPPDATA'), os.environ.get('PROGRAMFILES'), os.environ.get('PROGRAMFILES(X86)')]
    return [str(Path(root) / WINDOWS_RELATIVE) for root in roots if root]


def launch(pw, name='chrome'):
    """Starts one browser engine for a Playwright session.

    Args:
        pw: the object yielded by sync_playwright().
        name: 'chrome' (the executable from chrome_path(), or Playwright's Chromium when none is found), 'firefox' or 'webkit'
            (Playwright's own builds, started with no arguments).

    Returns:
        the Playwright browser.

    Raises:
        ValueError: when name is not one of BROWSERS.
        Exception: whatever Playwright raises when the engine cannot start; the caller reports it.
    """
    if name == 'chrome':
        return pw.chromium.launch(executable_path=chrome_path(), args=['--no-sandbox'])
    if name == 'firefox':
        return pw.firefox.launch()
    if name == 'webkit':
        return pw.webkit.launch()
    raise ValueError(f'unknown browser {name!r}: choose from {", ".join(BROWSERS)}')


def chrome_path():
    """Returns the browser executable to launch.

    Returns:
        str or None: the first existing candidate, or None so Playwright starts its own Chromium.
    """
    candidates = [os.environ.get('CHROME_PATH'), *(shutil.which(name) for name in PATH_NAMES), MAC_APP, *windows_candidates()]
    return next((c for c in candidates if c and Path(c).is_file()), None)
