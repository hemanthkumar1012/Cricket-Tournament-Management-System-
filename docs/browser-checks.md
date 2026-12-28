# Matchday browser checks

Run these commands from the repository root with Python 3.10 or later, Playwright for Python and Chromium installed. Use an isolated environment with the frontend dependencies installed.

```sh
npm --prefix frontend run portable
python frontend/scripts/check_matchday.py
```

The script opens the portable app offline in a fresh Chromium context for each width. It creates a practice cup, checks fixture filters, records a toss and deliveries, checks the chase and reviews the scorecard, points table and rankings. All changes stay in the disposable browser context.

Set `CHROMIUM_PATH` to use an existing Chromium executable. Set `SCREENSHOTS` to a local folder to inspect the rendered controls. The 844 × 390 viewport covers landscape and the 390 px check uses reduced motion. These checks simulate touch and keyboard input. They cannot confirm physical phone behaviour or server updates.

## Live scoring on an isolated local database

Start Spring on port 10000 with an empty disposable database and a test administrator. Allow the local origin `http://127.0.0.1:5173` and run Vite at that address using the repository proxy. Verify the proxy points to the isolated server. Set `ADMIN_USERNAME` and `TEST_ADMIN_PASSWORD` in the test shell only.

Run `CRICPULSE_DISPOSABLE=yes python frontend/scripts/check_live_scoring.py`. This creates two teams and six fixtures. Separate sessions check a stale toss, a boundary and an undo without reloading the spectator page. Retire the disposable instance after the check.
