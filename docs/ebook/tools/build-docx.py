#!/usr/bin/env python3
"""Gera a versão DOCX editável do manual a partir dos mesmos fragmentos HTML.

Uso: python3 docs/ebook/tools/build-docx.py
"""
from html.parser import HTMLParser
from pathlib import Path
import re

from docx import Document
from docx.shared import Pt, Cm, RGBColor, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'
OUT = ROOT / 'Linha-Tex-Manual.docx'

GREEN_DARK = RGBColor(0x0D, 0x39, 0x27)
GREEN = RGBColor(0x14, 0x5A, 0x32)
GRAY = RGBColor(0x55, 0x6B, 0x5E)

FRAGMENTS = ['00-head.html', '01-cap1-2.html', '02-cap3-5.html', '03-cap6-7.html',
             '04-cap8-9.html', '05-cap10.html', '06-cap11-12.html', '07-tail.html']

VOID = {'img', 'br', 'meta', 'link', 'hr', 'input', 'path', 'circle', 'rect', 'line',
        'polyline', 'polygon', 'marker', 'stop'}


class Node:
    def __init__(self, tag, attrs=None, parent=None):
        self.tag = tag
        self.attrs = dict(attrs or [])
        self.children = []
        self.parent = parent
        self.text = ''

    @property
    def classes(self):
        return (self.attrs.get('class') or '').split()

    def find_all(self, tag):
        out = []
        for c in self.children:
            if isinstance(c, Node):
                if c.tag == tag:
                    out.append(c)
                out.extend(c.find_all(tag))
        return out

    def text_content(self):
        parts = []
        for c in self.children:
            parts.append(c if isinstance(c, str) else c.text_content())
        return re.sub(r'\s+', ' ', ''.join(parts)).strip()


class Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node('root')
        self.cur = self.root
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs, self.cur)
        self.cur.children.append(node)
        if tag in VOID:
            return
        self.cur = node

    def handle_startendtag(self, tag, attrs):
        self.cur.children.append(Node(tag, attrs, self.cur))

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        n = self.cur
        while n is not self.root and n.tag != tag:
            n = n.parent
        if n is not self.root:
            self.cur = n.parent

    def handle_data(self, data):
        if self.cur.tag in ('style', 'script', 'svg'):
            return
        self.cur.children.append(data)


def shade(cell, hex_color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), hex_color)
    tcPr.append(shd)


def add_runs(par, node, bold=False, italic=False, mono=False, color=None, size=None):
    """Escreve o conteúdo inline de `node` no parágrafo."""
    for child in node.children:
        if isinstance(child, str):
            text = re.sub(r'\s+', ' ', child)
            if not text.strip() and not par.runs:
                continue
            run = par.add_run(text)
            run.bold = bold
            run.italic = italic
            if mono:
                run.font.name = 'Consolas'
                run.font.size = Pt(9)
            if color:
                run.font.color.rgb = color
            if size:
                run.font.size = Pt(size)
            continue

        tag = child.tag
        cls = child.classes
        if tag in ('strong', 'b'):
            add_runs(par, child, True, italic, mono, color, size)
        elif tag in ('em', 'i'):
            add_runs(par, child, bold, True, mono, color, size)
        elif tag == 'br':
            par.add_run().add_break()
        elif 'kbd' in cls:
            add_runs(par, child, bold, italic, True, color, size)
        elif 'st' in cls:
            add_runs(par, child, True, italic, mono, GREEN, 8)
        elif 'n' in cls:
            run = par.add_run(child.text_content() + '  ')
            run.bold = False
            run.font.color.rgb = GREEN
        elif tag == 'span' and 'label' in cls:
            add_runs(par, child, True, italic, mono, color, size)
        else:
            add_runs(par, child, bold, italic, mono and tag == 'code', color, size)


def body_breaks(doc):
    p = doc.add_paragraph()
    p.add_run().add_break(WD_BREAK.PAGE)


class Builder:
    def __init__(self, doc):
        self.doc = doc
        self.first_section = True
        self.pending_break = False
        self.figure_count = 0

    # ── blocos ────────────────────────────────────────────────
    def heading(self, text, level):
        p = self.doc.add_heading(level=level)
        if self.pending_break:
            p.paragraph_format.page_break_before = True
            self.pending_break = False
        run = p.add_run(text)
        run.font.name = 'Calibri'
        run.font.color.rgb = GREEN_DARK if level <= 2 else GREEN
        run.font.size = Pt({1: 22, 2: 15, 3: 12, 4: 10.5}[level])
        run.bold = True
        p.paragraph_format.space_before = Pt(14 if level <= 2 else 10)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.keep_with_next = True
        return p

    def para(self, node, lead=False):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_after = Pt(7)
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        add_runs(p, node, italic=lead, size=11.5 if lead else None,
                 color=GREEN if lead else None)
        return p

    def callout(self, node):
        label = ''
        body = Node('div')
        for c in node.children:
            if isinstance(c, Node) and 'label' in c.classes:
                label = c.text_content().upper()
            else:
                body.children.append(c)
        table = self.doc.add_table(rows=1, cols=1)
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        cell = table.cell(0, 0)
        shade(cell, 'F1F7F3')
        par = cell.paragraphs[0]
        if label:
            run = par.add_run(label + '\n')
            run.bold = True
            run.font.size = Pt(8)
            run.font.color.rgb = GREEN
        for child in body.children:
            if isinstance(child, Node) and child.tag == 'p':
                add_runs(par, child)
            elif isinstance(child, str):
                par.add_run(re.sub(r'\s+', ' ', child))
        par.paragraph_format.space_after = Pt(4)
        self.doc.add_paragraph().paragraph_format.space_after = Pt(2)

    def formula(self, node):
        table = self.doc.add_table(rows=1, cols=1)
        cell = table.cell(0, 0)
        shade(cell, '0D3927')
        par = cell.paragraphs[0]
        lines = []
        for child in node.children:
            if isinstance(child, Node) and ('fx' in child.classes or 'fx-note' in child.classes):
                lines.append((child.text_content(), 'fx-note' in child.classes))
            elif isinstance(child, Node) and child.tag == 'p':
                lines.append((child.text_content(), True))
            elif isinstance(child, str) and child.strip():
                lines.append((re.sub(r'\s+', ' ', child).strip(), False))
        first = True
        for text, note in lines:
            if not text:
                continue
            if not first:
                par = cell.add_paragraph()
            first = False
            run = par.add_run(text)
            run.font.color.rgb = RGBColor(0xCF, 0xE6, 0xD8) if note else RGBColor(0xFF, 0xFF, 0xFF)
            run.font.size = Pt(8.5 if note else 10)
            run.italic = note
            if not note:
                run.font.name = 'Consolas'
        self.doc.add_paragraph().paragraph_format.space_after = Pt(2)

    def table(self, node):
        rows = [tr for tr in node.find_all('tr')]
        if not rows:
            return
        cols = max(len([c for c in tr.children if isinstance(c, Node) and c.tag in ('td', 'th')]) for tr in rows)
        table = self.doc.add_table(rows=0, cols=cols)
        table.style = 'Table Grid'
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        for tr in rows:
            cells = [c for c in tr.children if isinstance(c, Node) and c.tag in ('td', 'th')]
            row = table.add_row()
            is_head = all(c.tag == 'th' for c in cells)
            for i, c in enumerate(cells[:cols]):
                cell = row.cells[i]
                par = cell.paragraphs[0]
                par.paragraph_format.space_after = Pt(1)
                add_runs(par, c, bold=is_head, color=RGBColor(0xFF, 0xFF, 0xFF) if is_head else None, size=8.5)
                if is_head:
                    shade(cell, '0D3927')
        self.doc.add_paragraph().paragraph_format.space_after = Pt(2)

    def list_items(self, node, ordered=False, steps=False):
        items = [c for c in node.children if isinstance(c, Node) and c.tag == 'li']
        for idx, li in enumerate(items, 1):
            p = self.doc.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.8)
            p.paragraph_format.space_after = Pt(3)
            if steps:
                run = p.add_run(f'{idx}.  ')
                run.bold = True
                run.font.color.rgb = GREEN
            elif ordered:
                run = p.add_run(f'{idx}.  ')
            else:
                p.style = self.doc.styles['List Bullet']
            add_runs(p, li)

    def figure(self, node):
        cls = node.classes
        img = None
        caption = None
        for c in node.children:
            if isinstance(c, Node) and c.tag == 'img':
                img = c
            if isinstance(c, Node) and c.tag == 'figcaption':
                caption = c
        if img:
            src = ROOT / img.attrs.get('src', '')
            if src.exists():
                width = Inches(3.7) if 'fig-narrow' in cls else Inches(6.1)
                p = self.doc.add_paragraph()
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                p.add_run().add_picture(str(src), width=width)
        else:
            p = self.doc.add_paragraph()
            run = p.add_run('[Diagrama — versão vetorial disponível no PDF]')
            run.italic = True
            run.font.size = Pt(9)
            run.font.color.rgb = GRAY
        if caption:
            p = self.doc.add_paragraph()
            p.paragraph_format.space_after = Pt(10)
            c = Node('span')
            c.children = caption.children
            add_runs(p, c, italic=True, size=8.5, color=GRAY)

    def qa(self, node):
        q = None
        a = None
        for c in node.children:
            if isinstance(c, Node) and 'q' in c.classes:
                q = c
            if isinstance(c, Node) and 'a' in c.classes:
                a = c
        if q:
            p = self.doc.add_paragraph()
            p.paragraph_format.space_before = Pt(8)
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.keep_with_next = True
            add_runs(p, q, bold=True, color=GREEN_DARK)
        if a:
            for child in a.children:
                if isinstance(child, Node) and child.tag == 'p':
                    self.para(child)

    def glossary(self, node):
        for c in node.children:
            if not isinstance(c, Node):
                continue
            if c.tag == 'dt':
                p = self.doc.add_paragraph()
                p.paragraph_format.space_before = Pt(7)
                p.paragraph_format.space_after = Pt(1)
                p.paragraph_format.keep_with_next = True
                add_runs(p, c, bold=True, color=GREEN_DARK)
            elif c.tag == 'dd':
                p = self.doc.add_paragraph()
                p.paragraph_format.space_after = Pt(3)
                add_runs(p, c)

    # ── percurso ──────────────────────────────────────────────
    def walk(self, node, section_kind=None):
        for child in node.children:
            if isinstance(child, str):
                continue
            tag = child.tag
            cls = child.classes

            if tag == 'section':
                if 'cover' in cls:
                    continue
                kind = 'chapter' if 'chapter' in cls else ('end' if 'end' in cls else
                        ('toc' if 'toc' in cls else 'front'))
                if kind == 'chapter' or (kind in ('toc', 'front', 'end') and not self.first_section):
                    self.pending_break = True
                self.first_section = False
                self.walk(child)
                continue

            if tag in ('style', 'script', 'svg', 'head'):
                continue
            if tag == 'h1':
                self.heading(child.text_content(), 1)
            elif tag == 'h2':
                self.heading(re.sub(r'^\d+(\.\d+)?\s*', '', child.text_content()), 2)
            elif tag == 'h3':
                self.heading(child.text_content(), 3)
            elif tag == 'h4':
                self.heading(child.text_content(), 4)
            elif tag == 'p':
                self.para(child, lead='lead' in cls)
            elif tag == 'div' and any(k in cls for k in ('note', 'tip', 'warn', 'check')):
                self.callout(child)
            elif tag == 'div' and 'formula' in cls:
                self.formula(child)
            elif tag == 'div' and 'qa' in cls:
                self.qa(child)
            elif tag == 'div' and 'chapter-num' in cls:
                p = self.doc.add_paragraph()
                run = p.add_run(child.text_content().upper())
                run.bold = True
                run.font.size = Pt(9)
                run.font.color.rgb = GREEN
                p.paragraph_format.space_after = Pt(0)
            elif tag == 'div' and ('mini' in cls or 'grid3' in cls or 'grid2' in cls):
                self.walk(child)
            elif tag == 'table':
                self.table(child)
            elif tag == 'figure':
                self.figure(child)
            elif tag == 'ul':
                self.list_items(child)
            elif tag == 'ol':
                self.list_items(child, ordered=True, steps='steps' in cls)
            elif tag == 'dl':
                self.glossary(child)
            elif tag in ('tbody', 'thead', 'tr', 'td', 'th', 'figcaption', 'li'):
                self.walk(child)
            elif tag == 'img':
                continue
            else:
                self.walk(child)


def cover(doc):
    for _ in range(3):
        doc.add_paragraph()
    p = doc.add_paragraph()
    run = p.add_run('MANUAL OFICIAL DO SISTEMA')
    run.bold = True
    run.font.size = Pt(9)
    run.font.color.rgb = GREEN
    p = doc.add_paragraph()
    run = p.add_run('LINHA TEX')
    run.bold = True
    run.font.size = Pt(40)
    run.font.color.rgb = GREEN_DARK
    p = doc.add_paragraph()
    run = p.add_run('Gestão da produção têxtil')
    run.font.size = Pt(20)
    run.font.color.rgb = GREEN
    p = doc.add_paragraph()
    run = p.add_run('Guia completo de funcionalidades, telas, indicadores e rotinas operacionais — '
                    'escrito a partir do código-fonte do sistema.')
    run.font.size = Pt(11)
    run.italic = True
    run.font.color.rgb = GRAY
    for _ in range(8):
        doc.add_paragraph()
    for line in ('Documento · Manual de uso e apresentação',
                 'Público · Gestores, proprietários e equipe de produção',
                 'Edição de novembro de 2026'):
        p = doc.add_paragraph()
        run = p.add_run(line)
        run.font.size = Pt(9)
        run.font.color.rgb = GRAY


def main():
    parser = Tree()
    for name in FRAGMENTS:
        text = (SRC / name).read_text(encoding='utf-8')
        parser.feed(text)
    body = parser.root.find_all('body')
    body = body[0] if body else parser.root

    doc = Document()
    section = doc.sections[0]
    section.page_width = Cm(21)
    section.page_height = Cm(29.7)
    section.left_margin = Cm(2.2)
    section.right_margin = Cm(2.2)
    section.top_margin = Cm(2.2)
    section.bottom_margin = Cm(2.0)

    style = doc.styles['Normal']
    style.font.name = 'Georgia'
    style.font.size = Pt(10.5)
    style.paragraph_format.line_spacing = 1.25
    style.paragraph_format.space_after = Pt(7)

    cover(doc)

    b = Builder(doc)
    # A capa já foi escrita; a primeira seção real começa na página 2.
    b.first_section = True
    b.pending_break = True
    b.walk(body)

    doc.core_properties.title = 'Linha Tex — Manual oficial do sistema'
    doc.core_properties.subject = 'Gestão da produção têxtil'
    doc.core_properties.author = 'Linha Tex'
    doc.save(OUT)
    print(f'DOCX gerado: {OUT}')
    print(f'Parágrafos: {len(doc.paragraphs)} · Tabelas: {len(doc.tables)}')


if __name__ == '__main__':
    main()
