"""Run after npm run portable with Playwright for Python and Chromium installed."""

import os
import re
from datetime import date, timedelta
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

APP = (Path(__file__).resolve().parents[1] / "dist/CricPulse.html").as_uri()


def exercise(browser, width):
    page = browser.new_page(
        viewport={"width": width, "height": 390 if width == 844 else 850},
        has_touch=width < 1000,
        reduced_motion="reduce" if width == 390 else "no-preference",
        offline=True,
    )
    page.set_default_timeout(5000)
    page.on("dialog", lambda dialog: dialog.accept())
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def open_page(route):
        page.goto(APP + "#/" + route)

    def tap(control):
        if width < 1000:
            control.tap()
        else:
            control.click()

    def button(label):
        tap(page.get_by_role("button", name=label, exact=True))

    def check(name, selector):
        element = page.locator(selector).first
        element.wait_for()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, name)
        if folder := os.getenv("SCREENSHOTS"):
            element.screenshot(path=Path(folder) / f"{name}{width}.png")

    scheduled = (date.today() + timedelta(days=30)).isoformat() + "T09:00"
    open_page("cup")
    page.locator('.cup-fields input[name=name]').fill("College Shield")
    page.locator('.cup-fields input[name=venue]').fill("Campus Oval")
    page.locator('.cup-fields input[name=start]').fill(scheduled)
    for index in range(4):
        tap(page.locator(".cup-seeds button").nth(index))
    button("Preview draw")
    check("preview", ".cup-review")
    order = page.locator(".seed-order li span")
    first = order.first.inner_text()[3:]
    page.get_by_role("button", name="Move " + first + " down").press("Enter")
    expect(order.nth(1)).to_contain_text(first)
    expect(page.locator(".cup-review")).to_have_count(0)
    check("seeds", ".seed-order")
    button("Clear selection")
    expect(page.get_by_role("button", name="Preview draw")).to_be_disabled()
    for index in range(4):
        tap(page.locator(".cup-seeds button").nth(index))
    button("Preview draw")
    button("Create cup")
    page.get_by_text("College Shield", exact=True).first.wait_for()
    check("draw", ".cup-rounds")
    tap(page.get_by_role("link", name="Leading wicket-takers"))
    expect(page.get_by_label("Competition", exact=True)).to_have_value("cup:College Shield")
    expect(page.get_by_role("button", name="Wickets", exact=True)).to_have_attribute("aria-pressed", "true")
    page.go_back()
    button("Final")
    expect(page.locator(".cup-rounds article")).to_have_count(1)
    check("final", ".cup-rounds")
    tap(page.locator(".cup-rounds a").first)
    expect(page.locator(".cup-back")).to_contain_text("College Shield")
    page.go_back()
    expect(page.locator(".cup-rounds article")).to_have_count(1)
    button("All rounds")
    expect(page.locator(".cup-rounds article")).to_have_count(3)
    tap(page.locator(".cup-focus a").first)
    expect(page.locator(".cup-back")).to_contain_text("College Shield")
    button("Copy fixture")
    if page.locator(".print-innings textarea").count():
        expect(page.locator(".print-innings textarea")).to_have_value(re.compile("Campus Oval"))
    else:
        expect(page.locator(".print-innings")).to_contain_text("Copied.")
    button("Save match")
    tap(page.locator(".cup-back"))
    expect(page.locator(".cup-rounds article")).to_have_count(3)
    open_page("fixtures")
    button("Saved matches only")
    expect(page.locator(".fixture-card")).to_have_count(1)
    button("Include other fixtures")
    page.get_by_label("Fixture competition").select_option(label="College Shield")
    expect(page.locator(".fixture-card")).to_have_count(2)
    check("filters", ".directory-filters")
    button("Clear filters")
    page.get_by_label("Fixtures by team").select_option(label="Vizag Waves")
    page.get_by_label("Search fixtures").fill("#4")
    expect(page.locator(".fixture-card")).to_have_count(1)
    tap(page.locator('a[href="#/matches/4"]').first)
    page.locator(".score-main").wait_for()
    page.go_back()
    expect(page.get_by_label("Search fixtures")).to_have_value("#4")
    button("Clear filters")
    form = page.locator(".fixture-form")
    form.locator("select").nth(0).select_option(index=1)
    form.locator("select").nth(1).select_option(index=2)
    form.locator('input[type="datetime-local"]').fill(scheduled)
    page.locator(".board-warning").first.wait_for()
    check("fixture", ".fixture-form")
    expect(form.locator("button")).to_be_disabled()
    button("Upcoming")
    card = page.locator(".fixture-card").filter(has_text="Match #5").first
    tap(card.get_by_text("Change time or ground"))
    draft = card.locator(".change-slot")
    draft.get_by_label("Ground").fill("Campus Oval")
    draft.get_by_label("Match start").fill(scheduled)
    expect(draft.get_by_text("This slot clashes", exact=False)).to_be_visible()
    expect(draft.get_by_text("Save schedule")).to_be_disabled()
    check("reschedule", ".change-slot")
    later = (date.today() + timedelta(days=31)).isoformat()
    draft.get_by_label("Match start").fill(later + "T09:00")
    tap(draft.get_by_text("Save schedule"))
    expect(page.locator(".notice-success")).to_contain_text("Fixture #5")
    page.get_by_label("Fixtures by ground").select_option(label="Campus Oval")
    page.get_by_label("Match date").fill(later)
    expect(page.locator(".fixture-card")).to_have_count(1)
    button("Previous match day")
    expect(page.locator(".fixture-card")).to_have_count(2)
    button("Next match day")
    expect(page.locator(".fixture-card")).to_have_count(1)
    check("days", ".fixture-days")
    button("Clear filters")
    page.get_by_label("Fixtures by team").select_option("2")
    page.get_by_label("Fixtures against").select_option("5")
    check("pair", ".directory-filters")
    tap(page.get_by_text("Player rankings for this pairing"))
    expect(page.get_by_label("Filter by opponent")).to_have_value("5")

    open_page("scorer/5")
    button("Save toss →")
    button("Correct toss")
    button("Keep saved toss")
    setup = page.locator(".setup-fields select")
    for index, option in [(2, 1), (3, 2), (4, 1)]:
        setup.nth(index).select_option(index=option)
    button("Swap openers")
    check("setup", ".setup-panel")
    assert page.locator(".setup-check").bounding_box()["x"] >= page.locator(".setup-panel").bounding_box()["x"] + 14
    button("Start match →")
    expect(page.get_by_role("button", name="↶ Undo last ball")).to_be_disabled()
    button("Run keys 0–6 · Off")
    button("Lock scoring")
    page.keyboard.press("5")
    expect(page.get_by_role("button", name="5", exact=True)).to_be_disabled()
    button("Unlock scoring")
    page.keyboard.press("5")
    expect(page.locator(".scoring-topline")).to_contain_text("5/0")
    extras = page.get_by_label("Extra runs (including penalty)")
    extras.fill("0")
    expect(page.get_by_role("button", name="Wide", exact=True)).to_be_disabled()
    extras.fill("2")
    page.get_by_label("No-ball bat runs").select_option("5")
    expect(page.get_by_role("button", name="No-ball", exact=True)).to_be_disabled()
    expect(page.get_by_role("button", name="Wide", exact=True)).to_be_enabled()
    extras.fill("1")
    button("No-ball")
    expect(page.locator(".scoring-topline")).to_contain_text("11/0")
    check("controls", ".scoring-controls")
    button("↶ Undo last ball")
    expect(page.get_by_label("No-ball bat runs")).to_have_value("0")

    button("Wide")
    button("No-ball")
    button("Wicket")
    page.get_by_label("Dismissal type").select_option("RUN_OUT")
    button("Confirm wicket")
    expect(page.locator(".scoring-topline")).to_contain_text("7/1")
    open_page("matches/5")
    for label, outcome in [("Wides", "Wide"), ("No-balls", "No-ball"), ("Run-outs", "run out")]:
        button(label)
        expect(page.locator(".commentary-row")).to_have_count(1)
        expect(page.locator(".commentary-row")).to_contain_text(outcome)
    check("dismissal", ".highlight-filter")

    open_page("scorer/4")
    button("6")
    button("Wicket")
    page.get_by_label("Dismissal type").select_option("RUN_OUT")
    page.get_by_label("Runs completed before the run-out").fill("4")
    expect(page.get_by_role("button", name="Confirm wicket")).to_be_disabled()
    check("wicket", ".wicket-modal")
    button("Cancel")
    open_page("matches/4")
    expect(page.locator(".bowling-detail").first).to_contain_text("No-balls")
    page.get_by_label("Bowling figures").press("ArrowRight")
    check("bowling", ".bowling-table")
    page.locator(".comparison summary").press("Enter")
    expect(page.locator(".comparison tbody tr")).to_have_count(1)
    check("comparison", ".comparison")
    page.locator(".over-chart:not(.comparison) summary").press("Enter")
    button("Cumulative score")
    check("chart", ".over-chart:not(.comparison)")
    button("Review over 1")
    button("Next over")
    button("Sixes")
    expect(page.locator(".commentary-row")).to_have_count(1)
    check("review", ".highlight-filter")
    search = page.get_by_label("Search recent commentary").bounding_box()
    menu = page.get_by_label("Review deliveries by over").bounding_box()
    if search["y"] < menu["y"] - 10:
        assert abs(search["width"] - menu["width"]) < 2
    button("Previous over")
    button("All")
    page.get_by_label("Search recent commentary").fill("unmatched")
    button("No matching deliveries. Clear filters")
    page.locator(".table-scroll").first.press("ArrowRight")

    open_page("teams")
    search = page.get_by_label("Search squads")
    entry = page.locator(".squad-entry").first
    entry.locator("summary").press("Enter")
    field = entry.locator("textarea")
    draft = "Amulya | Bowler\n\nAmulya | Keeper"
    field.fill(draft)
    expect(entry).to_contain_text("Line 3")
    expect(entry.locator("button")).to_be_disabled()
    search.fill("no matching team")
    button("Clear filters")
    entry.locator("summary").press("Enter")
    expect(field).to_have_value(draft)
    field.fill("Amulya | Bowler\nAmulya | Batter")
    expect(entry).to_contain_text("Repeated names")
    check("squad", ".squad-entry")
    field.fill("Amulya | Bowler\nRachana | Wicket keeper")
    tap(entry.locator("button"))
    expect(entry).to_contain_text("Squad updated.")
    search.fill("Rachana")
    page.get_by_label("Player role filter").select_option("WICKET_KEEPER")
    expect(page.locator(".squad-list")).to_contain_text("Rachana")
    check("roster", ".team-panel")
    tap(page.locator(".team-rankings").first)
    expect(page.get_by_label("Filter by team")).to_have_value("1")

    open_page("standings")
    page.get_by_label("Only teams with a result").check()
    page.locator(".rate-check select").select_option(index=1)
    expect(page.locator(".rate-check")).to_contain_text("Conceded")
    check("table", ".rate-check")
    open_page("stats")
    button("Dot balls")
    page.locator(".player-stats summary").first.press("Enter")
    expect(page.locator(".rank-figures").first).to_contain_text("Econ")
    check("dots", ".player-stats")
    tap(page.locator(".player-stats details[open] a").first)
    page.locator(".score-main").wait_for()
    page.go_back()
    expect(page.get_by_role("button", name="Dot balls", exact=True)).to_have_attribute("aria-pressed", "true")
    page.get_by_label("Filter by team").select_option(index=1)
    team = page.get_by_label("Filter by team").input_value()
    expect(page.get_by_label("Filter by opponent").locator(f'option[value="{team}"]')).to_have_count(0)
    page.get_by_label("Search players").fill("unmatched")
    button("Clear filters")
    button("Boundaries")
    button("Wickets in an innings")
    button("Boundary runs")
    page.locator(".player-stats summary").first.press("Enter")
    check("stats", ".player-stats")
    page.get_by_label("Filter by opponent").select_option(index=1)
    button("Completed matches only")
    assert not errors, errors
    page.close()
    print(width, "passed")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        for size in (320, 390, 768, 844, 1366, 1920):
            exercise(browser, size)
        browser.close()
