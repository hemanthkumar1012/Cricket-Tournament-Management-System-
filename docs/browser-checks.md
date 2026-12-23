# Matchday browser checks

Run these commands from the repository root with Python 3.10 or later, Playwright for Python and Chromium installed. Use an isolated environment with the frontend dependencies installed.

```sh
npm --prefix frontend run portable
python frontend/scripts/check_matchday.py
```

The script opens the portable app offline in a fresh Chromium context for each width. It creates a practice cup, checks fixture filters, records a toss and deliveries, checks the chase and reviews the scorecard, points table and rankings. All changes stay in the disposable browser context.

Set `CHROMIUM_PATH` to use an existing Chromium executable. Set `SCREENSHOTS` to a local folder to inspect the rendered controls. The 844 × 390 viewport covers landscape and the 390 px check uses reduced motion. These checks simulate touch and keyboard input. They cannot confirm physical phone behaviour or server updates.
