import csv
import html
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright

OUT = Path("docs/screenshots")
page_errors = []
SITE = "http://127.0.0.1:5173"
PASSWORD = "12345678zZ"
DUE = (datetime.now(ZoneInfo('Europe/Moscow')).date() + timedelta(days=2)).isoformat()
OUT.mkdir(parents=True, exist_ok=True)


def shot(page, name):
    page.screenshot(path=str(OUT / (name + ".jpg")), type="jpeg", quality=78, full_page=True)
    print("Saved", name, flush=True)


def open_page(browser):
    context = browser.new_context(viewport={"width": 1366, "height": 850}, timezone_id="Europe/Moscow")
    page = context.new_page()
    page.set_default_timeout(12000)
    page.on("pageerror", lambda error: page_errors.append(str(error)))
    expect.set_options(timeout=12000)
    page.on("dialog", lambda dialog: dialog.accept())
    return page


def catalog(page):
    page.goto(SITE + "/")
    expect(page.locator("table.catalog")).to_be_visible()


def login(page, username):
    page.goto(SITE + "/login")
    page.locator('input[name="username"]').fill(username)
    page.locator('input[name="password"]').fill(PASSWORD)
    page.get_by_role("button", name="Войти", exact=True).click()
    expect(page.locator("table.catalog")).to_be_visible()
    expect(page.locator(".account strong")).to_have_text(username)


def logout(page):
    page.get_by_role("button", name="Выйти", exact=True).click()
    expect(page.locator(".account")).to_have_count(0)


def task(page, code):
    return page.locator("table.catalog tbody tr").filter(has=page.get_by_role("cell", name=code, exact=True))


def add(page, code):
    row = task(page, code)
    row.get_by_role("button", name="Добавить", exact=True).click()
    expect(row.locator(".quantity")).to_be_visible()
    return row


def draft(page):
    page.goto(SITE + "/draft")
    expect(page.locator("table")).to_be_visible()


def publish(page):
    page.locator('input[type="date"]').fill(DUE)
    page.get_by_role("button", name="Опубликовать план").click()


def plans(page, staff=False):
    page.goto(SITE + ("/admin" if staff else "/plans"))
    expect(page.locator("table tbody tr").first).to_be_visible()


def plan(page, number):
    return page.locator("table tbody tr").filter(has=page.get_by_role("cell", name=str(number), exact=True))


def source_data(page):
    with open("source_tasks.csv", encoding="utf-8-sig", newline="") as file:
        rows = list(csv.reader(file, delimiter=";"))
    # Display the actual CSV values, not a reconstruction of application state.
    body = "".join("<tr>" + "".join("<td>" + html.escape(v) + "</td>" for v in row) + "</tr>" for row in rows)
    page.set_content('<meta charset="utf-8"><style>body{font:13px Arial}table{border-collapse:collapse;table-layout:fixed;width:100%}td{border:1px solid #999;padding:5px;overflow-wrap:anywhere;vertical-align:top}tr:first-child{background:#e8edf2;font-weight:bold}</style><h2>source_tasks.csv</h2><table>' + body + '</table>')
    shot(page, "01-source-data")


def log_image(page, file, name, heading):
    content = (OUT / file).read_text(encoding="utf-8")
    page.set_content('<meta charset="utf-8"><style>body{font:15px monospace;margin:24px}pre{white-space:pre-wrap}</style><h2>' + html.escape(heading) + '</h2><pre>' + html.escape(content) + '</pre>')
    shot(page, name)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch()
    page = open_page(browser)
    source_data(page)
    log_image(page, "migrations.txt", "02-migrations", "manage.py migrate — фактический вывод")
    log_image(page, "database.txt", "03-database", "Таблицы SQLite и количество записей")
    log_image(page, "tests.txt", "04-tests", "manage.py test tasks — фактический вывод")
    catalog(page)
    shot(page, "05-catalog")
    page.get_by_role("searchbox").fill("Проверить сценарий")
    expect(page.locator("table.catalog tbody tr")).to_have_count(1)
    expect(task(page, "QA-03")).to_be_visible()
    shot(page, "06-search")
    page.get_by_role("searchbox").fill("")
    page.locator(".filters select").nth(0).select_option("Тестирование")
    expect(page.locator("table.catalog tbody tr")).to_have_count(2)
    shot(page, "07-filter")
    page.get_by_role("button", name="Сбросить").click()
    expect(page.locator("table.catalog tbody tr")).to_have_count(9)
    page.locator(".filters select").nth(2).select_option("-minutes")
    expect(page.locator("table.catalog tbody tr").first.locator("td").first).to_have_text("DES-02")
    shot(page, "08-sort")

    page.goto(SITE + "/register")
    page.locator('input[name="username"]').fill("practice-user")
    shot(page, "09-registration")
    page.locator('input[name="password1"]').fill("V3rify!Local-286")
    page.locator('input[name="password2"]').fill("V3rify!Local-286")
    page.get_by_role("button", name="Зарегистрироваться").click()
    try:
        expect(page.locator(".account strong")).to_have_text("practice-user")
    except AssertionError:
        shot(page, "registration-failure")
        print(page.locator("main").inner_text(), flush=True)
        raise
    logout(page)

    page.goto(SITE + "/login")
    page.locator('input[name="username"]').fill("alina")
    shot(page, "10-login")
    page.locator('input[name="password"]').fill("wrong-password")
    page.get_by_role("button", name="Войти", exact=True).click()
    expect(page.get_by_role("alert")).to_contain_text("Неверный логин или пароль")
    shot(page, "11-login-error")

    login(page, "alina")
    row = add(page, "OPS-08")
    row.locator(".quantity button").last.click()
    expect(row.locator(".quantity span")).to_have_text("2")
    draft(page)
    shot(page, "12-draft")

    other = open_page(browser)
    login(other, "ivan")
    row = add(other, "OPS-08")
    row.locator(".quantity button").last.click()
    expect(row.locator(".quantity span")).to_have_text("2")
    draft(other)
    publish(other)
    expect(other.get_by_role("status")).to_contain_text("опубликован")
    other.context.close()

    publish(page)
    expect(page.get_by_role("alert")).to_contain_text("Недостаточно назначений")
    shot(page, "13-capacity-error")
    page.get_by_role("button", name="Удалить", exact=True).click()
    expect(page.get_by_text("Черновик пуст.")).to_be_visible()
    shot(page, "14-deleted")

    catalog(page)
    add(page, "DEV-01")
    draft(page)
    publish(page)
    expect(page.get_by_role("status")).to_contain_text("опубликован")
    shot(page, "15-published")
    number = page.get_by_role("status").inner_text().split("№ ")[1].split()[0]
    plans(page)
    expect(plan(page, number)).to_be_visible()
    shot(page, "16-my-plans")
    plan(page, number).get_by_role("button", name="Открыть").click()
    expect(page.get_by_role("dialog")).to_be_visible()
    shot(page, "17-plan-details")
    page.get_by_role("button", name="Отменить план").click()
    expect(plan(page, number)).to_contain_text("Отменён")
    shot(page, "18-cancelled")
    logout(page)

    login(page, "manager")
    plans(page, True)
    shot(page, "19-manager-plans")
    plan(page, 2003).get_by_role("button", name="Открыть").click()
    dialog = page.get_by_role("dialog")
    expect(dialog.locator('select[name="user"]')).to_have_count(0)
    dialog.locator('select[name="status"]').select_option("В работе")
    shot(page, "20-manager-status")
    dialog.get_by_role("button", name="Сохранить").click()
    expect(plan(page, 2003)).to_contain_text("В работе")
    logout(page)

    login(page, "admin")
    page.get_by_role("button", name="Добавить задачу").click()
    dialog = page.get_by_role("dialog")
    dialog.locator('input[name="title"]').fill("Проверить отчёт о работе")
    dialog.locator('textarea[name="description"]').fill("Проверить результаты и замечания.")
    dialog.locator('input[name="code"]').fill("DOC-10")
    dialog.locator('select[name="team"]').select_option("Разработка")
    dialog.locator('select[name="category"]').select_option("Документация")
    dialog.locator('select[name="project"]').select_option("Веб-платформа")
    dialog.locator('input[name="available"]').fill("3")
    shot(page, "21-admin-create")
    dialog.get_by_role("button", name="Сохранить").click()
    expect(task(page, "DOC-10")).to_be_visible()
    task(page, "DOC-10").get_by_role("button", name="Изменить").click()
    dialog = page.get_by_role("dialog")
    dialog.locator('input[name="minutes"]').fill("55")
    shot(page, "22-admin-edit")
    dialog.get_by_role("button", name="Сохранить").click()
    expect(task(page, "DOC-10")).to_contain_text("55 мин")
    shot(page, "23-admin-catalog")

    plans(page, True)
    shot(page, "24-admin-plans")
    plan(page, 2005).get_by_role("button", name="Открыть").click()
    dialog = page.get_by_role("dialog")
    dialog.locator('select[name="user"]').select_option(label="ivan")
    shot(page, "25-admin-edit-plan")
    dialog.get_by_role("button", name="Сохранить").click()
    expect(plan(page, 2005)).to_contain_text("ivan")
    page.goto("http://127.0.0.1:8000/admin/tasks/tasktemplate/")
    expect(page.locator("#result_list")).to_be_visible()
    shot(page, "26-django-tasks")
    page.goto("http://127.0.0.1:8000/admin/tasks/plan/")
    expect(page.locator("#result_list")).to_be_visible()
    shot(page, "27-django-plans")
    page.goto("http://127.0.0.1:8000/api/tasks/")
    expect(page.get_by_text("DEV-01", exact=False).first).to_be_visible()
    shot(page, "28-api")

    page.set_viewport_size({"width": 390, "height": 844})
    catalog(page)
    table = page.locator("table.catalog")
    expect(table).to_be_visible()
    scrollable = table.evaluate("(element) => element.scrollWidth > element.parentElement.clientWidth")
    assert scrollable, "Каталог должен прокручиваться по горизонтали на узком экране"

    add_button = page.get_by_role("button", name="Добавить задачу")
    add_button.focus()
    page.keyboard.press("Enter")
    dialog = page.get_by_role("dialog")
    expect(dialog).to_be_visible()
    bounds = dialog.bounding_box()
    assert bounds and bounds["x"] >= 0 and bounds["x"] + bounds["width"] <= 390
    page.keyboard.press("Escape")
    expect(dialog).to_have_count(0)
    print("Mobile layout and keyboard navigation: OK", flush=True)

    browser.close()
    if page_errors:
        raise AssertionError("JavaScript errors:\\n" + "\\n".join(page_errors))
