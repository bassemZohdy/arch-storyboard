"""Finds the Chrome or Chromium the Python scripts and tests launch, shared by verify.py, gif.py and the frame-check driver.

Order: CHROME_PATH, then Chrome or Chromium on PATH, then the macOS app, then the Windows install folders.
A candidate counts only when its file exists.
"""
import os
import shutil
from pathlib import Path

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


def chrome_path():
    """Returns the browser executable to launch.

    Returns:
        str or None: the first existing candidate, or None so Playwright starts its own Chromium.
    """
    candidates = [os.environ.get('CHROME_PATH'), *(shutil.which(name) for name in PATH_NAMES), MAC_APP, *windows_candidates()]
    return next((c for c in candidates if c and Path(c).is_file()), None)
