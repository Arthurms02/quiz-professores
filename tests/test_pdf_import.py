import io
import unittest

from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from app.main import app
from app.pdf_import import parse_text
from app.state import state


def sample_pdf() -> bytes:
    writer = PdfWriter()
    page = writer.add_blank_page(width=600, height=800)
    font = DictionaryObject({
        NameObject("/Type"): NameObject("/Font"),
        NameObject("/Subtype"): NameObject("/Type1"),
        NameObject("/BaseFont"): NameObject("/Helvetica"),
    })
    font_ref = writer._add_object(font)
    page[NameObject("/Resources")] = DictionaryObject({
        NameObject("/Font"): DictionaryObject({NameObject("/F1"): font_ref}),
    })
    lines = ["QUESTAO 1", "Texto de apoio para leitura.", "Qual e a resposta?", "A) Um", "B) Dois", "C) Tres", "D) Quatro", "E) Cinco", "GABARITO", "1 - E"]
    def literal(line: str) -> str:
        escaped = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        return f"({escaped}) Tj T*"

    commands = "BT /F1 12 Tf 14 TL 50 750 Td " + " ".join(literal(line) for line in lines) + " ET"
    stream = DecodedStreamObject()
    stream.set_data(commands.encode("ascii"))
    page[NameObject("/Contents")] = writer._add_object(stream)
    output = io.BytesIO()
    writer.write(output)
    return output.getvalue()


class PdfImportTest(unittest.TestCase):
    def setUp(self) -> None:
        state.rooms.clear()
        state.teacher_sessions.clear()

    def test_parse_text_five_options_and_answer_key(self) -> None:
        text = """QUESTÃO 01
Texto de apoio sobre o tema.

Qual é a melhor conclusão?
A) Primeira opção
B) Segunda opção
C) Terceira opção
D) Quarta opção
E) Quinta opção
\f
QUESTÃO 02
Outro enunciado.
A) Um
B) Dois
C) Três
D) Quatro
Resposta: B
GABARITO
1 - E
"""
        result = parse_text(text, pages=2)
        self.assertEqual(len(result.questions), 2)
        self.assertEqual(result.questions[0].indice_correto, 4)
        self.assertEqual(len(result.questions[0].opcoes), 5)
        self.assertIn("Qual é a melhor conclusão?", result.questions[0].enunciado)
        self.assertEqual(result.questions[1].source_page, 2)
        self.assertEqual(result.questions[1].indice_correto, 1)

    def test_import_endpoint_returns_editable_drafts_without_saving(self) -> None:
        with TestClient(app) as client:
            token = client.post("/auth/login", json={"username": "admin", "password": "1234"}).json()["token"]
            headers = {"Authorization": f"Bearer {token}"}
            code = client.post("/rooms", headers=headers).json()["code"]
            response = client.post(
                f"/rooms/{code}/questions/import-pdf",
                headers=headers,
                files={"file": ("questoes.pdf", sample_pdf(), "application/pdf")},
            )
            self.assertEqual(response.status_code, 200, response.text)
            draft = response.json()["questions"][0]
            self.assertEqual(len(draft["opcoes"]), 5)
            self.assertEqual(draft["indice_correto"], 4)
            self.assertEqual(client.get(f"/rooms/{code}/questions", headers=headers).json(), [])
            self.assertEqual(
                client.post(f"/rooms/{code}/questions/import-pdf", headers=headers, files={"file": ("erro.pdf", b"not a pdf", "application/pdf")}).status_code,
                415,
            )

    def test_missing_answer_key_requires_review_and_scanned_pdf_is_rejected(self) -> None:
        result = parse_text("QUESTAO 3\nPergunta longa.\nA) Um\nB) Dois\nC) Três\nD) Quatro")
        self.assertIsNone(result.questions[0].indice_correto)
        self.assertTrue(result.questions[0].warnings)
        blank = PdfWriter()
        blank.add_blank_page(width=600, height=800)
        buffer = io.BytesIO()
        blank.write(buffer)
        with TestClient(app) as client:
            token = client.post("/auth/login", json={"username": "admin", "password": "1234"}).json()["token"]
            headers = {"Authorization": f"Bearer {token}"}
            code = client.post("/rooms", headers=headers).json()["code"]
            response = client.post(
                f"/rooms/{code}/questions/import-pdf",
                headers=headers,
                files={"file": ("escaneado.pdf", buffer.getvalue(), "application/pdf")},
            )
            self.assertEqual(response.status_code, 422)
            self.assertIn("OCR", response.json()["detail"])

    def test_enem_alternatives_without_punctuation(self) -> None:
        result = parse_text("QUESTÃO 12\nLeia o texto e responda.\nA primeira frase é parte do enunciado.\nA  Opção um\nB  Opção dois\nC  Opção três\nD  Opção quatro\nE  Opção cinco\nGABARITO\n12 E")
        self.assertEqual(len(result.questions), 1)
        self.assertEqual(result.questions[0].opcoes[4], "Opção cinco")
        self.assertEqual(result.questions[0].indice_correto, 4)


if __name__ == "__main__":
    unittest.main()
