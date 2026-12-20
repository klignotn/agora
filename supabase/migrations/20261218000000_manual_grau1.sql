-- Manual do Grau I (Grimório dos Sete Selos, Livro I), lido em manual.html.
-- Dois arquivos no bucket privado "textos", enviados pela equipe:
--   manual/grau-1-previa.pdf  as 16 primeiras páginas, para quem tem conta;
--   manual/grau-1.pdf         o livro inteiro, para quem assina (em qualquer grau) e para a equipe.
-- As outras policies do bucket continuam iguais: can_read_text_file() não conhece estes caminhos.

drop policy if exists "manual: prévia para quem tem conta" on storage.objects;
create policy "manual: prévia para quem tem conta" on storage.objects for select to authenticated
  using (bucket_id = 'textos' and name = 'manual/grau-1-previa.pdf');

drop policy if exists "manual: completo para assinantes" on storage.objects;
create policy "manual: completo para assinantes" on storage.objects for select to authenticated
  using (bucket_id = 'textos' and name = 'manual/grau-1.pdf' and (select public.has_active_subscription()));
