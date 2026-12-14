-- Remuneração padrão dos polos (material comercial "retorno sobre o investimento"):
-- graduação 30% e pós-graduação 70%, ambos sobre a matrícula (valor da matrícula; sem ele, a 1ª parcela).
update polos set comissao_tipo = 'percentual', comissao_valor = 30, comissao_base = 'matricula' where codigo in
 ('sp-sao-paulo','pe-recife','al-maceio','rn-natal','am-manaus','sc-joinville','sp-marilia','sp-santo-andre','es-vila-velha','pb-campina-grande');
insert into polo_regras (polo_id, curso_chave, nivel, tipo, valor, base)
select p.id, null, 'pos', 'percentual', 70, 'matricula' from polos p
where p.codigo in ('sp-sao-paulo','pe-recife','al-maceio','rn-natal','am-manaus','sc-joinville','sp-marilia','sp-santo-andre','es-vila-velha','pb-campina-grande')
  and not exists (select 1 from polo_regras r where r.polo_id = p.id and r.nivel = 'pos' and r.curso_chave is null);
