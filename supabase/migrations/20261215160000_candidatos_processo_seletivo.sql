-- Processo seletivo: pré-matrícula do candidato (área do candidato), ENEM ou redação de vestibular corrigida por IA
create table if not exists cand_config (
  id int primary key default 1 check (id = 1),
  nota_minima numeric(4,2) not null default 6,
  minutos int not null default 60,
  delay_minutos int not null default 15,
  min_caracteres int not null default 1200,
  enem_media_minima numeric(6,1) not null default 450,
  modelo_ia text not null default 'gpt-4.1-mini',
  criterios_extra text,
  email_ativo boolean not null default true,
  whatsapp_ativo boolean not null default false,
  whatsapp_template text
);
insert into cand_config (id) values (1) on conflict do nothing;

create table if not exists cand_candidatos (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  nome text not null, cpf text not null unique, email text not null, telefone text, nascimento date,
  oferta_slug text, polo_codigo text,
  forma_ingresso text check (forma_ingresso in ('enem', 'vestibular')),
  status text not null default 'inscrito' check (status in ('inscrito', 'aguardando_resultado', 'aprovado', 'reprovado')),
  enem_media numeric(6,1), enem_ano int, enem_arquivo text,
  enem_status text check (enem_status in ('em_analise', 'aprovado', 'reprovado')), enem_obs text,
  aprovado_em timestamptz, matricula_id uuid,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now()
);
create index if not exists cand_candidatos_status on cand_candidatos (status, criado_em desc);

create table if not exists cand_temas (
  id bigserial primary key,
  titulo text not null, proposta text,
  ativo boolean not null default true,
  usos int not null default 0,
  criado_em timestamptz not null default now()
);

create table if not exists cand_redacoes (
  id uuid primary key default gen_random_uuid(),
  candidato_id uuid not null references cand_candidatos(id) on delete cascade,
  tema_id bigint references cand_temas(id) on delete set null,
  tema_titulo text not null, tema_proposta text,
  sessao text not null,
  iniciada_em timestamptz not null default now(),
  limite_em timestamptz not null,
  ultimo_pulso timestamptz not null default now(),
  enviada_em timestamptz,
  texto text, caracteres int,
  status text not null default 'em_andamento' check (status in ('em_andamento', 'enviada', 'corrigida', 'abandonada', 'erro')),
  nota numeric(4,2), competencias jsonb, parecer text, resultado text check (resultado in ('aprovado', 'reprovado')),
  corrigida_em timestamptz, modelo text,
  liberar_em timestamptz, notificado_em timestamptz, notificacao jsonb,
  motivo_abandono text,
  criado_em timestamptz not null default now()
);
create index if not exists cand_redacoes_cand on cand_redacoes (candidato_id, criado_em desc);
create index if not exists cand_redacoes_pendentes on cand_redacoes (status, liberar_em) where status in ('enviada', 'corrigida');

do $$ declare t text; begin
  foreach t in array array['cand_config', 'cand_candidatos', 'cand_temas', 'cand_redacoes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_adm', t);
    execute format('create policy %I on public.%I for all using (public.is_admin()) with check (public.is_admin())', t || '_adm', t);
  end loop;
end $$;

insert into storage.buckets (id, name, public, file_size_limit) values ('candidatos', 'candidatos', false, 6291456) on conflict (id) do nothing;
drop policy if exists candidatos_admin on storage.objects;
create policy candidatos_admin on storage.objects for all to authenticated
  using (bucket_id = 'candidatos' and public.is_admin()) with check (bucket_id = 'candidatos' and public.is_admin());

alter table mat_ofertas add column if not exists exige_ingresso boolean not null default false;   -- exige candidato aprovado para matricular
alter table mat_matriculas add column if not exists candidato_id uuid references cand_candidatos(id) on delete set null;

insert into cand_temas (titulo, proposta)
select * from (values
  ('A importância da leitura na formação do cidadão', 'Ler amplia o vocabulário, o senso crítico e a capacidade de compreender o mundo. Ainda assim, muitas pessoas leem pouco no dia a dia.'),
  ('O uso consciente da internet e das redes sociais', 'As redes aproximam pessoas e informações, mas o uso sem equilíbrio pode causar distração, ansiedade e desinformação.'),
  ('Os desafios da mobilidade urbana nas grandes cidades', 'Deslocar-se com segurança e rapidez é um desafio para quem vive em cidades grandes, com trânsito intenso e transporte coletivo limitado.'),
  ('A importância do voluntariado para a sociedade', 'Ações voluntárias ajudam comunidades e também transformam quem participa delas.'),
  ('Educação financeira desde a infância', 'Aprender a planejar, poupar e consumir com responsabilidade desde cedo contribui para uma vida adulta mais equilibrada.'),
  ('O papel da família na educação dos filhos', 'Além da escola, a família é a primeira referência de valores, hábitos e afeto na vida de uma pessoa.'),
  ('O esporte como instrumento de saúde e integração', 'A prática esportiva melhora a saúde física e mental e aproxima pessoas de diferentes origens.'),
  ('Os efeitos do uso excessivo de telas na saúde', 'Celulares, computadores e televisões fazem parte da rotina, mas o tempo excessivo diante deles pode prejudicar sono, atenção e convivência.'),
  ('A importância da preservação da água', 'A água é essencial à vida, e seu uso consciente depende de ações de governos, empresas e de cada pessoa.'),
  ('Como a música contribui para a formação humana', 'A música estimula emoções, memória e criatividade, e está presente em todas as culturas.'),
  ('O desafio de equilibrar trabalho e vida pessoal', 'Cumprir responsabilidades profissionais sem abrir mão de descanso, família e lazer é uma busca de muitos trabalhadores.'),
  ('A importância do sono e dos hábitos saudáveis', 'Dormir bem, alimentar-se com equilíbrio e movimentar-se influenciam o desempenho nos estudos e no trabalho.'),
  ('O valor da amizade na vida em sociedade', 'Amizades sinceras oferecem apoio, alegria e crescimento pessoal ao longo de toda a vida.'),
  ('Reciclagem e consumo consciente', 'Reduzir o desperdício e reaproveitar materiais ajuda a diminuir o lixo e a preservar recursos naturais.'),
  ('O papel da escola na formação de valores', 'Além de ensinar conteúdos, a escola contribui para a convivência, o respeito e a responsabilidade.'),
  ('Os benefícios da gratidão no dia a dia', 'Reconhecer o que há de bom na vida e agradecer melhora relações e favorece o bem-estar.'),
  ('A importância do trabalho em equipe', 'Poucos objetivos são alcançados sozinhos: cooperação, comunicação e respeito às diferenças fazem a diferença nos resultados.'),
  ('A tecnologia como aliada na aprendizagem', 'Cursos online, aplicativos e vídeos permitem estudar em qualquer lugar, mas exigem disciplina e orientação.'),
  ('O cuidado com os idosos e o papel da comunidade', 'Com o aumento da expectativa de vida, cuidar bem dos idosos é uma tarefa da família, da sociedade e das instituições.'),
  ('A importância de ter metas e planejamento para o futuro', 'Definir objetivos e organizar passos para alcançá-los ajuda a transformar sonhos em realidade.'),
  ('Como a empatia melhora a convivência', 'Colocar-se no lugar do outro ajuda a evitar conflitos e a construir ambientes mais acolhedores.'),
  ('O desenvolvimento de pequenos negócios nas comunidades', 'Pequenos empreendimentos geram renda, empregos e fortalecem a economia local.'),
  ('A importância do descanso e do lazer', 'Momentos de pausa, convivência e diversão são necessários para a saúde e a produtividade das pessoas.'),
  ('Segurança digital e o cuidado com informações pessoais', 'Senhas, dados e documentos circulam na internet, e proteger essas informações é cada vez mais importante.'),
  ('A educação no trânsito e a construção de uma cultura de respeito', 'Acidentes de trânsito podem ser reduzidos com atenção, respeito às regras e educação desde cedo.')
) v(titulo, proposta)
where not exists (select 1 from cand_temas);

alter table cand_candidatos add column if not exists base_url text;   -- domínio de onde veio a inscrição (link da área do candidato nos avisos)
