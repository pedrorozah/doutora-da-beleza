# Claude Code Guidelines

Consulte e siga rigorosamente as diretrizes em:
- [AGENTS.md](AGENTS.md) (regras globais de conduta e validação)
- [painel-clinica/AGENTS.md](painel-clinica/AGENTS.md) (diretrizes técnicas da aplicação Python/SQLite)
- [site-institucional/AGENTS.md](site-institucional/AGENTS.md) (diretrizes técnicas da landing page Astro 5/Tailwind)

Comandos de validação e testes:
```bash
# Backend e Painel da Clínica
cd painel-clinica && python3 -m unittest -v test_server.py

# Site Institucional (Compilação e Integridade Estática)
cd site-institucional && export PATH="$HOME/.nvm/versions/node/v22.23.3/bin:$PATH" && npm run build
```


Interfaces do painel: consulte `painel-clinica/docs/UI.md` e reutilize `js/ui.js` / `css/components.css`. Avaliação e vitrine: siga o contrato compartilhado e o mapa de `site-institucional/AGENTS.md`.
