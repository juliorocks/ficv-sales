import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { chamarPortalConvite } from "@/lib/portal";
import { LogoMark } from "@/components/LogoMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

interface ConviteInfo {
    status: "valido" | "usado" | "expirado";
    nome: string;
    email: string;
    telefone: string | null;
    tipo: "criar_conta" | "redefinir_senha";
}

/** Página pública: o responsável cria a conta a partir do convite enviado pela escola. */
export default function PortalConvite() {
    const { token } = useParams();
    const navigate = useNavigate();
    const { session, signInWithPassword } = useAuth();
    const [info, setInfo] = useState<ConviteInfo | null>(null);
    const [erroCarga, setErroCarga] = useState<string | null>(null);
    const [telefone, setTelefone] = useState("");
    const [senha, setSenha] = useState("");
    const [confirmacao, setConfirmacao] = useState("");
    const [erro, setErro] = useState<string | null>(null);
    const [enviando, setEnviando] = useState(false);
    const [contaExistente, setContaExistente] = useState(false);

    useEffect(() => {
        if (!token) return;
        chamarPortalConvite<ConviteInfo>("get", { token }).then(({ data, error }) => {
            if (error || !data) {
                setErroCarga(error ?? "Convite inválido.");
                return;
            }
            setInfo(data);
            setTelefone(data.telefone ?? "");
        });
    }, [token]);

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setErro(null);
        if (senha.length < 8) return setErro("A senha deve ter no mínimo 8 caracteres.");
        if (senha !== confirmacao) return setErro("As senhas não coincidem.");

        setEnviando(true);
        const { data, error, codigo } = await chamarPortalConvite<{ email: string }>("aceitar", {
            token,
            password: senha,
            telefone,
        });
        if (error || !data) {
            setEnviando(false);
            setErro(error ?? "Não foi possível criar a conta.");
            setContaExistente(codigo === "conta_existente");
            return;
        }
        const login = await signInWithPassword(data.email, senha);
        setEnviando(false);
        if (login.error) {
            setErro("Conta criada, mas não foi possível entrar. Use a tela de login.");
            return;
        }
        navigate("/portal", { replace: true });
    }

    async function vincularContaLogada() {
        if (!token) return;
        setErro(null);
        setEnviando(true);
        const { error } = await chamarPortalConvite("vincular", { token, telefone });
        setEnviando(false);
        if (error) {
            setErro(error);
            return;
        }
        navigate("/portal", { replace: true });
    }

    function irParaLogin() {
        const proximo = encodeURIComponent(`/portal/convite/${token}`);
        const email = encodeURIComponent(info?.email ?? "");
        navigate(`/login?email=${email}&next=${proximo}`);
    }

    // Já entrou com a conta indicada: basta vincular, sem criar outra.
    const redefinicao = info?.tipo === "redefinir_senha";
    const logadoComEsteEmail = !redefinicao && !!session && info?.email.toLowerCase() === session.user.email?.toLowerCase();
    const logadoComOutroEmail = !redefinicao && !!session && !!info && !logadoComEsteEmail;

    return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg-main)] px-4 py-10">
            <Card className="w-full max-w-md">
                <CardHeader className="items-center text-center">
                    <LogoMark className="mb-2 flex-col text-center [&>div]:items-center" />
                    <p className="pt-2 font-display text-lg font-semibold">Criar sua conta</p>
                </CardHeader>
                <CardContent>
                    {erroCarga && <p className="text-center text-sm text-destructive">{erroCarga}</p>}
                    {!erroCarga && !info && (
                        <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" /></div>
                    )}
                    {info && info.status !== "valido" && (
                        <div className="space-y-4 text-center">
                            <p className="text-sm text-[var(--text-muted)]">
                                {info.status === "expirado"
                                    ? "Este convite expirou. Peça um novo à escola."
                                    : "Este convite já foi usado. Entre com seu e-mail e senha."}
                            </p>
                            <Button asChild className="rounded-full">
                                <Link to="/login">Ir para o login</Link>
                            </Button>
                        </div>
                    )}
                    {info && info.status === "valido" && logadoComEsteEmail && (
                        <div className="space-y-4 text-center">
                            <p className="text-sm text-[var(--text-muted)]">
                                Você já está logado com <span className="font-medium text-[var(--text-main)]">{info.email}</span>. Vincular esta conta ao convite?
                            </p>
                            {erro && <p className="text-sm text-destructive">{erro}</p>}
                            <Button className="w-full rounded-full" onClick={vincularContaLogada} disabled={enviando}>
                                {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
                                Vincular minha conta
                            </Button>
                        </div>
                    )}
                    {info && info.status === "valido" && logadoComOutroEmail && (
                        <div className="space-y-4 text-center">
                            <p className="text-sm text-[var(--text-muted)]">
                                Você está logado com outra conta. Saia dela e entre com <span className="font-medium text-[var(--text-main)]">{info.email}</span>.
                            </p>
                            <Button variant="outline" className="rounded-full" onClick={irParaLogin}>Entrar com outra conta</Button>
                        </div>
                    )}
                    {info && info.status === "valido" && (redefinicao || !session) && (
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <p className="text-sm text-[var(--text-muted)]">
                                {redefinicao
                                    ? <>Olá, <span className="font-medium text-[var(--text-main)]">{info.nome}</span>. Escolha uma nova senha para entrar no portal.</>
                                    : <>Olá, <span className="font-medium text-[var(--text-main)]">{info.nome}</span>. Defina uma senha para entrar no portal e agendar visitas.</>}
                            </p>
                            <div className="space-y-1.5">
                                <Label>E-mail</Label>
                                <Input value={info.email} readOnly disabled />
                            </div>
                            {!redefinicao && (
                                <div className="space-y-1.5">
                                    <Label htmlFor="cv-telefone">Telefone</Label>
                                    <Input id="cv-telefone" value={telefone} onChange={(e) => setTelefone(e.target.value)} />
                                </div>
                            )}
                            <div className="space-y-1.5">
                                <Label htmlFor="cv-senha">Senha (mínimo 8 caracteres)</Label>
                                <Input id="cv-senha" type="password" autoComplete="new-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="cv-confirma">Confirme a senha</Label>
                                <Input id="cv-confirma" type="password" autoComplete="new-password" required value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} />
                            </div>
                            {erro && <p className="text-sm text-destructive">{erro}</p>}
                            {contaExistente && (
                                <div className="space-y-2 rounded-lg border border-[var(--border)] p-3 text-center">
                                    <p className="text-sm text-[var(--text-muted)]">Se você já tem conta com este e-mail, entre com ela para vincular.</p>
                                    <Button type="button" variant="outline" className="rounded-full" onClick={irParaLogin}>
                                        Entrar com esta conta
                                    </Button>
                                </div>
                            )}
                            <Button type="submit" className="w-full rounded-full" disabled={enviando}>
                                {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
                                {redefinicao ? "Salvar nova senha e entrar" : "Criar conta e entrar"}
                            </Button>
                        </form>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
