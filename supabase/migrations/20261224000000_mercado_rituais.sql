-- Mercado: a categoria Rituais, na compra e na venda. A mesma linha está em CATEGORIAS (js/mercado-vistas.js),
-- e o desenho em img/mercado/calice.svg. As regras não mudam: promessa de resultado e trabalho contra alguém
-- continuam fora (regras-do-mercado.html e mercado_alertas).
do $$
begin
  if not exists (select 1 from mercado_categorias where slug = 'rituais') then
    update mercado_categorias set ordem = ordem + 1 where ordem >= 3;
    insert into mercado_categorias (slug, nome, cor, arte, termos, titulo, resumo, texto, ordem) values
    ('rituais', 'Rituais', '#3B3F4A', 'calice', 'ritual rituais rito cerimonia cerimonias celebracao celebrante consagracao bencao magia',
     'Rituais ao vivo e por encomenda', 'Rituais por vídeo na hora marcada ou feitos por encomenda, com registro do que foi feito e bancas conferidas pela equipe.',
     '[{"t":"Como recebo um ritual?","p":"O anúncio diz como é. Você participa por vídeo na hora marcada, ou a pessoa faz e manda fotos, áudio ou um relato. O dinheiro fica guardado na Ágora até a entrega."},{"t":"Um ritual garante resultado?","p":"Não. O Mercado não aceita anúncio que prometa resultado, cura ou ganho financeiro."},{"t":"O que não entra?","p":"Trabalho para trazer alguém de volta, amarrar, afastar ou prejudicar outra pessoa. A equipe confere cada anúncio antes de ele ir ao ar."}]', 3);
  end if;
end $$;
