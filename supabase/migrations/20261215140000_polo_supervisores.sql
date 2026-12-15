-- Cadastro de supervisores, vinculados aos polos (um supervisor pode cuidar de vários polos)
create table if not exists polo_supervisores (
    id uuid primary key default gen_random_uuid(),
    nome text not null,
    email text,
    whatsapp text,
    foto text,
    ativo boolean not null default true,
    criado_em timestamptz not null default now()
);
alter table polo_supervisores enable row level security;
drop policy if exists polo_supervisores_admin on polo_supervisores;
create policy polo_supervisores_admin on polo_supervisores for all using (is_admin()) with check (is_admin());
alter table polos add column if not exists supervisor_id uuid references polo_supervisores(id) on delete set null;

-- leva para o cadastro o que já tinha sido digitado direto no polo
with novos as (
    insert into polo_supervisores (nome, email, whatsapp, foto)
    select distinct on (lower(trim(supervisor_nome)), lower(coalesce(supervisor_email, ''))) trim(supervisor_nome), supervisor_email, supervisor_whatsapp, supervisor_foto
    from polos where nullif(trim(coalesce(supervisor_nome, '')), '') is not null and supervisor_id is null
    returning id, nome, email
)
update polos p set supervisor_id = n.id from novos n
where p.supervisor_id is null and lower(trim(p.supervisor_nome)) = lower(n.nome) and lower(coalesce(p.supervisor_email, '')) = lower(coalesce(n.email, ''));

create or replace function polo_meu_painel() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_polo uuid := polo_do_usuario(); po polos%rowtype; v_user polo_usuarios%rowtype; sup polo_supervisores%rowtype; r jsonb;
begin
    if v_polo is null then raise exception 'SEM_ACESSO' using errcode = '42501'; end if;
    select * into po from polos where id = v_polo;
    select * into v_user from polo_usuarios where user_id = auth.uid();
    select * into sup from polo_supervisores where id = po.supervisor_id and ativo;
    update polo_usuarios set ultimo_acesso = now() where user_id = auth.uid() and (ultimo_acesso is null or ultimo_acesso < now() - interval '1 hour');
    select jsonb_build_object(
        'usuario', jsonb_build_object('nome', v_user.nome, 'email', v_user.email),
        'polo', jsonb_build_object('nome', po.nome, 'codigo', po.codigo, 'cidade', po.cidade, 'uf', po.uf, 'meta_mensal', po.meta_mensal,
            'comissao_tipo', po.comissao_tipo, 'comissao_valor', po.comissao_valor, 'comissao_base', po.comissao_base, 'repasse_dias', po.repasse_dias,
            'pix_chave', po.pix_chave, 'banco', po.banco, 'agencia', po.agencia, 'conta', po.conta,
            'banner', po.site_capa_path, 'supervisor_nome', sup.nome, 'supervisor_email', sup.email,
            'supervisor_whatsapp', sup.whatsapp, 'supervisor_foto', sup.foto),
        'ofertas', coalesce((select jsonb_agg(jsonb_build_object('slug', o.slug, 'nome', o.nome, 'nivel', o.nivel, 'modalidade', o.modalidade,
                'semestre', o.semestre_letivo, 'valor_parcela', o.valor_parcela, 'parcelas', o.num_parcelas) order by o.nome)
            from mat_ofertas o where o.ativo and o.slug is not null), '[]'::jsonb),
        'materiais', coalesce((select jsonb_agg(to_jsonb(m) order by m.destaque desc, m.ordem, m.criado_em desc) from (
                select id, titulo, descricao, categoria, pasta, tipo, arquivo_path, nome_arquivo, mime, tamanho, miniatura_path, url, inicio, fim, destaque, ordem, criado_em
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
