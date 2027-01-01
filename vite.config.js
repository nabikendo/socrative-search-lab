import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    // A política de segurança das páginas recusa fontes "data:". Embutida, a menor fonte das fórmulas não carregava.
    assetsInlineLimit: (file) => (/\.(woff2?|ttf)$/.test(file) ? false : undefined),
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        professor: resolve(import.meta.dirname, 'professor.html'),
        prova: resolve(import.meta.dirname, 'prova.html'),
        projetor: resolve(import.meta.dirname, 'projetor.html'),
        quiz: resolve(import.meta.dirname, 'quiz.html'),
        'quiz-telao': resolve(import.meta.dirname, 'quiz-telao.html'),
        teste: resolve(import.meta.dirname, 'teste.html'),
        'vidro-piloto': resolve(import.meta.dirname, 'vidro-piloto.html'),
      },
    },
  },
  server: { proxy: { '/api': 'http://localhost:8080' } },
});
