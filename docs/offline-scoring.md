# Scoring without a network

From the frontend directory, run `npm ci` and `npm run portable`. Open `dist/CricPulse.html` in a browser. The file includes the fonts, scripts and styling. It starts with six sample sides and a chase in progress.

- Choose **Continue scoring** to try the sample chase. **Undo last ball** also works after a result.
- Choose **My tournament** for a separate local competition. Register two teams, add at least two players per side and create a fixture. Save the toss, choose both openers and the bowler, then start scoring. Use **Sample matches** to return to the examples.
- Keep the file in the same location and use the same browser profile. Local changes stay in browser storage. Moving the file, clearing site data or using private browsing may remove access to them. Use one scoring tab at a time. The file itself never stores your scores.
- Local changes do not sync to the shared tournament. When storage is unavailable, the app displays a temporary session notice.

## Hosted site

The hosted app checks the teams and matches endpoints before opening. If the server is unavailable or returns HTML, it offers the labelled practice experience. **Retry live** checks the server again. On a new empty server this also opens the live site for administrator sign-in. An active live session never switches to local writes after a save failure.

To test practice mode without disconnecting the server, open `/?practice=1`. Use `/?practice=mine#/teams` for the local competition. Practice mode makes no authenticated API calls.
