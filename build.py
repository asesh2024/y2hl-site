"""Build the Y2HL website from content/ into site/.

    pip install -r requirements.txt
    python build.py            # build once into site/
    python build.py --serve    # build, then preview at http://localhost:8000

Everything you edit lives in site.json, content/ and static/. Never edit site/: it is
deleted and regenerated on every build.
"""
import hashlib
import json
import os
import re
import shutil
import sys
from datetime import date, datetime, timezone
from email.utils import format_datetime
from html import escape
from html.parser import HTMLParser
from pathlib import Path

import markdown
from jinja2 import Environment, FileSystemLoader, select_autoescape

ROOT = Path(__file__).resolve().parent
CONTENT = ROOT / "content"
OUT = ROOT / "site"

SITE = json.loads((ROOT / "site.json").read_text(encoding="utf-8"))
# Set BASE_PATH (e.g. "/y2hl-site") when the site is served from a sub-folder, such as a
# GitHub Pages preview before the custom domain is connected. Empty for www.y2hl.in.
BASE_PATH = os.environ.get("BASE_PATH", "").rstrip("/")
env = Environment(loader=FileSystemLoader(ROOT / "templates"), autoescape=select_autoescape(["html"]))
env.globals.update(site=SITE, year=date.today().year)
# A short fingerprint of the CSS/JS, appended as ?v=… so browsers fetch them again whenever they change.
env.globals["asset_version"] = hashlib.sha1(b"".join(
    p.read_bytes() for p in sorted((ROOT / "static").rglob("*")) if p.suffix in (".css", ".js", ".py"))).hexdigest()[:8]

pages_built = []

# Words that stay in English when a reader translates a page. Translators read OOPS as "oh no!".
ENGLISH_TERMS = re.compile(r"\b(?:java ?\d+|java oops?|java|oops?|jdk ?\d+|y2hl orbit|y2hl)\b", re.I)


def keep_english(html):
    """Mark code and course terms in rendered HTML so that page translators leave them alone."""
    out, code = [], 0
    for part in re.split(r"(<[^>]+>)", str(html)):
        if re.match(r"</(pre|code)\b", part):
            code -= 1
        elif re.match(r"<(pre|code)\b", part):
            code += 1
            part = re.sub(r"^<(pre|code)", r'<\1 translate="no"', part)
        elif not code and not part.startswith("<"):
            part = ENGLISH_TERMS.sub(lambda m: f'<span translate="no">{m.group(0)}</span>', part)
        out.append(part)
    return "".join(out).replace("<strong>Run</strong>", '<strong translate="no">Run</strong>')   # the button's name


env.filters["keep_english"] = keep_english


def slugify(value, separator="-"):
    value = re.sub(r"[‐-―]", "-", value.lower())
    value = re.sub(r"[^\w\s-]", "", value)
    return re.sub(r"[\s_-]+", separator, value).strip(separator)


def read_page(path):
    """Return (meta, html, toc) for a Markdown file with JSON-valued front matter."""
    text = path.read_text(encoding="utf-8")
    meta = {}
    if text.startswith("---\n"):
        head, _, text = text[4:].partition("\n---\n")
        for line in head.splitlines():
            key, _, value = line.partition(":")
            meta[key.strip()] = json.loads(value.strip())
    md = markdown.Markdown(
        extensions=["tables", "fenced_code", "toc", "sane_lists", "attr_list", "md_in_html"],
        extension_configs={"toc": {"slugify": slugify, "toc_depth": "3"}},
    )
    html = md.convert(text)
    html = re.sub(r"<table>", '<div class="table-wrap"><table>', html).replace("</table>", "</table></div>")
    html = re.sub(r'<code class="language-text">', '<code class="language-plaintext">', html)
    toc = [c for t in md.toc_tokens for c in ([t] if t["level"] == 3 else t["children"]) if c["level"] == 3]
    return meta, html, [{"id": t["id"], "name": t["name"]} for t in toc]


def write(rel, template, **ctx):
    dest = OUT / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    url = "/" + rel.replace("index.html", "")
    html = env.get_template(template).render(url=url, **ctx)
    if BASE_PATH:
        html = re.sub(r'(href|src)="/(?!/)', rf'\1="{BASE_PATH}/', html)
    dest.write_text(html, encoding="utf-8")
    if not rel.startswith("404"):
        pages_built.append(url)


class SectionText(HTMLParser):
    """Splits a rendered page into plain-text sections at its headings, for the search index."""
    BLOCKS = {"p", "li", "ul", "ol", "tr", "td", "th", "div", "section", "figure", "figcaption", "blockquote", "pre",
              "br", "h1", "h4", "h5", "h6", "dt", "dd", "details", "summary", "article", "aside"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.sections = [{"id": "", "h": [], "text": []}]
        self.skipping = None     # the tag whose contents are left out: scripts, styles and diagram sources
        self.heading = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if self.skipping:
            return
        if tag in ("script", "style") or (tag == "code" and "language-dot" in (attrs.get("class") or "")):
            self.skipping = tag
        elif tag in ("h2", "h3") and attrs.get("id"):
            self.sections.append({"id": attrs["id"], "h": [], "text": []})
            self.heading = tag
        elif tag in self.BLOCKS:
            self.sections[-1]["text"].append(" ")

    def handle_endtag(self, tag):
        if tag == self.skipping:
            self.skipping = None
        elif tag == self.heading:
            self.heading = None
        elif tag in self.BLOCKS and not self.skipping:
            self.sections[-1]["text"].append(" ")

    def handle_data(self, data):
        if not self.skipping:
            self.sections[-1]["h" if self.heading else "text"].append(data)


def search_doc(where, title, url, description, html, keywords=""):
    """One page in the search index: [where, title, url, description, keywords, [[anchor, heading, text], ...]]."""
    parser = SectionText()
    parser.feed(html)
    clean = lambda parts: re.sub(r"\s+", " ", "".join(parts)).strip()
    sections = [[s["id"], clean(s["h"]), clean(s["text"])] for s in parser.sections]
    return [where, title, BASE_PATH + url, description, keywords, [s for s in sections if s[1] or s[2]]]


def write_search_index(courses, pages, posts):
    """Write static/search-index.json and return a fingerprint of it, so browsers fetch it again when it changes."""
    docs = []
    for course in courses:
        base, short = course["base"], course["short"]
        for p in course["pages"]:
            overview = p["slug"] == "overview"
            docs.append(search_doc(short, course["title"] if overview else p["meta"]["title"],
                                   base if overview else f"{base}{p['slug']}.html",
                                   course["summary"] if overview else p["meta"].get("description", ""), p["html"]))
        for w in course["weeks"]:
            docs.append(search_doc(short, f"{course['unit']} {w['num']}: {w['meta']['title']}", f"{base}{w['slug']}.html",
                                   w["meta"]["description"], w["html"], w["meta"].get("keywords", "")))
    for name, (meta, html, _) in pages.items():
        docs.append(search_doc("Site", meta["title"], f"/{name}/", meta.get("description", ""), html))
    for post in posts:
        docs.append(search_doc("Blog", post["meta"]["title"], post["url"], post["meta"]["description"], post["html"]))
    data = json.dumps(docs, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    (OUT / "static" / "search-index.json").write_bytes(data)
    return hashlib.sha1(data).hexdigest()[:8]


BLOG_SERIES = {
    "weekly-challenge": {"name": "Weekly challenge", "description": "One small coding puzzle you can solve right on the page."},
    "python-tips": {"name": "Python tips", "description": "Short, practical help with writing and fixing Python."},
    "ai-for-school": {"name": "AI for school students", "description": "How AI works, explained simply, with programs to try."},
    "careers": {"name": "Career guidance", "description": "Advice on projects, placements and interviews."},
}


def load_posts():
    """Blog posts from content/blog, newest first. A wrong series or date stops the build."""
    posts = []
    for path in sorted((CONTENT / "blog").glob("*.md")):
        meta, html, _ = read_page(path)
        if meta["series"] not in BLOG_SERIES:
            sys.exit(f"{path.name}: unknown series {meta['series']!r}")
        when = date.fromisoformat(meta["date"])
        posts.append({"slug": path.stem, "meta": meta, "html": html, "date": when, "date_text": f"{when.day} {when:%B %Y}",
                      "url": f"/blog/{path.stem}.html", "series": dict(BLOG_SERIES[meta["series"]], slug=meta["series"])})
    return sorted(posts, key=lambda p: (p["date"], p["slug"]), reverse=True)


def write_blog(posts):
    used = [dict(BLOG_SERIES[s], slug=s) for s in BLOG_SERIES if any(p["series"]["slug"] == s for p in posts)]
    write("blog/index.html", "blog_index.html", posts=posts, series=used, section="blog", page={
        "title": "Blog", "description": "Coding challenges, Python tips, career guidance and simple explanations of AI, for students."})
    for s in used:
        write(f"blog/{s['slug']}/index.html", "blog_index.html", posts=[p for p in posts if p["series"]["slug"] == s["slug"]],
              series=used, active=s, section="blog", page={"title": s["name"], "description": s["description"]})
    for i, post in enumerate(posts):
        write(f"blog/{post['slug']}.html", "blog_post.html", post=post, section="blog",
              newer=posts[i - 1] if i else None, older=posts[i + 1] if i + 1 < len(posts) else None,
              page={"title": post["meta"]["title"], "description": post["meta"]["description"]})
    base = SITE["url"].rstrip("/")
    items = "".join(
        f"<item><title>{escape(p['meta']['title'])}</title><link>{base}{p['url']}</link><guid>{base}{p['url']}</guid>"
        f"<description>{escape(p['meta']['description'])}</description><category>{escape(p['series']['name'])}</category>"
        f"<pubDate>{format_datetime(datetime(p['date'].year, p['date'].month, p['date'].day, tzinfo=timezone.utc))}</pubDate></item>\n"
        for p in posts)
    (OUT / "blog" / "feed.xml").write_text(
        f'<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>{escape(SITE["name"])} blog</title>'
        f'<link>{base}/blog/</link><description>Coding challenges, Python tips, career guidance and AI explained for students.</description>\n'
        f'{items}</channel></rss>\n', encoding="utf-8")


def load_quiz(path):
    """Load and check a quiz bank. Stops the build on any mistake, so a broken answer key never ships."""
    questions = json.loads(path.read_text(encoding="utf-8"))
    errors = []
    for i, q in enumerate(questions, 1):
        where = f"{path.name} question {i}"
        kind, options, answer = q.get("type", "single"), q.get("options", []), q.get("answer")
        if kind == "tf":
            options = q["options"] = ["True", "False"]
        if kind not in ("single", "multi", "tf", "nat"):
            errors.append(f"{where}: unknown type {kind!r}")
        if not q.get("q") or not q.get("explain"):
            errors.append(f"{where}: needs both 'q' and 'explain'")
        if kind == "nat":
            # GATE numerical-answer type: a number, marked within an optional tolerance.
            number = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
            if options or not number(answer) or not number(q.get("tolerance", 0)) or q.get("tolerance", 0) < 0:
                errors.append(f"{where}: 'nat' needs a numeric answer, no options, and a tolerance >= 0 if given")
            continue
        if len(options) < 2 or len(set(options)) != len(options):
            errors.append(f"{where}: needs at least 2 options, all different")
        answers = answer if isinstance(answer, list) else [answer]
        if kind != "multi" and isinstance(answer, list):
            errors.append(f"{where}: only 'multi' questions may have a list of answers")
        if not answers or any(not isinstance(a, int) or not 0 <= a < len(options) for a in answers):
            errors.append(f"{where}: answer {answer!r} is not a valid option index")
    if errors:
        sys.exit("Quiz errors:\n  " + "\n  ".join(errors))
    return questions


def quiz_json(questions):
    """Quiz data for a <script type="application/json"> block."""
    return json.dumps(questions, ensure_ascii=False).replace("</", "<\\/")


def faculty_data(course):
    """Course data for the faculty kit page: outcomes, topics with quiz sizes, and every question."""
    topics, questions = [], []
    for w in course["weeks"]:
        if "quiz" not in w:
            continue
        topics.append({"num": w["num"], "title": w["meta"]["title"], "co": w["meta"]["co"],
                       "keywords": w["meta"].get("keywords", ""), "total": len(w["quiz"])})
        for kind in ("quiz", "gate"):
            for q in w.get(kind, []):
                item = {"topic": w["num"], "co": w["meta"]["co"], "kind": kind, "q": q["q"],
                        "type": q.get("type", "single"), "answer": q["answer"], "explain": q.get("explain", "")}
                if item["type"] in ("single", "multi"):
                    item["options"] = q.get("options", [])
                questions.append(item)
    return {"course": course["title"], "short": course["short"], "pass_percent": course.get("pass_percent", 60),
            "outcomes": course["outcomes"], "outcome_levels": course.get("outcome_levels", {}),
            "topics": topics, "questions": questions}


def load_course(folder):
    course = json.loads((folder / "course.json").read_text(encoding="utf-8"))
    course["base"] = f"/courses/{folder.name}/"
    course["slug"] = folder.name
    # A course is split into numbered units: "Week" for AOOP, "Topic" for TOC.
    prefix = course.setdefault("unit_prefix", "week")
    course.setdefault("unit", "Week")
    course.setdefault("unit_plural", "weeks")
    course["pages"] = []
    for slug in course["guide_pages"]:
        meta, html, toc = read_page(folder / f"{slug}.md")
        course["pages"].append({"slug": slug, "meta": meta, "html": html, "toc": toc})
    course["weeks"] = []
    for path in sorted(folder.glob(f"{prefix}-*.md")):
        meta, html, toc = read_page(path)
        unit = {"slug": path.stem, "num": meta[prefix], "meta": meta, "html": html, "toc": toc}
        quiz = folder / "quizzes" / f"{path.stem}.json"
        if quiz.exists():
            unit["quiz"] = load_quiz(quiz)
        gate = folder / "quizzes" / f"{path.stem}-gate.json"
        if gate.exists():
            unit["gate"] = load_quiz(gate)
        course["weeks"].append(unit)
    # Flashcards: {"unit number": [[term, meaning], ...]}. A slip here stops the build.
    cards_path = folder / "flashcards.json"
    if cards_path.exists():
        cards = json.loads(cards_path.read_text(encoding="utf-8"))
        numbers = {str(w["num"]) for w in course["weeks"]}
        if set(cards) != numbers:
            sys.exit(f"{cards_path}: flashcards don't match the units: {sorted(set(cards) ^ numbers)}")
        for w in course["weeks"]:
            w["cards"] = cards[str(w["num"])]
            if any(len(c) != 2 or not all(c) for c in w["cards"]):
                sys.exit(f"{cards_path}: unit {w['num']} has a card without both a term and a meaning")
    course["has_quizzes"] = any("quiz" in w for w in course["weeks"])
    # CO tests draw from the quizzes of every published unit under that CO.
    course["tests"] = []
    for co, label in course["outcomes"].items():
        pool = [dict(q, topic=w["slug"]) for w in course["weeks"] if w["meta"]["co"] == co for q in w.get("quiz", [])]
        if pool and course.get("co_test_size"):
            course["tests"].append({"slug": f"{co.lower()}-test", "co": co, "label": label, "pool": pool,
                                    "size": min(course["co_test_size"], len(pool))})
    return course


def build():
    if OUT.exists():
        shutil.rmtree(OUT)
    shutil.copytree(ROOT / "static", OUT / "static")
    # Files in public/ are copied unchanged to the site root (e.g. Google verification files).
    shutil.copytree(ROOT / "public", OUT, dirs_exist_ok=True)

    courses = [load_course(p) for p in (CONTENT / "courses").iterdir() if (p / "course.json").exists()]
    courses.sort(key=lambda c: (c.get("order", 99), c["slug"]))
    pages = {name: read_page(CONTENT / f"{name}.md") for name in ("about", "research", "projects")}
    posts = load_posts()
    env.globals["search_version"] = write_search_index(courses, pages, posts)

    write_blog(posts)
    write("index.html", "home.html", courses=courses, posts=posts[:3], page={"title": SITE["name"], "description": SITE["description"]})

    for name, (meta, html, _) in pages.items():
        write(f"{name}/index.html", "page.html", page=meta, body=html, section=name)

    # Landing page for ads: a program to run straight away, then the courses. Not in the menu or search.
    try_meta, try_html, _ = read_page(CONTENT / "try.md")
    write("try/index.html", "try.html", page=try_meta, body=try_html, courses=courses, section="try")

    # Free practice companion for the book "Quantum Computing Made Clear" (linked from the book section).
    qc_meta, qc_html, _ = read_page(CONTENT / "qc-practice.md")
    write("books/qc-practice/index.html", "page.html", page=qc_meta, body=qc_html, section="books")

    # Java 25 notes, sent to viewers who comment JAVA25 on the reel. No Run buttons: the in-browser Java is older.
    java_meta, java_html, _ = read_page(CONTENT / "java25.md")
    write("java25/index.html", "page.html", page=java_meta, body=java_html, section="java25",
          quiz=json.loads((CONTENT / "java25-quiz.json").read_text(encoding="utf-8")))

    # Java OOP notes, sent to viewers who comment OOPS on the 10-minute OOP video.
    oops_meta, oops_html, _ = read_page(CONTENT / "oops.md")
    write("oops/index.html", "page.html", page=oops_meta, body=oops_html, section="oops")

    write("courses/index.html", "courses.html", courses=courses,
          page={"title": "Courses", "description": "Free, open course materials for students at any university."})

    for course in courses:
        root = course["base"].strip("/")
        overview = next(p for p in course["pages"] if p["slug"] == "overview")
        write(f"{root}/index.html", "course.html", course=course, page={
            "title": course["title"], "description": course["summary"]}, body=overview["html"], current="overview")
        for p in course["pages"]:
            if p["slug"] == "overview":
                continue
            write(f"{root}/{p['slug']}.html", "course_page.html", course=course, page=p["meta"],
                  body=p["html"], toc=p["toc"], current=p["slug"])
        weeks = course["weeks"]
        for i, w in enumerate(weeks):
            write(f"{root}/{w['slug']}.html", course.get("unit_template", "week.html"), course=course, week=w, page={
                "title": f"{course['unit']} {w['num']}: {w['meta']['title']}",
                "description": w["meta"]["description"]},
                prev=weeks[i - 1] if i else None, next=weeks[i + 1] if i + 1 < len(weeks) else None,
                current=w["slug"], quiz=quiz_json(w["quiz"]) if "quiz" in w else None,
                gate=quiz_json(w["gate"]) if "gate" in w else None)
        for t in course["tests"]:
            write(f"{root}/{t['slug']}.html", "quiz_test.html", course=course, test=t, quiz=quiz_json(t["pool"]),
                  current=t["slug"], page={"title": f"{t['co']} test: {t['label']}",
                                           "description": f"A {t['size']}-question test on {t['co']}, drawn at random from its topic quizzes."})
        if course["has_quizzes"]:
            marks = {"topics": [{"slug": w["slug"], "num": w["num"], "title": w["meta"]["title"], "co": w["meta"]["co"],
                                 "total": len(w["quiz"]), "gate_total": len(w.get("gate", []))} for w in weeks if "quiz" in w],
                     "tests": [{"slug": t["slug"], "co": t["co"], "total": t["size"]} for t in course["tests"]],
                     "outcomes": course["outcomes"], "course": course["title"]}
            write(f"{root}/marks.html", "marks.html", course=course, marks=quiz_json(marks), current="marks",
                  page={"title": f"My marks: {course['short']}",
                        "description": "Your quiz and CO test marks for this course, saved in this browser."})
        if course.get("faculty_kit") and course["has_quizzes"]:
            write(f"{root}/faculty.html", "faculty.html", course=course, data=quiz_json(faculty_data(course)),
                  current="faculty", page={"title": f"For teachers: {course['short']}",
                                           "description": f"Map {course['title']} to your own course outcomes and "
                                                          "work out CO attainment from your students' marks."})

    write("faculty/index.html", "faculty_index.html", courses=[c for c in courses if c.get("faculty_kit") and c["has_quizzes"]],
          page={"title": "For teachers", "description": "Free kits for teachers: map Y2HL courses to your own course "
                                                       "outcomes and work out CO attainment for your course file."})

    write("404.html", "404.html", page={"title": "Page not found", "description": ""})

    base = SITE["url"].rstrip("/")
    urls = "\n".join(f"  <url><loc>{base}{u}</loc></url>" for u in pages_built)
    (OUT / "sitemap.xml").write_text(
        f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}\n</urlset>\n',
        encoding="utf-8")
    (OUT / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {base}/sitemap.xml\n", encoding="utf-8")
    (OUT / "CNAME").write_text(SITE["domain"] + "\n", encoding="utf-8")
    (OUT / ".nojekyll").write_text("", encoding="utf-8")
    print(f"Built {len(pages_built)} pages into {OUT}")


def serve():
    import functools
    import http.server

    port = int(os.environ.get("PORT", 8000))
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(OUT))
    print(f"Preview: http://localhost:{port}/  (Ctrl+C to stop)")
    http.server.ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()


if __name__ == "__main__":
    build()
    if "--serve" in sys.argv:
        serve()
