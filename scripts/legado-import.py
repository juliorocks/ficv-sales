#!/usr/bin/env python3
"""Importa o histórico antigo (Prime e Sponte antigo) para public.ac_historico_legado e casa com ac_alunos.

Uso: python3 -I scripts/legado-import.py <pasta com os xlsx> [--gravar]
Sem --gravar só simula e imprime o relatório. Precisa de openpyxl. Lê SUPABASE_SERVICE_ROLE_KEY do .env.local.
Casamento (do mais para o menos seguro): id (AlunoID do Sponte + nome igual) > ra > nome único >
nome + curso (desempate) > nome + mesmo CPF > ambíguo/sem casamento (fica sem aluno_id, com sugestões).
"""
import sys, re, json, hashlib, unicodedata, collections, urllib.request
from pathlib import Path
import openpyxl

PASTA = Path(sys.argv[1]); GRAVAR = "--gravar" in sys.argv
env = {}
for l in open(Path(__file__).resolve().parent.parent / ".env.local"):
    if "=" in l and not l.startswith("#"):
        k, v = l.strip().split("=", 1); env[k] = v.strip('"\'')
URL, KEY = env["VITE_SUPABASE_URL"], env["SUPABASE_SERVICE_ROLE_KEY"]
H = {"apikey": KEY, "Authorization": "Bearer " + KEY, "Content-Type": "application/json"}

def api(path, method="GET", body=None, extra=None):
    h = dict(H); h.update(extra or {})
    req = urllib.request.Request(f"{URL}/rest/v1/{path}", data=json.dumps(body).encode() if body is not None else None, headers=h, method=method)
    return json.load(urllib.request.urlopen(req, timeout=120)) if method == "GET" else urllib.request.urlopen(req, timeout=120).read()

def todos(tabela, cols):
    out, off = [], 0
    while True:
        d = api(f"{tabela}?select={cols}&order={cols.split(',')[0]}&limit=1000&offset={off}")
        out += d; off += 1000
        if len(d) < 1000: return out

def norm(s):
    s = unicodedata.normalize("NFD", str(s or "")); s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[^A-Za-z ]", " ", s)).strip().upper()

def num(x):
    try:
        v = float(str(x).strip().replace(",", "."))
    except Exception:
        return None
    return None if v < 0 else round(v, 2)

def linhas(arq, aba=None):
    ws = openpyxl.load_workbook(PASTA / arq, read_only=True, data_only=True)
    ws = ws[aba] if aba else ws.worksheets[0]
    it = ws.iter_rows(values_only=True); h = next(it)
    for r in it:
        if any(c is not None for c in r): yield dict(zip(h, r))

def familia(*textos):
    t = norm(" ".join(str(x or "") for x in textos))
    if re.search(r"\bPOS\b|POSGRAD", t): return {"pos"}  # "Pós em Teologia" é pós, não graduação
    f = set()
    if re.search(r"DIREITO|\bDIR\b", t): f.add("direito")
    if re.search(r"TEOLOGIA|\bTEO\b", t): f.add("teologia")
    if re.search(r"POS|POSGRAD", t): f.add("pos")
    return f

def horas(x):
    m = re.match(r"^(\d+):(\d+)", str(x or ""))
    return float(m.group(1)) if m else num(x)

R = []  # registros

def add(fonte, id_o, ra, nome, curso, turma, ciclo, ano, sem, disc, nota, freq, sit, ch, det):
    R.append(dict(fonte=fonte, id_origem=str(id_o) if id_o is not None else None, ra_origem=str(ra) if ra else None, nome_origem=nome,
                  curso=curso, turma=turma, ciclo=str(ciclo) if ciclo not in (None, "") else None, ano=ano, semestre=sem,
                  disciplina=disc, nota=nota, frequencia=freq, situacao=sit, carga_horaria=ch, detalhes=det))

for r in linhas("HISTORICO DE NOTAS_FACULDADE (1).xlsx"):
    ano = r["ANO_CONCLUSAO"] if isinstance(r["ANO_CONCLUSAO"], int) and 2000 < r["ANO_CONCLUSAO"] < 2100 else None
    add("prime_historico", r["ID_ALUNO"], None, r["NOME_ALUNO"], r["NOME_CURSO"], None, r["NR_CICLO"], ano, None, r["DESCR_DISCIPLINA"],
        num(r["NOTA_DISCIPLINA"]), num(r["FREQUENCIA_DISCIPLINA"]), r["SITUACAO_DISCIPLINA"], num(r["CH_DISCIPLINA"]),
        {"classificacao": r["CLASSIFICACAO_DISCIPLINA"], "id_disciplina": r["ID_DISCIPLINA"], "total_horas": r["TOTAL_HORAS"], "obs": r["OBS"]})

for r in linhas("NOTAS DO SPONTE.xlsx"):
    add("sponte_historico", r["id_aluno"], None, r["nomeAluno"], r["nome_curso"], r["nome_curso"], r["nr_ciclo"], r["ano_conclusao"], None,
        r["descr_disciplina"], num(r["nota_disciplina"]), num(r["frequencia_disciplina"]), r["situacao_disciplina"], horas(r["total_horas"]), {"obs": r["obs"]})

for r in linhas("Notas_Sponte_2022_retroativo.xlsx"):
    m = re.search(r"(20\d\d)\.(\d)", str(r["Turma"]))
    nota = num(r["MediaFinal"]); nota = nota if nota is not None else num(r["Media"])
    det = {k: r[k] for k in ("Nota1", "Recuperacao1", "Nota2", "Recuperacao2", "Nota3", "Nota4", "Media", "RecuperacaoFinal", "MediaFinal", "ExameFinal", "TotalFaltas", "SituacaoDidaticaID", "TurmaID", "DisciplinaID") if r.get(k) not in (None, -1, -1.0, "-1")}
    add("sponte_retroativo", r["AlunoID"], None, r["Aluno"], None, r["Turma"], None, int(m.group(1)) if m else None, int(m.group(2)) if m else None,
        r["Disciplina"], nota, None, None, None, det)

g = collections.OrderedDict()
for r in linhas("exportacao_dados_NOTAS PRIME.xlsx"):
    k = (r["ID_ALUNO"], r["TURMA"], r["DESCR_DISCIPLINA"])
    g.setdefault(k, {"r": r, "c": {}})
    g[k]["c"][f"corte{r['NR_CORTE']}"] = num(r["NOTA_DISCIPLINA"]);
    if num(r["NOTA_RECUP_DISCIPLINA"]) is not None: g[k]["c"][f"recup{r['NR_CORTE']}"] = num(r["NOTA_RECUP_DISCIPLINA"])
for (ida, turma, disc), v in g.items():
    r = v["r"]; m = re.search(r"(20\d\d)/(\d)", str(turma))
    add("prime_notas", ida, None, r["Nome"], None, turma, None, r["ANO_LETIVO"] or (int(m.group(1)) if m else None), int(m.group(2)) if m else None, disc, None, None, None, None, v["c"])

g = collections.OrderedDict()
for r in linhas("NOTAS PARCIAIS GERAL PRIME.xlsx", "Informações (1)"):
    k = (r["Matrícula"], r["Turma"], r["Disciplina"])
    g.setdefault(k, {"r": r, "c": {}})
    n = num(r["Nota"])
    if n is not None: g[k]["c"][r["Avaliação"]] = n
for (mat, turma, disc), v in g.items():
    r = v["r"]; m = re.search(r"(20\d\d)/(\d)", str(turma))
    add("prime_parciais", None, mat, r["Nome Completo"], None, turma, None, int(m.group(1)) if m else None, int(m.group(2)) if m else None, disc, None, None, None, None, v["c"])

print("registros lidos:", len(R), dict(collections.Counter(r["fonte"] for r in R)))

# ---- casamento
A = todos("ac_alunos", "aluno_id,nome,ra,cpf")
byid = {a["aluno_id"]: a for a in A}
byra = collections.defaultdict(list); byn = collections.defaultdict(list)
for a in A:
    if a["ra"]: byra[re.sub(r"\D", "", a["ra"])].append(a["aluno_id"])
    byn[norm(a["nome"])].append(a["aluno_id"])
fam = collections.defaultdict(set)
for m in todos("sponte_matriculas", "aluno_id,nome_turma,nome_curso"):
    try: fam[int(m["aluno_id"])] |= familia(m["nome_turma"], m["nome_curso"])
    except Exception: pass
for m in todos("ac_historico", "aluno_id,nome_turma"):
    fam[m["aluno_id"]] |= familia(m["nome_turma"])

# RA do Prime por nome (a "Matrícula" dos parciais é o nosso RA): ajuda os arquivos do Prime sem RA
ra_por_nome = collections.defaultdict(set)
for r in R:
    if r["fonte"] == "prime_parciais": ra_por_nome[norm(r["nome_origem"])].add(r["ra_origem"])

cache = {}
def casar(r):
    nome = norm(r["nome_origem"])
    chave = (r["fonte"].split("_")[0], r["id_origem"], r["ra_origem"], nome, familia(r["curso"], r["turma"]).__repr__())
    if chave in cache: return cache[chave]
    res = decidir(r, nome); cache[chave] = res; return res

def decidir(r, nome):
    if r["fonte"].startswith("sponte") and r["id_origem"] and str(r["id_origem"]).isdigit():
        a = byid.get(int(r["id_origem"]))
        if a and norm(a["nome"]) == nome: return a["aluno_id"], "id", None
    ra = r["ra_origem"] or (list(ra_por_nome[nome])[0] if len(ra_por_nome.get(nome, ())) == 1 else None)
    if ra and len(byra.get(re.sub(r"\D", "", ra), [])) == 1:
        cand = byra[re.sub(r"\D", "", ra)][0]
        if norm(byid[cand]["nome"]) == nome or r["ra_origem"]: return cand, "ra", None
    c = byn.get(nome, [])
    if len(c) == 1: return c[0], "nome", None
    if len(c) > 1:
        f = familia(r["curso"], r["turma"])
        if f:
            c2 = [x for x in c if fam[x] & f]
            if len(c2) == 1: return c2[0], "nome_curso", None
            if c2: c = c2
        cpfs = {(byid[x]["cpf"] or "").replace(".", "").replace("-", "") for x in c}
        if len(cpfs) == 1 and next(iter(cpfs)):
            return sorted(c)[0], "nome_cpf", None
        return None, "ambiguo", sorted(c)
    # sem nome igual: sugerir nomes compatíveis (primeiro + último nome), sem ligar
    p = nome.split()
    if len(p) >= 2:
        sug = [i for n, ids in byn.items() for i in ids if n.split()[0] == p[0] and n.split()[-1] == p[-1]]
        if 0 < len(sug) <= 5: return None, "sem_match", sorted(sug)
    return None, "sem_match", None

for r in R:
    r["aluno_id"], r["match_tipo"], r["sugestao_alunos"] = casar(r)
    base = "|".join(str(r[k]) for k in ("fonte", "id_origem", "ra_origem", "nome_origem", "turma", "curso", "ciclo", "ano", "disciplina"))
    r["chave"] = hashlib.md5(base.encode()).hexdigest()

# duplicata exata na chave (linha repetida no arquivo): fica a última
D = {r["chave"]: r for r in R}; R = list(D.values())
print("após deduplicar:", len(R))
print("\nCasamento por fonte (linhas):")
for f in sorted({r["fonte"] for r in R}):
    c = collections.Counter(r["match_tipo"] for r in R if r["fonte"] == f)
    print(f"  {f}: {dict(c)}")
print("\nCasamento por PESSOA (fonte, nome):")
for f in sorted({r["fonte"] for r in R}):
    p = {}
    for r in R:
        if r["fonte"] == f: p[(r["id_origem"] or r["ra_origem"], norm(r["nome_origem"]))] = r["match_tipo"]
    print(f"  {f}: {len(p)} pessoas -> {dict(collections.Counter(p.values()))}")
alunos_lig = {r["aluno_id"] for r in R if r["aluno_id"]}
print("\nalunos nossos com histórico legado:", len(alunos_lig))
sem = collections.Counter((r["fonte"], r["nome_origem"], r["match_tipo"]) for r in R if not r["aluno_id"])
Path(__file__).with_name("legado-revisao.json").write_text("") if False else None
json.dump([{"fonte": f, "nome": n, "motivo": m, "linhas": c} for (f, n, m), c in sem.items()], open("/tmp/legado-revisao.json", "w"), ensure_ascii=False)

if GRAVAR:
    # decisões da secretaria (tela de revisão) não são refeitas pela carga
    travadas = {r["chave"] for r in todos("ac_historico_legado", "chave,match_tipo") if r["match_tipo"] in ("manual", "ignorado")}
    R = [r for r in R if r["chave"] not in travadas]
    cols = ["chave", "fonte", "id_origem", "ra_origem", "nome_origem", "aluno_id", "match_tipo", "sugestao_alunos", "curso", "turma", "ciclo", "ano", "semestre",
            "disciplina", "nota", "frequencia", "situacao", "carga_horaria", "detalhes"]
    for i in range(0, len(R), 1000):
        lote = [{c: r[c] for c in cols} for r in R[i:i + 1000]]
        api("ac_historico_legado?on_conflict=chave", "POST", lote, {"Prefer": "resolution=merge-duplicates,return=minimal"})
    print("\nGRAVADO:", len(R), "linhas")
else:
    print("\n(simulação: nada gravado; use --gravar)")
