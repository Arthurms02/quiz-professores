"""Extração conservadora de questões textuais de PDFs para revisão pelo professor."""

import re
from io import BytesIO

from pypdf import PdfReader
from pypdf.errors import PdfReadError

from app.models import ImportedQuestionDraft, PdfImportResult


QUESTION_LABEL = re.compile(r"(?im)^[ \t]*QUEST[AÃ]O[ \t]+(\d{1,3})[ \t]*[.):-]?[ \t]*")
NUMBERED_LABEL = re.compile(r"(?m)^[ \t]*(\d{1,3})[.)][ \t]+")
OPTION_LABEL = re.compile(r"(?im)^[ \t]*(?:\(([A-E])\)|([A-E])[).:\-–]|([A-E])(?=[ \t]+|$))[ \t]*")
ANSWER_LINE = re.compile(r"(?im)^[ \t]*(?:RESPOSTA|GABARITO)[ \t]*[:\-][ \t]*([A-E])[ \t]*$")
KEY_PAIR = re.compile(r"(?i)(?:QUEST[AÃ]O[ \t]*)?(\d{1,3})[ \t]*[.):-]?[ \t]*([A-E])\b")
KEY_HEADING = re.compile(r"(?im)^[ \t]*GABARITO[ \t]*$")


def format_fragment(fragment: str) -> str:
    paragraphs: list[str] = []
    current: list[str] = []
    for raw_line in fragment.replace("\f", "\n").splitlines():
        line = re.sub(r"[ \t]+", " ", raw_line).strip()
        if line:
            current.append(line)
        elif current:
            paragraphs.append(" ".join(current))
            current = []
    if current:
        paragraphs.append(" ".join(current))
    return "\n\n".join(paragraphs).strip()


def parse_question_block(block: str, number: str, page: int, answer_key: dict[str, int]) -> ImportedQuestionDraft | None:
    local_answer = ANSWER_LINE.search(block)
    if local_answer:
        block = ANSWER_LINE.sub("", block)
    markers = list(OPTION_LABEL.finditer(block))
    sequence_start = None
    for index in range(len(markers) - 3):
        if [(match.group(1) or match.group(2) or match.group(3)).upper() for match in markers[index:index + 4]] == list("ABCD"):
            sequence_start = index
            break
    if sequence_start is None:
        return None

    selected = markers[sequence_start:sequence_start + 4]
    if len(markers) > sequence_start + 4 and (markers[sequence_start + 4].group(1) or markers[sequence_start + 4].group(2) or markers[sequence_start + 4].group(3)).upper() == "E":
        selected.append(markers[sequence_start + 4])

    enunciado = format_fragment(block[:selected[0].start()])
    opcoes = [
        format_fragment(block[marker.end():selected[index + 1].start() if index + 1 < len(selected) else len(block)])
        for index, marker in enumerate(selected)
    ]
    if not enunciado or any(not option for option in opcoes):
        return None

    warnings: list[str] = []
    if len(enunciado) > 20000:
        enunciado = enunciado[:20000].rstrip()
        warnings.append("Enunciado encurtado para 20.000 caracteres; confira o texto.")
    for index, option in enumerate(opcoes):
        if len(option) > 5000:
            opcoes[index] = option[:5000].rstrip()
            warnings.append(f"Alternativa {'ABCDE'[index]} encurtada; confira o texto.")
    correct = ord(local_answer.group(1).upper()) - ord("A") if local_answer else answer_key.get(str(int(number)))
    if correct is not None and correct >= len(opcoes):
        warnings.append("Gabarito do PDF aponta para uma alternativa ausente; selecione a correta.")
        correct = None
    if correct is None:
        warnings.append("Gabarito não identificado; selecione a alternativa correta.")
    return ImportedQuestionDraft(
        source_page=page,
        source_number=number,
        enunciado=enunciado,
        opcoes=opcoes,
        indice_correto=correct,
        warnings=warnings,
    )


def parse_text(text: str, pages: int = 1) -> PdfImportResult:
    warnings: list[str] = []
    key_match = KEY_HEADING.search(text)
    question_text = text[:key_match.start()] if key_match else text
    answer_text = text[key_match.end():] if key_match else ""
    answer_key = {str(int(number)): ord(letter.upper()) - ord("A") for number, letter in KEY_PAIR.findall(answer_text)}
    labels = list(QUESTION_LABEL.finditer(question_text))
    if not labels:
        labels = list(NUMBERED_LABEL.finditer(question_text))
    questions: list[ImportedQuestionDraft] = []
    skipped = 0
    for index, label in enumerate(labels):
        end = labels[index + 1].start() if index + 1 < len(labels) else len(question_text)
        block = question_text[label.end():end]
        page = question_text[:label.start()].count("\f") + 1
        draft = parse_question_block(block, label.group(1), page, answer_key)
        if draft:
            questions.append(draft)
        else:
            skipped += 1
    if skipped:
        warnings.append(f"{skipped} bloco(s) de questão ignorado(s) porque as alternativas A a D não foram reconhecidas.")
    if not questions:
        warnings.append("Nenhuma questão com quatro ou cinco alternativas foi identificada.")
    return PdfImportResult(questions=questions, pages=pages, warnings=warnings)


def parse_pdf(content: bytes) -> PdfImportResult:
    try:
        reader = PdfReader(BytesIO(content), strict=False)
        if reader.is_encrypted:
            raise ValueError("O PDF está protegido por senha.")
        if len(reader.pages) > 80:
            raise ValueError("O PDF pode ter até 80 páginas.")
        page_texts: list[str] = []
        empty_pages = 0
        for page in reader.pages:
            text = page.extract_text() or ""
            page_texts.append(text)
            if not text.strip():
                empty_pages += 1
            if sum(len(part) for part in page_texts) > 500000:
                raise ValueError("O PDF contém texto demais para importar de uma vez.")
    except (PdfReadError, OSError, TypeError) as error:
        raise ValueError("Não foi possível ler o PDF. Verifique se o arquivo é válido.") from error
    if not any(part.strip() for part in page_texts):
        raise ValueError("O PDF não contém texto selecionável. PDFs escaneados precisam passar por OCR antes da importação.")
    result = parse_text("\n\f\n".join(page_texts), pages=len(page_texts))
    if empty_pages:
        result.warnings.append(f"{empty_pages} página(s) sem texto selecionável. Imagens e diagramas não são importados.")
    return result
