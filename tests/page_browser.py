"""Launches the headless browser for the Python-backed tests, using the same Chrome lookup as the scripts (scripts/browser.py).
Import it from a test source or from a script in tests/: `from page_browser import launch`."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
from browser import launch as launch_browser


ENGINE_API = {'chrome': 'chromium', 'firefox': 'firefox', 'webkit': 'webkit'}


def launch_engine(pw, name):
    """Starts the engine a check asks for (TASK-185): the scripts' own launch, unless VIEW3D_BROWSER_PATH names an executable.

    Args:
        pw: the object yielded by sync_playwright().
        name: 'chrome', 'firefox' or 'webkit'.

    Returns:
        the Playwright browser. An engine that cannot start raises, so the check fails rather than skips.
    """
    import os
    path = os.environ.get('VIEW3D_BROWSER_PATH')
    if not path:
        return launch_browser(pw, name)
    return getattr(pw, ENGINE_API[name]).launch(executable_path=path, args=['--no-sandbox'] if name == 'chrome' else [])


def launch(pw):
    """Starts Chromium for a Playwright session; with no Chrome found, Playwright starts its own.

    Args:
        pw: the object yielded by sync_playwright().

    Returns:
        the Playwright browser.

    Exits with status 3 (the tests then skip) when no browser can be started, after one line on stderr.
    """
    try:
        return launch_browser(pw, 'chrome')
    except Exception as e:  # Playwright raises when no Chromium is installed or the given Chrome will not start
        print('page_browser: could not start Chrome: ' + str(e).splitlines()[0], file=sys.stderr)
        sys.exit(3)
