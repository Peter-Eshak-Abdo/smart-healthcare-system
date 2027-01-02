"""Builds the graduation book from scripts/docs/book/*.md and the generated facts and pictures.

    python scripts/generate_docs.py            # docs/Smart-Healthcare-System-Documentation.docx
    powershell -File scripts/docs/to-pdf.ps1   # fills the tables of contents in Word and writes the PDF

Needs: pip install python-docx pillow. The pictures come from scripts/docs/render-diagrams.mjs, render-code.mjs
and the Playwright specs (E2E_SHOTS); the facts from scripts/docs/collect.mts and samples.mts.

Text format: # ## ### headings, blank line between paragraphs, "- " and "1. " lists, **bold**, `code`, | tables |, ``` blocks and
    ![id](path) Caption               a picture (add {land} for a landscape page, {h=5} for the height in inches)
    [[phones: a, b, c]] Caption       up to four phone pictures beside each other
    [[code: id]]                      a code picture with its title and explanation
    [[auto: name]] Caption            a table made by a function named t_<name>
    [[json: name]]                    a recorded request and its answer
    [[table: id | 1.2,3,2]] Caption   the caption and column widths (inches) of the table that follows
    {fig:id} {tab:id}                 the number of that figure or table
"""
import json
import re
import sys
from pathlib import Path

from docx import Document
from docx.enum.section import WD_ORIENT, WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Emu, Inches, Pt, RGBColor
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts" / "docs"))
import autotables  # noqa: E402

ASSETS = ROOT / "docs" / "assets"
BOOK = ROOT / "scripts" / "docs" / "book"
OUT = ROOT / "docs" / "Smart-Healthcare-System-Documentation.docx"
CACHE = ROOT / "scripts" / "docs" / ".cache"
NAVY, GREY = RGBColor(0x1E, 0x3A, 0x8A), RGBColor(0x47, 0x55, 0x69)
LATIN, ARABIC, MONO = "Times New Roman", "Amiri", "Consolas"
WIDTH, HEIGHT = 6.3, 8.3  # inches a picture may use on a portrait page
TEAM = [  # Arabic name, English name, student ID; the order is the one the team chose
    ("مريم ابراهيم فاروق عاشور", "Mariam Ibrahim Farouk Ashour", "232000448"),
    ("مريم السيد عبدربه", "Mariam El-Sayed Abd Rabbo", "232000079"),
    ("دارين شادي حسين", "Dareen Shady Hussein", "232000225"),
    ("بيتر اسحاق عبده جبره", "Peter Eshak Abdo Gabra", "232000203"),
    ("جون خليل توفيق خليل", "John Khalil Tawfik Khalil", "232000215"),
    ("بيتر عماد ارمانيوس محارب", "Peter Emad Armanious Mohareb", "232000205"),
    ("ماهر روماني حلمي فرحان", "Maher Romany Helmy Farhan", "232000375"),
    ("محمد ساجد حامد عبدالسلام", "Mohamed Saged Hamed Abdelsalam", "232000400"),
]
AR = re.compile(r"([\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF][\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF\s،؛؟«»]*)")
LATIN_WORD = re.compile(r"([A-Za-z0-9][A-Za-z0-9./+-]*[A-Za-z0-9]|[A-Za-z0-9])")
TOKEN = re.compile(r"(\*\*.+?\*\*|`[^`]+`)")
SNIPPETS = {s["id"]: s for s in json.loads((ROOT / "scripts/docs/snippets.json").read_text("utf8"))}


def el(tag, **attrs):
    e = OxmlElement(tag)
    for k, v in attrs.items():
        e.set(qn("w:" + k), str(v))
    return e


def field(par, code, shown="", dirty=False):
    """A Word field, for example a page number or a table of contents."""
    for kind, text in (("begin", None), (None, code), ("separate", None), ("text", shown), ("end", None)):
        run = par.add_run()
        if kind == "text":
            run.text = text
        elif kind is None:
            it = el("w:instrText")
            it.set(qn("xml:space"), "preserve")
            it.text = f" {text} "
            run._r.append(it)
        else:
            fc = el("w:fldChar", fldCharType=kind)
            if dirty and kind == "begin":
                fc.set(qn("w:dirty"), "true")
            run._r.append(fc)
    return par


def fonts(run, latin=LATIN, arabic=ARABIC, size=None, bold=None, color=None, rtl=False):
    rpr = run._r.get_or_add_rPr()
    rf = rpr.find(qn("w:rFonts"))
    if rf is None:
        rf = el("w:rFonts")
        rpr.insert(0, rf)
    for k, v in (("ascii", latin), ("hAnsi", latin), ("cs", arabic)):
        rf.set(qn("w:" + k), v)
    if size:
        run.font.size = Pt(size)
        rpr.append(el("w:szCs", val=int(size * 2)))
    if bold is not None:
        run.font.bold = bold
        if bold:
            rpr.append(el("w:bCs"))
    if color is not None:
        run.font.color.rgb = color
    if rtl:
        rpr.append(el("w:rtl"))
        rpr.append(el("w:lang", bidi="ar-EG"))


def write(par, text, size=None, bold=None, color=None, rtl=False, mono=False):
    """Adds text with **bold** and `code`; Arabic words get their own right-to-left runs, so letters join."""
    for part in TOKEN.split(text):
        if not part:
            continue
        b, latin, s = bold, (MONO if mono else LATIN), size
        if part.startswith("**") and part.endswith("**") and len(part) > 4:
            part, b = part[2:-2], True
        elif part.startswith("`") and part.endswith("`") and len(part) > 2:
            part, latin = part[1:-1], MONO
            s = (size or 12) - 1.5
        if rtl:
            # In an Arabic sentence brackets, full stops and spaces are Arabic too; only Latin words and numbers are not.
            for i, piece in enumerate(LATIN_WORD.split(part)):
                if piece:
                    fonts(par.add_run(piece.replace("-", "\u2011") if i % 2 else piece), latin, size=s, bold=b, color=color, rtl=not i % 2)
            continue
        for i, piece in enumerate(AR.split(part)):
            if piece:
                # Spaces at the end of an Arabic piece belong to the sentence around it.
                core, tail = (piece.rstrip(), piece[len(piece.rstrip()):]) if i % 2 and not rtl else (piece, "")
                fonts(par.add_run(core), latin, size=s, bold=b, color=color, rtl=bool(i % 2))
                if tail:
                    fonts(par.add_run(tail), latin, size=s, bold=b)
    return par


def compact(value, indent=0, width=100):
    """JSON lines in which everything that fits on one line stays on one line."""
    pad, one = "  " * indent, json.dumps(value, ensure_ascii=False)
    if len(one) + len(pad) <= width or not isinstance(value, (dict, list)) or not value:
        return [pad + one]
    items = list(value.items()) if isinstance(value, dict) else [(None, v) for v in value]
    out = [pad + ("{" if isinstance(value, dict) else "[")]
    for k, (name, v) in enumerate(items):
        lines = compact(v, indent + 1, width - (len(name) + 4 if name else 0))
        if name:
            lines[0] = "  " * (indent + 1) + json.dumps(name) + ": " + lines[0].lstrip()
        lines[-1] += "," if k < len(items) - 1 else ""
        out += lines
    return [*out, pad + ("}" if isinstance(value, dict) else "]")]


def bidi(par, align="start"):
    ppr = par._p.get_or_add_pPr()
    ppr.append(el("w:bidi"))
    if align:
        jc = ppr.find(qn("w:jc"))
        if jc is not None:
            ppr.remove(jc)
        ppr.append(el("w:jc", val=align))
    return par


def shade(cell, fill):
    tcpr = cell._tc.get_or_add_tcPr()
    for old in tcpr.findall(qn("w:shd")):
        tcpr.remove(old)
    tcpr.append(el("w:shd", val="clear", color="auto", fill=fill))


class Book:
    def __init__(self, numbers):
        self.d = Document()
        self.numbers, self.found = numbers, {}
        self.count = {"Figure": 0, "Table": 0}
        self.missing = []
        self.pending = None
        self.styles()

    # ---- look -------------------------------------------------------------------------------
    def styles(self):
        st = self.d.styles
        n = st["Normal"]
        n.font.name, n.font.size = LATIN, Pt(12)
        rf = n.element.get_or_add_rPr().find(qn("w:rFonts"))
        rf.set(qn("w:cs"), ARABIC)
        rf.set(qn("w:eastAsia"), LATIN)
        n.paragraph_format.space_after, n.paragraph_format.line_spacing = Pt(6), 1.2
        for name, size, before, after in (("Heading 1", 22, 0, 16), ("Heading 2", 16, 18, 8), ("Heading 3", 13, 12, 6)):
            s = st[name]
            s.font.name, s.font.size, s.font.bold, s.font.italic, s.font.color.rgb = LATIN, Pt(size), True, False, NAVY
            r = s.element.get_or_add_rPr().find(qn("w:rFonts"))
            for k in list(r.attrib):
                if "Theme" in k or "theme" in k:
                    del r.attrib[k]
            for k in ("ascii", "hAnsi", "eastAsia"):
                r.set(qn("w:" + k), LATIN)
            r.set(qn("w:cs"), ARABIC)
            s.paragraph_format.space_before, s.paragraph_format.space_after = Pt(before), Pt(after)
            s.paragraph_format.keep_with_next, s.paragraph_format.line_spacing = True, 1.15
        st["Heading 1"].paragraph_format.page_break_before = True
        c = st["Caption"]
        c.font.name, c.font.size, c.font.bold, c.font.italic, c.font.color.rgb = LATIN, Pt(10.5), True, False, GREY
        c.paragraph_format.alignment, c.paragraph_format.space_after, c.paragraph_format.line_spacing = WD_ALIGN_PARAGRAPH.CENTER, Pt(12), 1.1
        for name in ("List Bullet", "List Number"):
            st[name].paragraph_format.space_after, st[name].paragraph_format.line_spacing = Pt(3), 1.2
        from docx.enum.style import WD_STYLE_TYPE
        for name, left, bold in (("toc 1", 0, True), ("toc 2", 0.2, False), ("toc 3", 0.45, False), ("table of figures", 0, False)):
            t = st.add_style(name, WD_STYLE_TYPE.PARAGRAPH, builtin=True)  # Word's own names, else it makes a second style
            t.base_style, t.font.size, t.font.bold = n, Pt(9 if name == "toc 3" else 9.5), bold
            t.paragraph_format.space_after, t.paragraph_format.line_spacing = Pt(0), 1.0
            t.paragraph_format.left_indent = Inches(left)
            t.paragraph_format.tab_stops.add_tab_stop(Inches(WIDTH), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
        settings = self.d.settings.element
        settings.append(el("w:updateFields", val="true"))

    def page(self, section, landscape=False):
        w, h = (Inches(11.69), Inches(8.27)) if landscape else (Inches(8.27), Inches(11.69))
        section.orientation = WD_ORIENT.LANDSCAPE if landscape else WD_ORIENT.PORTRAIT
        section.page_width, section.page_height = w, h
        section.left_margin, section.right_margin = Inches(1.05), Inches(0.92)
        section.top_margin, section.bottom_margin = Inches(1.0), Inches(0.9)

    def numbering(self, section, fmt, start=None):
        pg = section._sectPr.find(qn("w:pgNumType"))
        if pg is None:
            pg = el("w:pgNumType")
            section._sectPr.append(pg)
        for k in list(pg.attrib):
            del pg.attrib[k]
        pg.set(qn("w:fmt"), fmt)
        if start is not None:
            pg.set(qn("w:start"), str(start))

    def running(self, section, chapter=True):
        section.header.is_linked_to_previous = section.footer.is_linked_to_previous = False
        p = section.header.paragraphs[0]
        p.paragraph_format.tab_stops.clear_all()
        p.paragraph_format.tab_stops.add_tab_stop(section.page_width - section.left_margin - section.right_margin, WD_TAB_ALIGNMENT.RIGHT)
        write(p, "Smart Healthcare System\t", size=9.5, color=GREY)
        if chapter:
            field(p, 'STYLEREF "Heading 1"')
            for r in p.runs[-5:]:
                r.font.size, r.font.color.rgb = Pt(9.5), GREY
        p._p.get_or_add_pPr().append(self.line("bottom"))
        f = section.footer.paragraphs[0]
        f.alignment = WD_ALIGN_PARAGRAPH.CENTER
        field(f, "PAGE")

    @staticmethod
    def line(side):
        b = el("w:pBdr")
        b.append(el("w:" + side, val="single", sz=6, space=4, color="94A3B8"))
        return b

    # ---- blocks -----------------------------------------------------------------------------
    def refs(self, text):
        def number(m):
            key = f"{m[1]}:{m[2]}"
            if key not in self.numbers and self.numbers:
                self.missing.append(key)
            return f"{'Figure' if m[1] == 'fig' else 'Table'} {self.numbers.get(key, '?')}"
        return re.sub(r"\{(fig|tab):([\w-]+)\}", number, text)

    def par(self, text, style=None, align=WD_ALIGN_PARAGRAPH.JUSTIFY, **kw):
        p = self.d.add_paragraph(style=style)
        if align is not None and not style:
            p.alignment = align
        return write(p, self.refs(text), **kw)

    def caption(self, kind, ident, text, keep=False, cell=None):
        self.count[kind] += 1
        self.found[f"{'fig' if kind == 'Figure' else 'tab'}:{ident}"] = self.count[kind]
        p = (cell or self.d).add_paragraph(style="Caption")
        p.paragraph_format.keep_with_next = keep
        p.add_run(f"{kind} ")
        field(p, f"SEQ {kind} \\* ARABIC", str(self.count[kind]))
        write(p, ": " + self.refs(text), size=10.5)

    def picture(self, path):
        """Pictures are reduced to at most 2,000 pixels and 256 colours, which keeps text sharp and the file small."""
        src = ASSETS / path
        if not src.exists():
            self.missing.append(path)
            return None
        CACHE.mkdir(exist_ok=True)
        dst = CACHE / path.replace("/", "_")
        if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
            im = Image.open(src).convert("RGB")
            limit = 1500 if im.height > im.width * 1.6 and "screenshots" in path else 2600
            if max(im.size) > limit:
                k = limit / max(im.size)
                im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
            im.quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(dst, optimize=True)
        return dst

    def place(self, par, path, w, h, alt):
        file = self.picture(path)
        if not file:
            write(par, f"[missing picture: {path}]", bold=True)
            return
        with Image.open(file) as im:
            k = min(w / im.width, h / im.height)
            shape = par.add_run().add_picture(str(file), width=Inches(im.width * k))
        shape._inline.docPr.set("descr", alt)

    def figure(self, ident, path, text, opts):
        land = "land" in opts
        h = float(m[1]) if (m := re.search(r"h=([\d.]+)", opts)) else (5.4 if land else 6.5)
        w = float(m[1]) if (m := re.search(r"w=([\d.]+)", opts)) else (9.6 if land else WIDTH)
        if land:
            self.section(True)
        p = self.d.add_paragraph()
        p.alignment, p.paragraph_format.keep_with_next, p.paragraph_format.line_spacing = WD_ALIGN_PARAGRAPH.CENTER, True, 1.0
        p.paragraph_format.space_after = Pt(4)
        self.place(p, path, w, h, text)
        self.caption("Figure", ident, text)
        if land:
            self.section(False)

    def section(self, landscape):
        s = self.d.add_section(WD_SECTION.NEW_PAGE)
        self.page(s, landscape)
        pg = s._sectPr.find(qn("w:pgNumType"))
        if pg is not None and pg.get(qn("w:start")):
            del pg.attrib[qn("w:start")]
        self.running(s)

    def phones(self, names, text):
        ident = names[0]
        t = self.d.add_table(rows=1, cols=len(names))
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        for cell, n in zip(t.rows[0].cells, names):
            p = cell.paragraphs[0]
            p.alignment, p.paragraph_format.keep_with_next, p.paragraph_format.line_spacing = WD_ALIGN_PARAGRAPH.CENTER, True, 1.0
            self.place(p, f"screenshots/{n}.png", WIDTH / len(names) - 0.15, 3.7 if len(names) > 1 else 2.8, text)
        self.caption("Figure", ident, text)

    def pair(self, two):
        """Two screen pictures beside each other, each with its own number."""
        t = self.d.add_table(rows=1, cols=2)
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        no_split = t.rows[0]._tr.get_or_add_trPr()
        no_split.append(el("w:cantSplit"))
        for cell, m in zip(t.rows[0].cells, two):
            p = cell.paragraphs[0]
            p.alignment, p.paragraph_format.keep_with_next, p.paragraph_format.line_spacing = WD_ALIGN_PARAGRAPH.CENTER, True, 1.0
            p.paragraph_format.space_after = Pt(3)
            self.place(p, m[2], WIDTH / 2 - 0.12, 2.3, m[4])
            self.caption("Figure", m[1], m[4], cell=cell)

    def table(self, rows, ident, text, widths=None, size=9.5, mono_first=False):
        self.caption("Table", ident, text, keep=True)
        cols = len(rows[0])
        t = self.d.add_table(rows=0, cols=cols)
        t.style, t.alignment, t.autofit = "Table Grid", WD_TABLE_ALIGNMENT.CENTER, False
        if not widths:
            longest = [max(max((len(w) for w in str(r[c]).split()), default=1) * 0.085 + 0.2, min(len(str(r[c])), 60) * 0.05) for c in range(cols) for r in [max(rows, key=lambda x, c=c: len(str(x[c])))]]
            widths = [x * WIDTH / sum(longest) for x in longest]
        k = WIDTH / sum(widths)
        widths = [w * k for w in widths]
        borders = el("w:tblBorders")
        for side in ("top", "left", "bottom", "right", "insideH", "insideV"):
            borders.append(el("w:" + side, val="single", sz=4, space=0, color="CBD5E1"))
        t._tbl.tblPr.append(borders)
        grid = t._tbl.tblGrid
        for g, w in zip(grid.findall(qn("w:gridCol")), widths):
            g.set(qn("w:w"), str(int(w * 1440)))
        for i, r in enumerate(rows):
            row = t.add_row()
            trpr = row._tr.get_or_add_trPr()
            trpr.append(el("w:cantSplit"))
            if i == 0:
                trpr.append(el("w:tblHeader"))
            for c, (cell, value) in enumerate(zip(row.cells, r)):
                cell.width = Inches(widths[c])
                p = cell.paragraphs[0]
                p.paragraph_format.space_after, p.paragraph_format.line_spacing = Pt(2), 1.05
                p.paragraph_format.space_before = Pt(2)
                p.paragraph_format.keep_with_next = i == 0 or (i == 1 and len(rows) > 2)
                value = self.refs(str(value))
                if i == 0:
                    write(p, value, size=size, bold=True, color=RGBColor(255, 255, 255))
                    shade(cell, "1E3A8A")
                else:
                    arabic = sum("\u0600" <= ch <= "\u06ff" for ch in value) > len(value) * 0.5
                    write(p, value, size=size, rtl=arabic, mono=mono_first and c == 0)
                    if arabic:
                        bidi(p)
                    if i % 2 == 0:
                        shade(cell, "F1F5F9")
        gap = self.d.add_paragraph()
        gap.paragraph_format.space_after, gap.paragraph_format.line_spacing = Pt(4), 0.7

    def block(self, text, size=8.5):
        """Program text and trees: a grey box with a fixed-width font."""
        lines = text.split("\n")
        for i, line in enumerate(lines):
            p = self.d.add_paragraph()
            p.paragraph_format.space_after, p.paragraph_format.line_spacing = Pt(8 if i == len(lines) - 1 else 0), 1.0
            p.paragraph_format.left_indent = Inches(0.1)
            p.paragraph_format.keep_with_next = i < 3 and len(lines) > 3
            p._p.get_or_add_pPr().append(el("w:shd", val="clear", color="auto", fill="F1F5F9"))
            write(p, line.replace("`", "\u02cb") or " ", size=size, mono=True)

    def columns(self, lines, rows=74):
        """A long tree in two columns, one table for each page."""
        for k in range(0, len(lines), rows * 2):
            part = lines[k : k + rows * 2]
            half = rows if len(part) > rows else (len(part) + 1) // 2
            if k + rows * 2 >= len(lines):
                half = (len(part) + 1) // 2
            t = self.d.add_table(rows=1, cols=2)
            t.autofit = False
            for cell, text in zip(t.rows[0].cells, (part[:half], part[half:])):
                shade(cell, "F1F5F9")
                cell.width = Inches(WIDTH / 2)
                p = cell.paragraphs[0]
                p.paragraph_format.space_after, p.paragraph_format.line_spacing = Pt(0), 1.0
                write(p, "\n".join(text), size=7, mono=True)
            self.d.add_paragraph().paragraph_format.space_after = Pt(2)

    def code(self, ident):
        s = SNIPPETS[ident]
        head = self.par(s["title"], align=WD_ALIGN_PARAGRAPH.LEFT, size=13, bold=True, color=NAVY)
        head.paragraph_format.keep_with_next, head.paragraph_format.space_before = True, Pt(8)
        self.par(s["text"]).paragraph_format.keep_with_next = True
        self.strips(ident, f"{s['title']} ({s['file'].split('/')[-1]})")

    def strips(self, ident, text, w=5.3, tall=1.4):
        """A code picture cut between two lines into strips that touch, so that it can run on over the end of a page."""
        file = ASSETS / "code_images" / f"{ident}.png"
        if not file.exists():
            self.missing.append(str(file))
            return
        CACHE.mkdir(exist_ok=True)
        with Image.open(file) as im:
            im = im.convert("RGB")
            step, cuts = int(tall * im.width / w), [0]
            while im.height - cuts[-1] > step * 1.5:
                y = cuts[-1] + step
                while y > cuts[-1] + 20 and any(a != b for a, b in im.crop((60, y - 3, im.width - 60, y + 3)).getextrema()):
                    y -= 1
                if y <= cuts[-1] + 20:
                    break
                cuts.append(y)
            cuts.append(im.height)
            for k, (top, end) in enumerate(zip(cuts, cuts[1:])):
                part = CACHE / f"{ident}-{k}.png"
                im.crop((0, top, im.width, end)).quantize(64).save(part, optimize=True)
                p = self.d.add_paragraph()
                f = p.paragraph_format
                p.alignment, f.line_spacing, f.space_before = WD_ALIGN_PARAGRAPH.CENTER, 1.0, Pt(0)
                f.keep_with_next = k >= len(cuts) - 3
                f.space_after = Pt(4 if k == len(cuts) - 2 else 0)
                p.add_run().add_picture(str(part), width=Inches(w))._inline.docPr.set("descr", text)
        self.caption("Figure", ident, text)

    def sample(self, ident, text):
        s = autotables.SAMPLES.get(ident)
        if not s:
            self.missing.append("sample " + ident)
            return
        self.par(text or f"**{s['method']} {s['path']}** answered with {s['status']}:", align=WD_ALIGN_PARAGRAPH.LEFT)
        def text_of(width):
            sent = [f"{s['method']} {s['path']}", *(compact(s["request"], 0, width) if s.get("request") else [])]
            return [*sent, "", f"HTTP {s['status']}", *(compact(s["response"], 0, width) if s["response"] is not None else [])]

        if len(text_of(100)) > 12:
            self.columns(text_of(56))
        else:
            self.block("\n".join(text_of(100)), 7.5)

    # ---- text files -------------------------------------------------------------------------
    def md(self, name):
        lines = (BOOK / name).read_text("utf8").split("\n")
        i = 0
        while i < len(lines):
            ln = lines[i].rstrip()
            if not ln:
                i += 1
            elif m := re.match(r"(#{1,3}) (.+)", ln):
                head = self.d.add_heading("", len(m[1]))
                head.add_run(m[2])
                if m[2].startswith("Part I:"):
                    head.paragraph_format.page_break_before = False  # follows the short opening of chapter 3
                i += 1
            elif ln.startswith("```"):
                j = next(k for k in range(i + 1, len(lines)) if lines[k].startswith("```"))
                body = "\n".join(lines[i + 1 : j])
                if body.startswith("TREE "):
                    self.columns(autotables.tree(body[5:].strip()).split("\n"))
                else:
                    self.block(body)
                i = j + 1
            elif m := re.match(r"!\[([\w-]+)\]\(([^)]+)\)(?:\{([^}]*)\})? (.+)", ln):
                after = re.match(r"!\[([\w-]+)\]\(([^)]+)\)(?:\{([^}]*)\})? (.+)", lines[i + 2].rstrip()) if i + 2 < len(lines) and not lines[i + 1].strip() else None
                if after and all("-desktop.png" in x[2] for x in (m, after)):
                    self.pair([m, after])
                    i += 3
                else:
                    self.figure(m[1], m[2], m[4], m[3] or "")
                    i += 1
            elif m := re.match(r"\[\[phones: ([^\]]+)\]\] (.+)", ln):
                self.phones([x.strip() for x in m[1].split(",")], m[2])
                i += 1
            elif m := re.match(r"\[\[code: ([\w-]+)\]\]", ln):
                self.code(m[1])
                i += 1
            elif m := re.match(r"\[\[file: ([\w.-]+)\]\]", ln):
                self.md(m[1])
                i += 1
            elif m := re.match(r"\[\[auto-block: ([\w-]+)\]\]", ln):
                self.block("\n".join(json.dumps(x, ensure_ascii=False) for x in autotables.SAMPLES.get(m[1], [])), 8)
                i += 1
            elif m := re.match(r"\[\[json: ([\w-]+)\]\] ?(.*)", ln):
                self.sample(m[1], m[2])
                i += 1
            elif m := re.match(r"\[\[auto: ([\w-]+)(?: \| ([\d.,]+))?\]\] (.+)", ln):
                rows = getattr(autotables, "t_" + m[1].replace("-", "_"))()
                self.table(rows, m[1], m[3], [float(x) for x in m[2].split(",")] if m[2] else None, size=9)
                i += 1
            elif m := re.match(r"\[\[table: ([\w-]+)(?: \| ([\d.,]+))?\]\] (.+)", ln):
                j = i + 1
                rows = []
                while j < len(lines) and lines[j].startswith("|"):
                    if not re.match(r"^\|[\s:|-]+\|$", lines[j]):
                        rows.append([c.strip() for c in re.split(r"(?<!\\)\|", lines[j].strip()[1:-1])])
                    j += 1
                bad = [r for r in rows if len(r) != len(rows[0])]
                if bad:
                    raise SystemExit(f"{name}: table {m[1]} has a row with another number of columns: {bad[0]}")
                self.table(rows, m[1], m[3], [float(x) for x in m[2].split(",")] if m[2] else None)
                i = j
            elif re.match(r"(- |\d+\. )", ln):
                style = "List Bullet" if ln.startswith("- ") else "List Number"
                if style == "List Number" and not (i and re.match(r"\d+\. ", lines[i - 1])):
                    self.restart()
                p = self.par(re.sub(r"^(- |\d+\. )", "", ln), style=style)
                if style == "List Number":
                    self.numbered(p)
                i += 1
            else:
                j = i
                while j < len(lines) and lines[j].strip() and not re.match(r"(#|- |\d+\. |!\[|\[\[|```|\|)", lines[j]):
                    j += 1
                self.par(" ".join(x.strip() for x in lines[i:j]))
                i = max(j, i + 1)

    def restart(self):
        """A new numbered list starts at 1 again."""
        num = self.d.part.numbering_part.element
        base = self.d.styles["List Number"].element.pPr.numPr.numId.val
        abstract = next(n for n in num.findall(qn("w:num")) if n.get(qn("w:numId")) == str(base)).find(qn("w:abstractNumId")).get(qn("w:val"))
        self.num_id = max(int(n.get(qn("w:numId"))) for n in num.findall(qn("w:num"))) + 1
        n = el("w:num", numId=self.num_id)
        n.append(el("w:abstractNumId", val=abstract))
        o = el("w:lvlOverride", ilvl=0)
        o.append(el("w:startOverride", val=1))
        n.append(o)
        num.append(n)

    def numbered(self, p):
        npr = el("w:numPr")
        npr.append(el("w:ilvl", val=0))
        npr.append(el("w:numId", val=self.num_id))
        p._p.get_or_add_pPr().append(npr)

    # ---- front and back ---------------------------------------------------------------------
    def centre(self, text, size, bold=False, before=0, after=6, color=None, rtl=False):
        p = self.d.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before, p.paragraph_format.space_after, p.paragraph_format.line_spacing = Pt(before), Pt(after), 1.15
        write(p, text, size=size, bold=bold, color=color, rtl=rtl)
        if rtl:
            bidi(p, "center")
        return p

    def logos(self, rtl=False):
        """The logo of the university first in reading direction, then that of the faculty."""
        t = self.d.add_table(rows=1, cols=2)
        t.alignment, t.autofit = WD_TABLE_ALIGNMENT.CENTER, False
        if rtl:
            t._tbl.tblPr.append(el("w:bidiVisual"))
        for g in t._tbl.tblGrid.findall(qn("w:gridCol")):
            g.set(qn("w:w"), str(int(1.9 * 1440)))
        for cell, (name, alt) in zip(t.rows[0].cells, (("university", "Logo of Suez Canal University"), ("faculty", "Logo of the Faculty of Computers and Information"))):
            cell.width = Inches(1.9)
            p = cell.paragraphs[0]
            p.alignment, p.paragraph_format.line_spacing, p.paragraph_format.space_after = WD_ALIGN_PARAGRAPH.CENTER, 1.0, Pt(0)
            p.add_run().add_picture(str(ASSETS / "logos" / f"{name}.png"), height=Inches(1.35))._inline.docPr.set("descr", alt)

    def team(self, rtl=False):
        """Number, name and student ID of each member, in the order of the list."""
        head = ("م", "الاسم", "الرقم الجامعي") if rtl else ("No.", "Name", "Student ID")
        rows = [head, *((str(k), m[0 if rtl else 1], m[2]) for k, m in enumerate(TEAM, 1))]
        widths = (0.5, 3.1, 1.4)
        t = self.d.add_table(rows=0, cols=3)
        t.style, t.alignment, t.autofit = "Table Grid", WD_TABLE_ALIGNMENT.CENTER, False
        if rtl:
            t._tbl.tblPr.append(el("w:bidiVisual"))
        borders = el("w:tblBorders")
        for side in ("top", "left", "bottom", "right", "insideH", "insideV"):
            borders.append(el("w:" + side, val="single", sz=4, space=0, color="CBD5E1"))
        t._tbl.tblPr.append(borders)
        for g, w in zip(t._tbl.tblGrid.findall(qn("w:gridCol")), widths):
            g.set(qn("w:w"), str(int(w * 1440)))
        for k, r in enumerate(rows):
            for c, (cell, v, w) in enumerate(zip(t.add_row().cells, r, widths)):
                cell.width, cell.vertical_alignment = Inches(w), 1
                if k == 0 or k % 2 == 0:
                    shade(cell, "1E3A8A" if k == 0 else "F1F5F9")
                p = cell.paragraphs[0]
                p.paragraph_format.space_before = p.paragraph_format.space_after = Pt(1 if rtl else 2)
                p.paragraph_format.line_spacing = 1.0
                p.alignment = WD_ALIGN_PARAGRAPH.LEFT if c == 1 else WD_ALIGN_PARAGRAPH.CENTER
                write(p, v, size=12.5 if rtl else 11.5, bold=k == 0, color=RGBColor(255, 255, 255) if k == 0 else None, rtl=rtl)
                if rtl:
                    bidi(p, "start" if c == 1 else "center")

    def front_title(self, text):
        """A front-matter title that stays out of the chapter numbering but is in the table of contents."""
        self.d.add_heading("", 1).add_run(text)

    def cover(self):
        self.logos()
        self.centre("Suez Canal University", 18, True, 8, 2, NAVY)
        self.centre("Faculty of Computers and Information", 15, True, 0, 10, NAVY)
        self.centre("Smart Healthcare System", 30, True, 8, 2, NAVY)
        self.centre("Digital Healthcare Platform", 17, False, 0, 4, GREY)
        self.centre("One identity. One medical record. One secure healthcare system.", 12, False, 0, 10, GREY)
        self.centre("A graduation project submitted in partial fulfilment of the requirements for the degree of Bachelor of Computers and Information", 11.5, False, 0, 10)
        self.centre("Prepared by", 13, True, 0, 4, NAVY)
        self.team()
        self.centre("Supervised by", 13, True, 12, 2, NAVY)
        self.centre("Dr. Sara Mongy", 13, True, 0, 4)
        self.centre("Teaching Assistant: **Dr. Mohamed Abdallah**", 12, False, 0, 0)
        self.centre("Academic Year 2026/2027", 13.5, True, 12, 0, NAVY)

    def contents(self):
        for title, code in (("Table of Contents", 'TOC \\o "1-3" \\h \\z \\u'), ("List of Figures", 'TOC \\h \\z \\c "Figure"'), ("List of Tables", 'TOC \\h \\z \\c "Table"')):
            self.front_title(title)
            if title == "List of Tables":
                self.d.paragraphs[-1].paragraph_format.page_break_before = False
            p = self.d.add_paragraph()
            field(p, code, "Right-click here and choose Update Field.", dirty=True)

    def arabic(self):
        rows = (BOOK / "90-arabic.md").read_text("utf8").strip().split("\n\n")
        title = self.d.add_heading("", 1)
        write(title, rows[0].lstrip("# "), rtl=True)
        bidi(title, "center")
        for text in rows[1:]:
            p = self.d.add_paragraph()
            p.paragraph_format.line_spacing = 1.35
            write(p, " ".join(text.split("\n")), size=14, rtl=True)
            bidi(p, "both")

    def back_cover(self):
        s = self.d.add_section(WD_SECTION.NEW_PAGE)
        self.page(s)
        s.header.is_linked_to_previous = s.footer.is_linked_to_previous = False
        self.logos(True)
        self.centre("جامعة قناة السويس", 22, True, 4, 0, NAVY, True)
        self.centre("كلية الحاسبات والمعلومات", 18, True, 0, 2, NAVY, True)
        self.centre("نظام الرعاية الصحية الذكي", 28, True, 0, 0, NAVY, True)
        self.centre("منصة رقمية متكاملة للرعاية الصحية", 16, False, 0, 2, GREY, True)
        self.centre("مشروع تخرج مقدم ضمن متطلبات الحصول على درجة البكالوريوس في الحاسبات والمعلومات", 13, False, 0, 2, None, True)
        self.centre("إعداد", 15, True, 0, 2, NAVY, True)
        self.team(True)
        self.centre("تحت إشراف: **د. سارة منجي**", 15, False, 8, 0, None, True)
        self.centre("المعيد: **د. محمد عبدالله**", 14, False, 0, 0, None, True)
        self.centre("مشروع التخرج 2026/2027", 16, True, 2, 0, NAVY, True)

    def build(self):
        first = self.d.sections[0]
        self.page(first)
        self.cover()
        front = self.d.add_section(WD_SECTION.NEW_PAGE)
        self.page(front)
        self.numbering(front, "lowerRoman", 1)
        self.running(front)
        self.md("00-abstract.md")
        self.contents()
        self.md("01-abbreviations.md")
        body = self.d.add_section(WD_SECTION.NEW_PAGE)
        self.page(body)
        self.numbering(body, "decimal", 1)
        self.running(body)
        for f in sorted(f for f in BOOK.glob("[1-8]*.md") if f.name != "41-live-status.md"):
            self.md(f.name)
        self.arabic()
        self.back_cover()
        return self


def order(document):
    """Word is strict about the order of paragraph and run properties; python-docx appends ours at the end."""
    ppr = ["pStyle", "keepNext", "keepLines", "pageBreakBefore", "widowControl", "numPr", "pBdr", "shd", "tabs", "bidi", "spacing", "ind", "jc", "outlineLvl", "rPr", "sectPr"]
    rpr = ["rStyle", "rFonts", "b", "bCs", "i", "iCs", "color", "sz", "szCs", "rtl", "cs", "lang"]
    sect = ["headerReference", "footerReference", "type", "pgSz", "pgMar", "pgNumType", "cols", "titlePg", "docGrid"]
    parts = [document.element, *[x._element for s in document.sections for x in (s.header, s.footer)]]
    for part in parts:
        for tag, names in (("w:pPr", ppr), ("w:rPr", rpr), ("w:sectPr", sect)):
            for e in part.iter(qn(tag)):
                kids = sorted(e, key=lambda k: names.index(k.tag.split("}")[1]) if k.tag.split("}")[1] in names else 99)
                for k in kids:
                    e.append(k)


if __name__ == "__main__":
    numbers = Book({}).build().found
    book = Book(numbers).build()
    order(book.d)
    p = book.d.core_properties
    p.title, p.subject, p.author, p.keywords = "Smart Healthcare System", "Graduation project 2026/2027", "Project team", "healthcare, e-prescription, emergency, AI"
    book.d.save(OUT)
    print(f"{OUT.relative_to(ROOT)}: {book.count['Figure']} figures, {book.count['Table']} tables, {OUT.stat().st_size / 1e6:.1f} MB")
    if book.missing:
        print("MISSING:", sorted(set(book.missing)))
        sys.exit(1)
