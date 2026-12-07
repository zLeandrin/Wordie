# Wordie

Jogo solo de caça-palavras inspirado em Boggle, com visual minimalista inspirado em Persona 3. Feito para rodar no navegador de celular e PC como PWA (funciona offline após o primeiro acesso).

## Como jogar localmente
```bash
python -m http.server 8000
```
Depois acesse `http://localhost:8000`.

## Ajustar dicionário
- Forçar palavras válidas: adicione em `tools/extras.txt` (uma por linha, sem acento e minúscula).
- Bloquear palavras indesejadas: adicione em `tools/bloqueadas.txt`.
- Regerar `palavras.txt`:
  ```bash
  node tools/gerar_palavras.js
  ```
