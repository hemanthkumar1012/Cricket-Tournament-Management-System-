"""Use only with an empty, disposable database and local Vite and Spring servers."""

import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = "http://127.0.0.1:5173"


def exercise(browser, client, login, teams, width):
    match = client.post("/api/matches", data={
        "team1Id": teams[0], "team2Id": teams[1], "oversPerInnings": 2, "venue": "Oval",
    }).json()
    path = "/matches/" + str(match["id"])
    booking = {"venue": "Oval", "scheduledAt": f"2030-03-{match['id']:02d}T10:00"}
    endpoint = "/api" + path + "/schedule?expected="
    moved = client.put(endpoint + str(match["nextSequence"]), data=booking).json()
    assert moved["oversPerInnings"] == 2
    revised = client.put(endpoint + str(moved["nextSequence"]), data={**booking, "oversPerInnings": 3}).json()
    assert revised["oversPerInnings"] == 3
    viewport = {"width": width, "height": 390 if width == 844 else 850}
    scorer = browser.new_page(viewport=viewport, has_touch=width < 1000)
    spectator = browser.new_page(viewport=viewport)
    prompts = []
    scorer.on("dialog", lambda dialog: (prompts.append(dialog.message), dialog.accept()))
    scorer.goto(ROOT + "/scorer/" + str(match["id"]))
    scorer.get_by_placeholder("Username").fill(login["username"])
    scorer.get_by_placeholder("Password").fill(login["password"])
    scorer.locator(".login-panel button").click()
    scorer.locator(".setup-panel").wait_for()

    def press(name):
        button = scorer.get_by_role("button", name=name, exact=True)
        if width < 1000:
            button.tap()
        else:
            button.click()

    client.post("/api" + path + "/toss?expected=" + str(revised["nextSequence"]), data={"winnerTeamId": teams[0], "decision": "BAT"})
    if width in (320, 1366):
        scorer.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        expect(scorer.get_by_role("button", name="Save toss →")).to_be_disabled()
    else:
        press("Save toss →")
    expect(scorer.get_by_role("alert")).to_contain_text("changed")
    if folder := os.getenv("SCREENSHOTS"):
        scorer.locator(".notice-error").screenshot(path=Path(folder) / f"conflict{width}.png")
    press("Refresh score")
    setup = scorer.locator(".setup-fields select")
    for index, option in [(2, 1), (3, 2), (4, 1)]:
        setup.nth(index).select_option(index=option)
    press("Start match →")
    scorer.locator(".scoring-controls").wait_for()
    if width in (390, 1366):
        spectator.add_init_script("window.EventSource = undefined")
    spectator.goto(ROOT + path)
    if width in (390, 1366):
        expect(spectator.locator(".match-status-stack")).to_contain_text("Checking every 5 seconds")
    score = spectator.locator(".score-main")
    expect(score).to_contain_text("0/0")
    note = scorer.get_by_label("Commentary (optional)")
    note.fill("x" * 240)
    expect(scorer.locator("#note-room")).to_contain_text("Character limit reached")
    note.fill("Through midwicket")
    expect(scorer.locator("#note-room")).to_be_empty()
    scorer.context.set_offline(True)
    expect(scorer.get_by_role("alert")).to_contain_text("Scoring is paused")
    expect(scorer.get_by_role("button", name="2", exact=True)).to_be_disabled()
    scorer.context.set_offline(False)
    expect(scorer.get_by_role("alert")).to_contain_text("Back online")
    press("Refresh score")
    expect(note).to_have_value("Through midwicket")
    scorer.route("**/balls?expected=*", lambda route: route.abort(), times=1)
    press("2")
    expect(scorer.get_by_role("alert")).to_contain_text("connection dropped")
    expect(scorer.get_by_role("button", name="2", exact=True)).to_be_disabled()
    press("Refresh score")
    press("2")
    expect(score).to_contain_text("2/0", timeout=8000)
    expect(scorer.locator(".delivery-summary").first).to_contain_text("In this stand · Anu 2 (1) · Raj 0 (0)")
    expect(spectator.locator(".stand-pair")).to_contain_text("Anu 2 (1) · Raj 0 (0) · Extras 0")
    expect(scorer.locator(".notice-success").first).to_contain_text("Recorded · 2 runs")
    expect(spectator.get_by_text("1s 0 · 2s 1 · 3s 0").first).to_be_visible()
    press("↶ Undo last ball")
    expect(score).to_contain_text("0/0", timeout=8000)
    press("4")
    expect(score).to_contain_text("4/0", timeout=8000)
    expect(scorer.locator(".batting-pair").first).to_contain_text("4s 1 · 6s 0 · SR 400.00")
    spectator.get_by_role("button", name="Current matchup").click()
    expect(spectator.locator(".matchup-summary")).to_contain_text("4 off the bat")
    expect(spectator.locator(".bowling-detail").first).to_contain_text("Boundary runs 4")
    press("↶ Undo last ball")
    expect(score).to_contain_text("0/0", timeout=8000)
    expect(spectator.locator(".matchup-summary")).to_have_count(0)
    press("Wicket")
    scorer.get_by_label("Dismissal type").select_option("HIT_WICKET")
    scorer.get_by_role("combobox", name="Delivery type for dismissal").select_option("WIDE")
    expect(scorer.locator(".dismissal-preview")).to_contain_text("No legal ball used")
    press("Confirm wicket")
    expect(score).to_contain_text("1/1", timeout=8000)
    expect(score).to_contain_text("0.0 overs")
    expect(spectator.locator(".bowling-detail").first).to_contain_text("Extras conceded 1")
    spectator.get_by_role("button", name="Review wicket 1").click()
    expect(spectator.locator(".commentary-row")).to_contain_text("hit wicket on a wide")
    expect(spectator.locator(".over-review")).to_contain_text("Extras 1")
    expect(spectator.locator(".over-review")).to_contain_text("Bowler conceded 1")
    press("↶ Undo last ball")
    expect(score).to_contain_text("0/0", timeout=8000)
    expect(spectator.locator(".selected-wicket")).to_have_count(0)

    press("Wicket")
    scorer.get_by_label("Dismissal type").select_option("RUN_OUT")
    scorer.get_by_label("Delivery type for dismissal").select_option("NO_BALL_EXTRAS")
    scorer.get_by_label("Runs completed before the run-out").fill("2")
    scorer.get_by_label("Batter who is out").select_option(label="Raj")
    press("Confirm wicket")
    expect(score).to_contain_text("3/1", timeout=8000)
    expect(score).to_contain_text("0.0 overs")
    expect(spectator.locator(".stand-pair")).to_contain_text("Anu 0 (0) · Raj 0 (0) · Extras 3")
    spectator.get_by_role("button", name="How stand 1 ended").click()
    expect(spectator.locator(".delivery-score")).to_contain_text("Score 3/1")
    expect(spectator.locator(".commentary-row")).to_contain_text("Raj run out on a no-ball")
    press("↶ Undo last ball")
    expect(score).to_contain_text("0/0", timeout=8000)
    expect(spectator.locator(".stand-pair")).to_have_count(0)

    for wicket in (1, 2):
        if wicket == 2:
            scorer.get_by_role("combobox", name="Striker", exact=True).select_option(label="Uma")
        press("Wicket")
        press("Confirm wicket")
        expect(score).to_contain_text(f"0/{wicket}", timeout=8000)
    expect(scorer.locator(".setup-panel")).to_contain_text("Set the chase")
    spectator.get_by_role("button", name="Review wicket 2").click()
    expect(spectator.locator(".commentary-row")).to_have_count(2)
    selected = spectator.locator(".commentary-row").filter(has_text="Selected wicket")
    expect(selected).to_contain_text("Uma bowled")
    spectator.get_by_role("button", name="Review wicket 1").click()
    expect(selected).to_contain_text("Anu bowled")
    press("Undo last ball")
    expect(score).to_contain_text("0/1", timeout=8000)
    assert "restores Uma" in prompts[-1]
    expect(scorer.locator(".scoring-controls")).to_be_visible()
    expect(spectator.locator(".commentary-row")).to_have_count(1)
    for page in (scorer, spectator):
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        page.close()
    print(width, "passed")


def check_rankings_retry(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 720})
    page.route("**/api/matches", lambda route: route.fulfill(status=503, json={}))
    page.goto(ROOT + "/stats?metric=wickets")
    expect(page.get_by_role("alert")).to_contain_text("Could not refresh the rankings")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.unroute("**/api/matches")
    page.get_by_role("button", name="Retry").press("Enter")
    expect(page.locator(".player-stats summary").first).to_be_visible()
    expect(page.get_by_role("button", name="Wickets", exact=True)).to_have_attribute("aria-pressed", "true")
    expect(page.get_by_role("alert")).to_have_count(0)
    page.close()


def run(playwright):
    if os.getenv("CRICPULSE_DISPOSABLE") != "yes":
        raise RuntimeError("Use a fresh, disposable local tournament for this check.")
    login = {"username": os.environ["ADMIN_USERNAME"], "password": os.environ["TEST_ADMIN_PASSWORD"]}
    public = playwright.request.new_context(base_url=ROOT, fail_on_status_code=True)
    if public.get("/api/teams").json() or public.get("/api/matches").json():
        raise RuntimeError("The test tournament must be empty.")
    token = public.post("/api/auth/login", data=login).json()["token"]
    public.dispose()
    client = playwright.request.new_context(base_url=ROOT, fail_on_status_code=True,
        extra_http_headers={"Authorization": "Bearer " + token})
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    table = browser.new_page(viewport={"width": 320, "height": 720})
    table.goto(ROOT + "/standings")
    expect(table.locator(".connection-pill")).to_contain_text("Live")
    teams = []
    for name in ("Kings", "Waves"):
        team = client.post("/api/teams", data={"name": name, "captain": "Anu"}).json()["id"]
        expect(table.locator(".mobile-points")).to_contain_text(name, timeout=8000)
        teams.append(team)
        players = [{"name": player, "role": "ALL_ROUNDER"} for player in ("Anu", "Raj", "Uma")]
        client.post(f"/api/teams/{team}/players/batch", data={"players": players})
    table.close()
    for width in (320, 390, 768, 844, 1366, 1920):
        exercise(browser, client, login, teams, width)
        check_rankings_retry(browser, width)
    browser.close()
    client.dispose()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        run(playwright)
