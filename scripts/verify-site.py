"""Check links and assets in the assembled static site."""

import argparse
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit


class Document(HTMLParser):
    def __init__(self):
        super().__init__()
        self.anchors = set()
        self.references = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if attributes.get("id"):
            self.anchors.add(attributes["id"])
        if tag == "a" and attributes.get("name"):
            self.anchors.add(attributes["name"])

        for attribute in ("href", "src", "action", "poster"):
            value = attributes.get(attribute)
            if value:
                self.references.append((self.getpos()[0], value))


def verify_site(directory):
    files = {
        path.relative_to(directory).as_posix(): path
        for path in directory.rglob("*")
        if path.is_file()
    }
    missing = {"CNAME", "index.html", "playground/index.html"} - files.keys()
    if missing:
        raise SystemExit(f"Incomplete site at {directory}: missing {', '.join(sorted(missing))}")

    host = files["CNAME"].read_text(encoding="utf-8").strip()
    documents = {}
    for name, path in files.items():
        if path.suffix == ".html":
            document = Document()
            document.feed(path.read_text(encoding="utf-8"))
            document.close()
            documents[name] = document

    problems = []
    checked = 0
    for name, document in sorted(documents.items()):
        page_path = name.removesuffix("index.html") if Path(name).name == "index.html" else name
        page_url = f"https://{host}/{page_path}"
        for line, reference in document.references:
            url = urlsplit(urljoin(page_url, reference))
            if url.scheme not in ("http", "https") or url.netloc != host:
                continue
            checked += 1
            target = unquote(url.path).lstrip("/")
            if target not in files:
                target = f"{target.rstrip('/')}/index.html" if target else "index.html"
            if target not in files:
                problems.append(f"{name}:{line}: missing target for {reference!r}")
            elif url.fragment and target in documents:
                anchor = unquote(url.fragment)
                if anchor.lower() != "top" and anchor not in documents[target].anchors:
                    problems.append(f"{name}:{line}: missing anchor for {reference!r}")

    if problems:
        raise SystemExit("\n".join(problems))
    print(f"Verified {checked} local references across {len(documents)} HTML pages.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, nargs="?", default=Path(__file__).resolve().parents[1] / "_site")
    verify_site(parser.parse_args().directory)
