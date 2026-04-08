from __future__ import annotations

import io
import re
from typing import Literal

from docx import Document
from docx.oxml.ns import qn
from fpdf import FPDF

ReportFormat = Literal["txt", "pdf", "docx"]
ALLOWED_FORMATS: set[str] = {"txt", "pdf", "docx"}


def _strip_inline_markdown(text: str) -> str:
    t = text
    t = re.sub(r"!\[([^\]]*)\]\(([^)]+)\)", r"\1", t)
    t = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r"\1 (\2)", t)
    t = re.sub(r"`([^`]+)`", r"\1", t)
    t = re.sub(r"(\*\*|__)(.*?)\1", r"\2", t)
    t = re.sub(r"(\*|_)(.*?)\1", r"\2", t)
    t = re.sub(r"~~(.*?)~~", r"\1", t)
    t = re.sub(r"<[^>]+>", "", t)
    return t.strip()


def _is_table_separator(line: str) -> bool:
    s = line.strip()
    if not s:
        return False
    s = s.strip("|").strip()
    if not s:
        return False
    return all(part.strip().replace("-", "").replace(":", "") == "" for part in s.split("|"))


def _split_table_row(line: str) -> list[str]:
    s = line.strip().strip("|")
    return [_strip_inline_markdown(cell.strip()) for cell in s.split("|")]


def _markdown_to_blocks(markdown_text: str) -> list[tuple[str, object]]:
    blocks: list[tuple[str, object]] = []
    lines = markdown_text.splitlines()
    paragraph_buffer: list[str] = []
    i = 0
    in_code = False
    code_lines: list[str] = []

    def flush_paragraph() -> None:
        if paragraph_buffer:
            text = " ".join(part.strip() for part in paragraph_buffer if part.strip()).strip()
            if text:
                blocks.append(("paragraph", _strip_inline_markdown(text)))
            paragraph_buffer.clear()

    while i < len(lines):
        raw_line = lines[i]
        stripped = raw_line.strip()

        if in_code:
            if stripped.startswith("```"):
                blocks.append(("code", "\n".join(code_lines).rstrip()))
                code_lines = []
                in_code = False
            else:
                code_lines.append(raw_line)
            i += 1
            continue

        if stripped.startswith("```"):
            flush_paragraph()
            in_code = True
            i += 1
            continue

        if not stripped:
            flush_paragraph()
            i += 1
            continue

        heading_match = re.match(r"^(#{1,6})\s+(.*)$", stripped)
        if heading_match:
            flush_paragraph()
            level = len(heading_match.group(1))
            text = _strip_inline_markdown(heading_match.group(2).strip())
            blocks.append((f"h{level}", text))
            i += 1
            continue

        bullet_match = re.match(r"^[-*+]\s+(.*)$", stripped)
        if bullet_match:
            flush_paragraph()
            blocks.append(("bullet", _strip_inline_markdown(bullet_match.group(1).strip())))
            i += 1
            continue

        ordered_match = re.match(r"^\d+\.\s+(.*)$", stripped)
        if ordered_match:
            flush_paragraph()
            blocks.append(("ordered", _strip_inline_markdown(ordered_match.group(1).strip())))
            i += 1
            continue

        if "|" in stripped and i + 1 < len(lines) and _is_table_separator(lines[i + 1]):
            flush_paragraph()
            table_rows: list[list[str]] = []
            table_rows.append(_split_table_row(lines[i]))
            i += 2
            while i < len(lines):
                row_line = lines[i].strip()
                if not row_line or "|" not in row_line:
                    break
                if _is_table_separator(row_line):
                    i += 1
                    continue
                table_rows.append(_split_table_row(lines[i]))
                i += 1
            if table_rows:
                blocks.append(("table", table_rows))
            continue

        paragraph_buffer.append(stripped)
        i += 1

    flush_paragraph()
    if in_code and code_lines:
        blocks.append(("code", "\n".join(code_lines).rstrip()))

    return blocks


def _to_plain_text(markdown_text: str) -> bytes:
    return markdown_text.encode("utf-8")


def _to_pdf(markdown_text: str) -> bytes:
    pdf = FPDF(format="A4")
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    blocks = _markdown_to_blocks(markdown_text)
    if not blocks:
        blocks = [("paragraph", "No report content available.")]

    for block_type, content in blocks:
        if block_type.startswith("h") and len(block_type) == 2 and block_type[1].isdigit():
            text = str(content)
            level = int(block_type[1])
            size = max(12, 20 - (level * 2))
            pdf.set_font("Helvetica", "B", size)
            pdf.multi_cell(0, 8, text.encode("latin-1", "replace").decode("latin-1"))
            pdf.ln(1)
        elif block_type == "bullet":
            text = str(content)
            pdf.set_font("Helvetica", "", 11)
            pdf.multi_cell(0, 6, f"- {text}".encode("latin-1", "replace").decode("latin-1"))
        elif block_type == "ordered":
            text = str(content)
            pdf.set_font("Helvetica", "", 11)
            pdf.multi_cell(0, 6, f"1. {text}".encode("latin-1", "replace").decode("latin-1"))
        elif block_type == "code":
            text = str(content)
            pdf.set_font("Courier", "", 10)
            for line in text.splitlines() or [""]:
                pdf.multi_cell(0, 5, line.encode("latin-1", "replace").decode("latin-1"))
            pdf.ln(1)
        elif block_type == "table":
            rows = content if isinstance(content, list) else []
            pdf.set_font("Helvetica", "", 10)
            for row in rows:
                row_text = " | ".join(row)
                pdf.multi_cell(0, 6, row_text.encode("latin-1", "replace").decode("latin-1"))
            pdf.ln(1)
        else:
            text = str(content)
            pdf.set_font("Helvetica", "", 11)
            pdf.multi_cell(0, 6, text.encode("latin-1", "replace").decode("latin-1"))
            pdf.ln(1)

    data = pdf.output(dest="S")
    if isinstance(data, str):
        return data.encode("latin-1", "replace")
    return bytes(data)


def _set_run_monospace(run) -> None:
    run.font.name = "Courier New"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Courier New")


def _to_docx(markdown_text: str) -> bytes:
    document = Document()
    blocks = _markdown_to_blocks(markdown_text)

    if not blocks:
        document.add_paragraph("No report content available.")
    else:
        for block_type, content in blocks:
            if block_type.startswith("h") and len(block_type) == 2 and block_type[1].isdigit():
                level = int(block_type[1])
                level = max(1, min(9, level))
                document.add_heading(str(content), level=level)
            elif block_type == "bullet":
                document.add_paragraph(str(content), style="List Bullet")
            elif block_type == "ordered":
                document.add_paragraph(str(content), style="List Number")
            elif block_type == "code":
                p = document.add_paragraph()
                run = p.add_run(str(content))
                _set_run_monospace(run)
            elif block_type == "table":
                rows = content if isinstance(content, list) else []
                if not rows:
                    continue
                max_cols = max(len(r) for r in rows)
                table = document.add_table(rows=len(rows), cols=max_cols)
                for r_idx, row in enumerate(rows):
                    for c_idx in range(max_cols):
                        value = row[c_idx] if c_idx < len(row) else ""
                        table.cell(r_idx, c_idx).text = value
            else:
                document.add_paragraph(str(content))

    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def export_report(markdown_text: str, file_format: str, base_name: str) -> tuple[bytes, str, str]:
    fmt = (file_format or "txt").lower()
    if fmt not in ALLOWED_FORMATS:
        raise ValueError(f"Unsupported format: {file_format}")

    if fmt == "txt":
        data = _to_plain_text(markdown_text)
        media_type = "text/plain"
    elif fmt == "pdf":
        data = _to_pdf(markdown_text)
        media_type = "application/pdf"
    else:
        data = _to_docx(markdown_text)
        media_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

    filename = f"{base_name}.{fmt}"
    return data, media_type, filename
