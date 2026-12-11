"""Chuyển các file .md trong thư mục này sang .docx (thư mục docx/).

Hỗ trợ phần Markdown dùng trong bộ tài liệu: tiêu đề #/##/###, đoạn văn,
danh sách gạch đầu dòng và đánh số, trích dẫn >, bảng |, đường kẻ ---,
chữ **đậm**, *nghiêng*, `mã`.

Chạy: python -X utf8 build_docx.py
"""
import re
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

HERE = Path(__file__).resolve().parent
OUT = HERE / "docx"
FONT = "Times New Roman"
INLINE = re.compile(r"(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`)")


def set_font(run, size=None, bold=None, italic=None):
    run.font.name = FONT
    run._element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
    if size:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic


def add_inline(par, text, size=13, bold=False, italic=False):
    text = text.replace("\\*", "*")
    for part in INLINE.split(text):
        if not part:
            continue
        b, i, t = bold, italic, part
        if part.startswith("**") and part.endswith("**"):
            b, t = True, part[2:-2]
        elif part.startswith("`") and part.endswith("`"):
            t = part[1:-1]
        elif part.startswith("*") and part.endswith("*") and len(part) > 2:
            i, t = True, part[1:-1]
        run = par.add_run(t)
        set_font(run, size, b, i)


def shade(cell, hex_color):
    tc_pr = cell._element.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_color)
    tc_pr.append(shd)


def setup(doc):
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.top_margin = sec.bottom_margin = Cm(2)
    sec.left_margin, sec.right_margin = Cm(3), Cm(2)
    st = doc.styles["Normal"]
    st.font.name = FONT
    st.font.size = Pt(13)
    st.element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
    pf = st.paragraph_format
    pf.space_after = Pt(4)
    pf.line_spacing = 1.15
    for name in ("Heading 1", "Heading 2", "Heading 3", "Title"):
        h = doc.styles[name]
        h.font.name = FONT
        h.font.color.rgb = RGBColor(0x1F, 0x3A, 0x68)
        h.element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
        h.element.rPr.rFonts.set(qn("w:ascii"), FONT)
        h.element.rPr.rFonts.set(qn("w:hAnsi"), FONT)


def add_table(doc, rows):
    cells = [[c.strip() for c in r.strip().strip("|").split("|")] for r in rows]
    cells = [r for r in cells if not all(re.fullmatch(r":?-{2,}:?", c) for c in r)]
    ncol = max(len(r) for r in cells)
    tbl = doc.add_table(rows=len(cells), cols=ncol)
    tbl.style = "Table Grid"
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, r in enumerate(cells):
        for j in range(ncol):
            cell = tbl.cell(i, j)
            par = cell.paragraphs[0]
            par.paragraph_format.space_after = Pt(0)
            add_inline(par, r[j] if j < len(r) else "", size=11, bold=(i == 0))
            if i == 0:
                shade(cell, "DCE6F2")
    doc.add_paragraph()


def convert(md_path):
    doc = Document()
    setup(doc)
    lines = md_path.read_text(encoding="utf-8").splitlines()
    i = 0
    first_h1 = True
    while i < len(lines):
        line = lines[i].rstrip()
        s = line.strip()
        if not s:
            i += 1
            continue
        if s.startswith("|"):
            block = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                block.append(lines[i])
                i += 1
            add_table(doc, block)
            continue
        if s.startswith("```"):
            i += 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                p = doc.add_paragraph()
                r = p.add_run(lines[i])
                r.font.name = "Consolas"
                r.font.size = Pt(11)
                i += 1
            i += 1
            continue
        if s == "---":
            doc.add_paragraph("_" * 40).alignment = WD_ALIGN_PARAGRAPH.CENTER
        elif s.startswith("# "):
            h = doc.add_heading(level=0 if first_h1 else 1)
            h.alignment = WD_ALIGN_PARAGRAPH.CENTER
            add_inline(h, s[2:], size=16, bold=True)
            first_h1 = False
        elif s.startswith("## "):
            add_inline(doc.add_heading(level=1), s[3:], size=14, bold=True)
        elif s.startswith("### "):
            add_inline(doc.add_heading(level=2), s[4:], size=13, bold=True)
        elif s.startswith("> "):
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Cm(1)
            add_inline(p, s[2:], italic=True)
        elif re.match(r"^[-*] ", s):
            indent = len(line) - len(line.lstrip())
            p = doc.add_paragraph(style="List Bullet 2" if indent >= 2 else "List Bullet")
            add_inline(p, s[2:])
        elif re.match(r"^\d+\. ", s):
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.6)
            add_inline(p, s)
        else:
            add_inline(doc.add_paragraph(), s)
        i += 1
    out = OUT / (md_path.stem + ".docx")
    doc.save(out)
    return out


def main():
    OUT.mkdir(exist_ok=True)
    for md in sorted(HERE.glob("*.md")):
        if md.name == "README.md":
            continue
        print("->", convert(md).name)


if __name__ == "__main__":
    main()
