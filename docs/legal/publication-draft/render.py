"""Render local review copies of the Tempo legal drafts; never publish them."""

from hashlib import sha256
from pathlib import Path
import re

from markdown_it import MarkdownIt


LEGAL = Path(__file__).resolve().parent.parent
OUTPUT = Path(__file__).resolve().parent
WEBSITE = Path(r"C:\Users\ZEY\Desktop\tempo (1)")
WARNING = (
    '<p role="note"><strong>UNAPPROVED REVIEW DRAFT. '
    'Do not publish. Effective date is unset.</strong></p>'
)


def render_page(name: str, source_name: str) -> None:
    source = LEGAL / source_name
    source_bytes = source.read_bytes()
    text = source_bytes.decode("utf-8")
    if "**Effective date:** To be set before publication" not in text:
        raise ValueError("Review renderer requires the unset effective-date placeholder")
    template = (WEBSITE / f"{name}.html").read_text(encoding="utf-8")
    if template.count("<main>") != 1 or template.count("</main>") != 1:
        raise ValueError(f"Unexpected main element in {name} template")
    html = MarkdownIt("commonmark", {"html": False}).enable("table").render(text)
    main = '<main><div class="page-wrap"><div class="policy-body">' + WARNING + html + "</div></div></main>"
    page = re.sub(r"<main>.*?</main>", lambda _: main, template, count=1, flags=re.S)
    output = OUTPUT / f"{name}.html"
    output.write_text(page, encoding="utf-8", newline="\n")
    if html not in output.read_text(encoding="utf-8"):
        raise ValueError(f"Rendered {name} text did not survive writing")
    print(f"{name}: source SHA-256 {sha256(source_bytes).hexdigest().upper()}")


if __name__ == "__main__":
    render_page("privacy", "privacy-policy.md")
    render_page("terms", "terms-of-service.md")
