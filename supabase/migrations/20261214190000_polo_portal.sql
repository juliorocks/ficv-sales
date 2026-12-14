-- Portal do polo com login próprio: usuários do polo (auth.users sem perfil do CRM) e RPCs do próprio polo.
create table if not exists polo_usuarios (
    user_id uuid primary key references auth.users(id) on delete cascade,
    polo_id uuid not null references polos(id) on delete cascade,
    nome text not null,
    email text not null,
    ativo boolean not null default true,
    ultimo_acesso timestamptz,
    criado_em timestamptz not null default now()
);
create index if not exists polo_usuarios_polo_idx on polo_usuarios(polo_id);
alter table polo_usuarios enable row level security;
drop policy if exists polo_usuarios_admin on polo_usuarios;
create policy polo_usuarios_admin on polo_usuarios for all using (is_admin()) with check (is_admin());

-- polo do usuário logado (nulo se não for usuário de polo ativo de um polo ativo)
create or replace function polo_do_usuario() returns uuid
language sql stable security definer set search_path = public as $$
    select u.polo_id from polo_usuarios u join polos p on p.id = u.polo_id
    where u.user_id = auth.uid() and u.ativo and p.ativo
$$;
revoke all on function polo_do_usuario() from public, anon;
grant execute on function polo_do_usuario() to authenticated;

create or replace function polo_meu_painel() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_polo uuid := polo_do_usuario(); po polos%rowtype; v_user polo_usuarios%rowtype; r jsonb;
begin
    if v_polo is null then raise exception 'SEM_ACESSO' using errcode = '42501'; end if;
    select * into po from polos where id = v_polo;
    select * into v_user from polo_usuarios where user_id = auth.uid();
    update polo_usuarios set ultimo_acesso = now() where user_id = auth.uid() and (ultimo_acesso is null or ultimo_acesso < now() - interval '1 hour');
    select jsonb_build_object(
        'usuario', jsonb_build_object('nome', v_user.nome, 'email', v_user.email),
        'polo', jsonb_build_object('nome', po.nome, 'codigo', po.codigo, 'cidade', po.cidade, 'uf', po.uf, 'meta_mensal', po.meta_mensal,
            'comissao_tipo', po.comissao_tipo, 'comissao_valor', po.comissao_valor, 'comissao_base', po.comissao_base, 'repasse_dias', po.repasse_dias,
            'pix_chave', po.pix_chave, 'banco', po.banco, 'agencia', po.agencia, 'conta', po.conta),
        'ofertas', coalesce((select jsonb_agg(jsonb_build_object('slug', o.slug, 'nome', o.nome, 'nivel', o.nivel, 'modalidade', o.modalidade,
                'semestre', o.semestre_letivo, 'valor_parcela', o.valor_parcela, 'parcelas', o.num_parcelas) order by o.nome)
            from mat_ofertas o where o.ativo and o.slug is not null), '[]'::jsonb),
        'materiais', coalesce((select jsonb_agg(to_jsonb(m) order by m.destaque desc, m.ordem, m.criado_em desc) from (
                select id, titulo, descricao, categoria, tipo, arquivo_path, nome_arquivo, mime, tamanho, url, inicio, fim, destaque, ordem, criado_em
                from polo_materiais where ativo and (polo_id is null or polo_id = v_polo)
                and (inicio is null or inicio <= current_date) and (fim is null or fim >= current_date)) m), '[]'::jsonb),
        'vendas', coalesce((select jsonb_agg(jsonb_build_object('numero', x.numero, 'status', x.status, 'criado_em', x.criado_em, 'pago_em', x.pago_em,
                'aluno', split_part(trim(coalesce(x.aluno->>'nome','')), ' ', 1), 'curso', coalesce(x.condicoes->'oferta'->>'curso',''),
                'comissao', case when c.id is null then null else jsonb_build_object('valor', c.valor, 'status', c.status, 'pago_em', c.pago_em) end)
                order by x.criado_em desc)
            from (select * from mat_matriculas where polo_id = v_polo order by criado_em desc limit 300) x
            left join polo_comissoes c on c.matricula_id = x.id), '[]'::jsonb),
        'resumo', jsonb_build_object(
            'a_conferir', coalesce((select sum(valor) from polo_comissoes where polo_id = v_polo and status = 'a_conferir'), 0),
            'aprovada', coalesce((select sum(valor) from polo_comissoes where polo_id = v_polo and status = 'aprovada'), 0),
            'paga', coalesce((select sum(valor) from polo_comissoes where polo_id = v_polo and status = 'paga'), 0))
    ) into r;
    return r;
end $$;
revoke all on function polo_meu_painel() from public, anon;
grant execute on function polo_meu_painel() to authenticated;

create or replace function polo_meu_baixar(p_material uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_polo uuid := polo_do_usuario();
begin
    if v_polo is null then raise exception 'SEM_ACESSO' using errcode = '42501'; end if;
    update polo_materiais set downloads = downloads + 1 where id = p_material and ativo and (polo_id is null or polo_id = v_polo);
end $$;
revoke all on function polo_meu_baixar(uuid) from public, anon;
grant execute on function polo_meu_baixar(uuid) to authenticated;

-- o próprio polo atualiza onde quer receber (a equipe vê no cadastro e na conta a pagar)
create or replace function polo_meus_dados_salvar(p_pix text, p_banco text, p_agencia text, p_conta text) returns void
language plpgsql security definer set search_path = public as $$
declare v_polo uuid := polo_do_usuario();
begin
    if v_polo is null then raise exception 'SEM_ACESSO' using errcode = '42501'; end if;
    update polos set pix_chave = nullif(trim(p_pix), ''), banco = nullif(trim(p_banco), ''), agencia = nullif(trim(p_agencia), ''), conta = nullif(trim(p_conta), '') where id = v_polo;
end $$;
revoke all on function polo_meus_dados_salvar(text, text, text, text) from public, anon;
grant execute on function polo_meus_dados_salvar(text, text, text, text) to authenticated;
