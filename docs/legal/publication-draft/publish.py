"""Write the approved legal pages into the website repo (owner approved 2026-11-13)."""
import re
from markdown_it import MarkdownIt
from render import LEGAL, WEBSITE

for name, src in [("privacy", "privacy-policy.md"), ("terms", "terms-of-service.md")]:
    text = (LEGAL / src).read_text(encoding="utf-8")
    assert "To be set before publication" not in text and not any(m in text for m in ("PRE-PUBLICATION", "OWNER REVIEW", "[PUBLISH")), src
    html = MarkdownIt("commonmark", {"html": False}).enable("table").render(text)
    target = WEBSITE / f"{name}.html"
    page = target.read_text(encoding="utf-8")
    main = '<main><div class="page-wrap"><div class="policy-body">' + html + "</div></div></main>"
    page = re.sub(r"<main>.*?</main>", lambda _: main, page, count=1, flags=re.S)
    target.write_text(page, encoding="utf-8", newline="\n")
    print(name, "written")
