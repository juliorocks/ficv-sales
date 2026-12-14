-- Polos: dados públicos para o mapa do site + cadastro inicial dos 10 polos.
-- Padrão: nome "Polo <Cidade>/<UF>", código do link "<uf>-<cidade>" (minúsculo, sem acento).
alter table polos
    add column if not exists publicar_site boolean not null default false,
    add column if not exists latitude numeric(9,6),
    add column if not exists longitude numeric(9,6),
    add column if not exists site_endereco text,
    add column if not exists site_telefone text,
    add column if not exists site_whatsapp text,
    add column if not exists site_email text,
    add column if not exists site_horario text,
    add column if not exists site_descricao text;
create index if not exists polos_uf_cidade_idx on polos(uf, cidade);

insert into polos (codigo, nome, cidade, uf, latitude, longitude, publicar_site, comissao_tipo, comissao_valor, comissao_base, repasse_dias)
select v.codigo, 'Polo ' || v.cidade || '/' || v.uf, v.cidade, v.uf, v.lat, v.lng, true, 'percentual', 10, 'contrato', 30
from (values
    ('sp-sao-paulo',        'São Paulo',      'SP', -23.550520, -46.633308),
    ('pe-recife',           'Recife',         'PE',  -8.047562, -34.877000),
    ('al-maceio',           'Maceió',         'AL',  -9.665800, -35.735300),
    ('rn-natal',            'Natal',          'RN',  -5.794500, -35.211000),
    ('am-manaus',           'Manaus',         'AM',  -3.119000, -60.021700),
    ('sc-joinville',        'Joinville',      'SC', -26.304500, -48.848700),
    ('sp-marilia',          'Marília',        'SP', -22.213900, -49.945800),
    ('sp-santo-andre',      'Santo André',    'SP', -23.663900, -46.538300),
    ('es-vila-velha',       'Vila Velha',     'ES', -20.329700, -40.292500),
    ('pb-campina-grande',   'Campina Grande', 'PB',  -7.230700, -35.881100)
) as v(codigo, cidade, uf, lat, lng)
on conflict (codigo) do nothing;
