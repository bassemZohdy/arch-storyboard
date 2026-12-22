"""Launches the headless browser for the Python-backed tests, using the same Chrome lookup as the scripts (scripts/browser.py).
Import it from a test source or from a script in tests/: `from page_browser import launch`."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
from browser import chrome_path


def launch(pw):
    """Starts Chromium for a Playwright session; with no Chrome found, Playwright starts its own.

    Args:
        pw: the object yielded by sync_playwright().

    Returns:
        the Playwright browser.

    Exits with status 3 (the tests then skip) when no browser can be started, after one line on stderr.
    """
    try:
        return pw.chromium.launch(executable_path=chrome_path(), args=['--no-sandbox'])
    except Exception as e:  # Playwright raises when no Chromium is installed or the given Chrome will not start
        print('page_browser: could not start Chrome: ' + str(e).splitlines()[0], file=sys.stderr)
        sys.exit(3)
