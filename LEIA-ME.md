# Atualização do site – painel com edição total

## Como instalar
1. Copie estes arquivos para dentro da pasta do projeto, substituindo os existentes (mantenha `img/`, `bs/`, `css/style.css` e `js/firebase-init.js` como estão).
2. **Apague** os arquivos que não são mais usados:
   - `css/mc.css`, `css/projetos.css`
   - `js/carrega-galeria.js`, `js/carrega-lista-projetos.js`, `js/carrega-projetos.js`, `js/carrossel-projetos.js`
3. No Firebase Console → Firestore Database → Regras: cole o conteúdo de `js/firestore.rules`,
   **troque `TROQUE-PELO-SEU-EMAIL@exemplo.com` pelo e-mail que você usa no painel** e publique.
4. Abra `admin.html`, entre e clique em **"Importar o conteúdo atual do site"** (uma única vez).
   Isso copia para o novo modelo: página inicial, projetos, Mais Ciência, menu, rodapé, além dos
   projetos e fotos que já estavam no Firebase. Nada do que existe no banco é apagado.

## O que o admin pode fazer
- Páginas: criar, renomear, reordenar (muda a ordem no menu), esconder do menu, despublicar, excluir.
- Seções: adicionar (9 tipos), editar, reordenar, ocultar, duplicar, excluir.
- Cards, fotos, informações, blocos de texto, vídeos: adicionar, editar, reordenar, excluir.
- Textos com formatação (negrito, itálico, listas, subtítulo, links) e imagens (envio do computador ou endereço).
- Menu (links extras), rodapé, nome/logo e cores do site.

## Endereços
- Página inicial: `index.html` • outras páginas: `index.html?p=endereco-da-pagina`
- `pjt.html` e `mciencia.html` continuam funcionando (redirecionam).
