"""Builds the PoC report on Compellio's template from docs/REPORT.md.

    python3 docs/build_report.py            -> docs/VoltPass_PoC_Report.docx (+ .pdf if LibreOffice is installed)

Edit TEAM below before exporting.
"""
import copy
import re
import subprocess
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from docx.table import Table
from docx.text.paragraph import Paragraph

HERE = Path(__file__).parent
TEMPLATE = HERE / "assets" / "BlockJump_PoC_Report_Template_v1.2.docx"
OUT = HERE / "VoltPass_PoC_Report.docx"

TEAM = {
    "Challenge": "2 Digital Product Passports",
    "Team or applicant": "[Team name]",
    "Members and roles": "[Name (role), Name (role), ...]",
    "Contact email": "[contact email]",
    "Code repository": "https://github.com/BeharXhosha/voltpass",
    "Demo video": "[video URL]",
}

INK = RGBColor(0x1F, 0x23, 0x2B)
ACCENT = RGBColor(0x36, 0x5C, 0x90)
BODY_PT = 10


def parse_sections(md: str):
    """Returns {section_number: [blocks]} where a block is ('p'|'bullet'|'num'|'table'|'h3', payload)."""
    sections, cur = {}, None
    lines = md.splitlines()
    i = 0
    while i < len(lines):
        line = lines[i]
        m = re.match(r"^## (\d)\.", line)
        if m:
            cur = int(m.group(1))
            sections[cur] = []
        elif cur is None or not line.strip():
            pass
        elif line.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                cells = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                if not all(re.fullmatch(r":?-+:?", c) for c in cells):
                    rows.append(cells)
                i += 1
            sections[cur].append(("table", rows))
            continue
        elif line.startswith("* "):
            sections[cur].append(("bullet", line[2:]))
        elif re.match(r"^\d+\. ", line):
            sections[cur].append(("num", line))
        else:
            sections[cur].append(("p", line))
        i += 1
    return sections


def add_runs(par: Paragraph, text: str, size=BODY_PT, color=INK):
    # **bold**, `code` and [text](url)
    for tok in re.split(r"(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))", text):
        if not tok:
            continue
        m = re.fullmatch(r"\[([^\]]+)\]\(([^)]+)\)", tok)
        if m:
            add_link(par, m.group(1), m.group(2), size)
            continue
        if tok.startswith("**"):
            r = par.add_run(tok[2:-2])
            r.bold = True
        elif tok.startswith("`"):
            r = par.add_run(tok[1:-1])
            r.font.name = "Consolas"
            r._element.rPr.rFonts.set(qn("w:hAnsi"), "Consolas")
        else:
            r = par.add_run(tok)
        r.font.size = Pt(size)
        r.font.color.rgb = color


def add_link(par: Paragraph, text: str, url: str, size=BODY_PT):
    rid = par.part.relate_to(url, "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink", is_external=True)
    link = OxmlElement("w:hyperlink")
    link.set(qn("r:id"), rid)
    run = OxmlElement("w:r")
    rpr = OxmlElement("w:rPr")
    for tag, val in (("w:color", "1D6FD8"), ("w:u", "single"), ("w:sz", str(int(size * 2)))):
        e = OxmlElement(tag)
        e.set(qn("w:val"), val)
        rpr.append(e)
    run.append(rpr)
    t = OxmlElement("w:t")
    t.text = text
    t.set(qn("xml:space"), "preserve")
    run.append(t)
    link.append(run)
    par._p.append(link)


def new_par_after(anchor_el, doc):
    p = OxmlElement("w:p")
    anchor_el.addnext(p)
    par = Paragraph(p, doc._body)
    par.style = doc.styles["Normal"]
    pf = par.paragraph_format
    pf.space_after = Pt(3)
    pf.space_before = Pt(0)
    pf.line_spacing = 1.05
    return par


def set_cell_shading(cell, hex_fill):
    tcPr = cell._element.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_fill)
    tcPr.append(shd)


def set_table_borders(table):
    tblPr = table._element.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), "4")
        el.set(qn("w:color"), "D5D9E0")
        borders.append(el)
    tblPr.append(borders)


def insert_blocks(doc, anchor_el, blocks):
    last = anchor_el
    for kind, payload in blocks:
        if kind == "table":
            rows = payload
            t = doc.add_table(rows=len(rows), cols=len(rows[0]))
            set_table_borders(t)
            for ri, row in enumerate(rows):
                for ci, text in enumerate(row):
                    cell = t.cell(ri, ci)
                    par = cell.paragraphs[0]
                    par.paragraph_format.space_after = Pt(0)
                    add_runs(par, f"**{text}**" if ri == 0 else text, size=8.5)
                    if ri == 0:
                        set_cell_shading(cell, "EEF2F8")
            if len(rows[0]) == 2:
                for r in t.rows:
                    r.cells[0].width, r.cells[1].width = Cm(5.6), Cm(11.8)
            last.addnext(t._element)
            last = t._element
            spacer = new_par_after(last, doc)
            spacer.paragraph_format.space_after = Pt(2)
            last = spacer._element
            continue
        par = new_par_after(last, doc)
        if kind == "bullet":
            par.paragraph_format.left_indent = Cm(0.5)
            par.paragraph_format.first_line_indent = Cm(-0.3)
            add_runs(par, "•  " + payload)
        elif kind == "num":
            par.paragraph_format.left_indent = Cm(0.5)
            par.paragraph_format.first_line_indent = Cm(-0.35)
            add_runs(par, payload)
        else:
            add_runs(par, payload)
        last = par._element
    return last


def main():
    md = (HERE / "REPORT.md").read_text(encoding="utf-8")
    sections = parse_sections(md)
    doc = Document(str(TEMPLATE))
    body = doc.element.body
    children = list(body.iterchildren())

    # title
    title = Paragraph(children[1], doc._body)
    for r in title.runs[1:]:
        r._element.getparent().remove(r._element)
    title.runs[0].text = "VoltPass: battery passports you can check, not just read"

    # remove "How to use this template" box and the blank paragraph after it
    body.remove(children[2])

    # info table
    info = Table(children[4], doc._body)
    for row in info.rows:
        key = row.cells[0].text.strip()
        if key in TEAM:
            cell = row.cells[1]
            par = cell.paragraphs[0]
            runs = par.runs
            runs[0].text = TEAM[key]
            runs[0].font.color.rgb = INK
            for r in runs[1:]:
                r._element.getparent().remove(r._element)

    # grey prompts -> content
    paras = [Paragraph(el, doc._body) for el in body.iterchildren() if el.tag == qn("w:p")]
    prompts = [p for p in paras if p.runs and p.runs[0].font.color and p.runs[0].font.color.type and p.runs[0].font.color.rgb == RGBColor(0x8A, 0x8F, 0x93)]
    assert len(prompts) == 3, f"expected 3 grey prompts, found {len(prompts)}"
    for n, prompt in enumerate(prompts, start=1):
        anchor = prompt._element.getprevious()  # the "ASSESSED UNDER ..." line
        last = insert_blocks(doc, anchor, sections[n])
        if n == 1:
            # screenshot after the first paragraph of section 1
            pic_par = new_par_after(anchor.getnext(), doc)
            pic_par.alignment = WD_ALIGN_PARAGRAPH.CENTER
            pic_par.add_run().add_picture(str(HERE / "assets" / "passport.png"), width=Cm(15.5))
            cap = new_par_after(pic_par._element, doc)
            cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
            add_runs(cap, "The buyer's view: every version verified against its TAR contract; the dealer's 96 % claim contradicts the anchored 86.9 %.", size=7.5, color=ACCENT)
        prompt._element.getparent().remove(prompt._element)

    # remove "Before you submit" checklist (heading + 5 lines)
    paras = [Paragraph(el, doc._body) for el in body.iterchildren() if el.tag == qn("w:p")]
    start = next(i for i, p in enumerate(paras) if p.text.strip() == "Before you submit")
    for p in paras[start:]:
        p._element.getparent().remove(p._element)

    # footer: replace the template's instruction with the project name
    for sec in doc.sections:
        for t in sec.footer.tables:
            for c in t._cells:
                if c.text.startswith("Maximum 4 pages"):
                    runs = c.paragraphs[0].runs
                    runs[0].text = "VoltPass · Challenge 2 · Digital Product Passports"
                    for r in runs[1:]:
                        r._element.getparent().remove(r._element)

    doc.save(str(OUT))
    print("wrote", OUT)
    try:
        subprocess.run(["soffice", "--headless", "--convert-to", "pdf", "--outdir", str(HERE), str(OUT)], check=True, capture_output=True, timeout=180)
        print("wrote", OUT.with_suffix(".pdf"))
    except Exception as e:  # LibreOffice not installed: export from Word instead
        print("PDF export skipped:", e)


if __name__ == "__main__":
    main()
