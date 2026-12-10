"""Gera collections independentes a partir das pastas do arquivo principal."""

import json
from pathlib import Path


DIRECTORY = Path(__file__).resolve().parent
SOURCE = DIRECTORY / "quiz.postman_collection.json"
OUTPUTS = {
    "01 - Preparar jogo": "quiz-preparar.postman_collection.json",
    "02 - CRUD de questoes": "quiz-crud.postman_collection.json",
    "03 - Validacoes REST": "quiz-validacoes.postman_collection.json",
}


def main() -> None:
    source = json.loads(SOURCE.read_text(encoding="utf-8"))
    folders = {item["name"]: item for item in source["item"]}
    for name, filename in OUTPUTS.items():
        collection = {
            "info": {
                **source["info"],
                "name": f"Quiz em Tempo Real - {name}",
                "description": f"Fluxo independente: {name}. Execute a collection inteira no Runner.",
            },
            "item": [folders[name]],
            "variable": source["variable"],
        }
        (DIRECTORY / filename).write_text(
            json.dumps(collection, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )


if __name__ == "__main__":
    main()
