-- =====================================================================
-- Pausa da assinatura, parte 1: o estado "pausado".
--
-- Fica num arquivo só dele porque o Postgres não deixa usar um valor novo de enum na mesma transação
-- em que ele foi criado, e a parte 2 (20261204000100_assinantes.sql) já usa 'pausado' nas funções.
-- Rode este arquivo primeiro, sozinho, e depois a parte 2.
-- =====================================================================

alter type member_status add value if not exists 'pausado';
