import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import {
    Users,
    Shield,
    UserPlus,
    Mail,
    Trash2,
    ShieldCheck,
    ShieldAlert,
    Loader2,
    Search,
    UserCheck,
    Lock,
    Pencil,
    User as UserIcon,
    KeyRound
} from 'lucide-react';
import { motion } from 'framer-motion';
import { createPortal } from 'react-dom';
import { AlunosPortalList } from './AlunosPortalList';
import { extractFnErrorMessage } from '@/utils/functionsError';

// Funções: admin/agent = CRM; secretaria/tutor/atendente/biblioteca/coordenador = só Chamados do Portal do Aluno
// (quem vê o quê: ticket_visible() no banco; filas em Gestão > Filas de Atendimento).
type Role = 'admin' | 'agent' | 'secretaria' | 'tutor' | 'coordenador' | 'atendente' | 'biblioteca' | 'professor' | 'recepcao';
const ROLES: { value: Role; label: string; hint: string }[] = [
    { value: 'admin', label: 'Admin', hint: 'Tudo' },
    { value: 'agent', label: 'Agente Comercial', hint: 'CRM / leads' },
    { value: 'secretaria', label: 'Secretaria', hint: 'Chamados das suas filas' },
    { value: 'tutor', label: 'Tutor', hint: 'Chamados das suas filas' },
    { value: 'atendente', label: 'Atendente', hint: 'Chamados das suas filas' },
    { value: 'biblioteca', label: 'Biblioteca', hint: 'Chamados das suas filas' },
    { value: 'coordenador', label: 'Coordenador', hint: 'Todos os chamados + AVA' },
    { value: 'professor', label: 'Professor', hint: 'AVA: só suas disciplinas' },
    { value: 'recepcao', label: 'Recepção', hint: 'Só o pré-cadastro de visitantes' },
];

function RolePicker({ value, onChange }: { value: Role; onChange: (r: Role) => void }) {
    return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {ROLES.map(r => (
                <button key={r.value} type="button" onClick={() => onChange(r.value)}
                    className={`flex flex-col items-center justify-center gap-0.5 py-2.5 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all ${value === r.value ? 'bg-primary/20 border-primary/50 text-white' : 'bg-transparent border-[var(--border)] text-[var(--text-muted)] hover:border-primary/30'}`}>
                    {r.label}
                    <span className="text-[9px] font-medium normal-case tracking-normal opacity-70">{r.hint}</span>
                </button>
            ))}
        </div>
    );
}

interface Profile {
    id: string;
    full_name: string;
    email?: string;
    role: Role;
    papeis_extra?: string[] | null;
    created_at: string;
    must_change_password?: boolean;
}

export const UserManagement: React.FC = () => {
    const [profiles, setProfiles] = useState<Profile[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [isAddingUser, setIsAddingUser] = useState(false);
    const [formLoading, setFormLoading] = useState(false);
    const [newUser, setNewUser] = useState({
        email: '',
        password: '',
        full_name: '',
        role: 'agent' as Role
    });
    const [editingUser, setEditingUser] = useState<Profile | null>(null);
    const [editForm, setEditForm] = useState({ full_name: '', email: '', role: 'agent' as Role, newPassword: '', comercial: false });
    const [editLoading, setEditLoading] = useState(false);

    useEffect(() => {
        fetchProfiles();
    }, []);

    const fetchProfiles = async () => {
        setLoading(true);
        try {
            const { data, error } = await supabase.functions.invoke('admin-manage-users', {
                body: { action: 'list' },
            });
            if (error) throw error;
            setProfiles((data as any).profiles ?? []);
        } catch (err: any) {
            console.error('fetchProfiles error:', err);
        }
        setLoading(false);
    };

    const openEditUser = (p: Profile) => {
        setEditingUser(p);
        setEditForm({ full_name: p.full_name || '', email: p.email || '', role: p.role, newPassword: '', comercial: (p.papeis_extra ?? []).includes('agent') });
    };

    const handleUpdateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingUser) return;
        setEditLoading(true);

        try {
            if (editForm.newPassword && editForm.newPassword.length < 6) {
                throw new Error('A nova senha deve ter no mínimo 6 caracteres.');
            }
            const novoExtra = editForm.comercial && !['admin', 'agent'].includes(editForm.role) ? ['agent'] : [];

            const { data, error } = await supabase.functions.invoke('admin-manage-users', {
                body: { action: 'update_profile', payload: {
                    userId: editingUser.id, full_name: editForm.full_name, email: editForm.email, role: editForm.role,
                    // o extra só faz sentido para quem trabalha com chamados (admin/agent já têm o Comercial);
                    // só vai no pedido quando muda, pra editar nome/e-mail não depender do campo novo
                    ...(novoExtra.join() !== (editingUser.papeis_extra ?? []).join() ? { papeis_extra: novoExtra } : {}),
                } },
            });
            if (error) throw error;
            if ((data as any)?.error) throw new Error((data as any).error);

            if (editForm.newPassword) {
                const { data: d2, error: e2 } = await supabase.functions.invoke('admin-manage-users', {
                    body: { action: 'reset_password', payload: { userId: editingUser.id, password: editForm.newPassword } },
                });
                if (e2) throw e2;
                if ((d2 as any)?.error) throw new Error((d2 as any).error);
            }

            setEditingUser(null);
            fetchProfiles();
        } catch (error: any) {
            console.error('Erro ao atualizar usuário:', error);
            alert(`Erro ao atualizar usuário: ${traduzErro(await extractFnErrorMessage(error))}`);
        } finally {
            setEditLoading(false);
        }
    };

    const criandoRef = React.useRef(false);
    const traduzErro = (m: string) => /already been registered|already registered/i.test(m)
        ? 'Este e-mail já tem cadastro. Procure a pessoa na lista e use Editar.' : m;

    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        if (criandoRef.current) return;
        criandoRef.current = true;
        setFormLoading(true);

        try {
            const { data, error } = await supabase.functions.invoke('admin-manage-users', {
                body: { action: 'create', payload: { email: newUser.email, password: newUser.password, full_name: newUser.full_name, role: newUser.role } },
            });
            if (error) throw error;
            if ((data as any)?.error) throw new Error((data as any).error);

            alert(`Usuário ${newUser.full_name} criado com sucesso!`);
            setNewUser({ email: '', password: '', full_name: '', role: 'agent' });
            setIsAddingUser(false);
            fetchProfiles();
        } catch (error: any) {
            console.error('Erro ao criar usuário:', error);
            alert(`Erro ao criar usuário: ${traduzErro(await extractFnErrorMessage(error))}`);
        } finally {
            criandoRef.current = false;
            setFormLoading(false);
        }
    };

    const changeRole = async (userId: string, newRole: Role) => {
        try {
            await supabase.functions.invoke('admin-manage-users', {
                body: { action: 'update_profile', payload: { userId, role: newRole } },
            });
            setProfiles(prev => prev.map(p => p.id === userId ? { ...p, role: newRole } : p));
        } catch (err: any) {
            console.error('toggleRole error:', err);
        }
    };

    const filteredProfiles = profiles.filter(p =>
        p.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.email?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="space-y-8 animate-fade-in py-6">
            <header className="flex justify-between items-end mb-8">
                <div>
                    <h2 className="text-3xl font-black text-[var(--text-main)] tracking-tighter mb-1 uppercase">Gestão de Usuários</h2>
                    <p className="text-[var(--text-muted)] text-sm font-medium">Controle de acessos, funções e permissões do sistema FICV.</p>
                </div>
                <button
                    onClick={() => setIsAddingUser(true)}
                    className="btn-primary flex items-center gap-2"
                >
                    <UserPlus size={18} />
                    Convidar Usuário
                </button>
            </header>

            <div className="grid grid-cols-1 gap-6">
                <div className="glass-card p-6">
                    <div className="flex items-center gap-4 mb-8 bg-[var(--bg-card-hover)] p-3 rounded-2xl border border-[var(--border)] max-w-md">
                        <Search size={18} className="text-[var(--text-muted)] ml-2" />
                        <input
                            type="text"
                            placeholder="Buscar por nome ou e-mail..."
                            className="bg-transparent border-none outline-none text-sm text-[var(--text-main)] w-full"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="text-[var(--text-muted)] text-[10px] font-bold uppercase tracking-[0.2em] border-b border-[var(--border)]">
                                    <th className="pb-4 px-4 font-bold">Usuário</th>
                                    <th className="pb-4 px-4 font-bold text-center">Nível de Acesso</th>
                                    <th className="pb-4 px-4 font-bold text-center">Data Cadastro</th>
                                    <th className="pb-4 px-4 font-bold text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border)]">
                                {loading ? (
                                    <tr>
                                        <td colSpan={4} className="py-20 text-center">
                                            <Loader2 size={32} className="animate-spin text-primary mx-auto opacity-50" />
                                        </td>
                                    </tr>
                                ) : filteredProfiles.map((p) => (
                                    <tr key={p.id} className="group hover:bg-[var(--bg-card-hover)] transition-all">
                                        <td className="py-4 px-4">
                                            <div className="flex items-center gap-3">
                                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shadow-sm transition-transform group-hover:scale-110 ${p.role === 'admin' ? 'bg-primary/20 text-primary border border-primary/20' : 'bg-[var(--bg-card-hover)] text-[var(--text-muted)] border border-[var(--border)]'}`}>
                                                    {p.full_name?.charAt(0) || 'U'}
                                                </div>
                                                <div>
                                                    <p className="text-sm font-bold text-[var(--text-main)] group-hover:text-primary transition-colors">{p.full_name || 'Usuário Sem Nome'}</p>
                                                    <p className="text-[10px] text-[var(--text-muted)]">{p.email || 'E-mail não visível'}</p>
                                                    {p.must_change_password && (
                                                        <p className="text-[9px] text-amber-500 font-bold uppercase tracking-wide mt-0.5" title="Ainda não trocou a senha definida pelo admin">
                                                            ⏳ Aguardando troca de senha
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="py-4 px-4 text-center">
                                            <select value={p.role} onChange={(e) => changeRole(p.id, e.target.value as Role)}
                                                className={`mx-auto px-2 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border bg-transparent ${p.role === 'admin' ? 'border-primary/30 text-primary' : 'border-[var(--border)] text-[var(--text-muted)]'}`}>
                                                {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                                            </select>
                                        </td>
                                        <td className="py-4 px-4 text-center text-[10px] text-[var(--text-muted)] font-mono">
                                            {p.created_at ? new Date(p.created_at).toLocaleDateString() : '--/--/----'}
                                        </td>
                                        <td className="py-4 px-4 text-right">
                                            <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button
                                                    onClick={() => openEditUser(p)}
                                                    className="p-2 text-[var(--text-muted)] hover:text-primary transition-colors"
                                                    title="Editar usuário"
                                                >
                                                    <Pencil size={16} />
                                                </button>
                                                <button className="p-2 text-[var(--text-muted)] hover:text-red-400 transition-colors">
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            <AlunosPortalList />

            {/* Modal de Convite */}
            {isAddingUser && (
                createPortal(<div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
                    <motion.div
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="w-full max-w-md glass-card !bg-[var(--bg-card-hover)] p-6 sm:p-8 shadow-2xl overflow-y-auto relative max-h-[90vh]"
                    >
                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-accent" />

                        <div className="flex items-center gap-3 mb-8">
                            <div className="p-2.5 bg-primary/10 rounded-xl text-primary">
                                <UserPlus size={24} />
                            </div>
                            <div>
                                <h3 className="text-xl font-bold text-[var(--text-main)]">Novo Usuário</h3>
                                <p className="text-xs text-[var(--text-muted)] font-medium">Cadastre um novo membro da equipe FICV.</p>
                            </div>
                        </div>

                        <form onSubmit={handleCreateUser} className="space-y-6">
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-widest ml-1">Nome Completo</label>
                                <input
                                    className="w-full bg-[var(--bg-card-hover)] border border-[var(--border)] rounded-xl p-4 text-sm text-[var(--text-main)] focus:border-primary outline-none transition-all placeholder:opacity-30"
                                    placeholder="Ex: João Silva"
                                    value={newUser.full_name}
                                    onChange={e => setNewUser({ ...newUser, full_name: e.target.value })}
                                    required
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-widest ml-1">E-mail Corporativo</label>
                                <div className="relative">
                                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)] opacity-50" size={16} />
                                    <input
                                        type="email"
                                        className="w-full bg-[var(--bg-card-hover)] border border-[var(--border)] rounded-xl py-4 pl-12 pr-4 text-sm text-[var(--text-main)] focus:border-primary outline-none transition-all placeholder:opacity-30 font-medium"
                                        placeholder="email@ficv.com.br"
                                        value={newUser.email}
                                        onChange={e => setNewUser({ ...newUser, email: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-widest ml-1">Definir Senha Temporária</label>
                                <div className="relative">
                                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)] opacity-50" size={16} />
                                    <input
                                        type="password"
                                        className="w-full bg-[var(--bg-card-hover)] border border-[var(--border)] rounded-xl py-4 pl-12 pr-4 text-sm text-[var(--text-main)] focus:border-primary outline-none transition-all placeholder:opacity-30 font-medium"
                                        placeholder="No mínimo 6 caracteres"
                                        value={newUser.password}
                                        onChange={e => setNewUser({ ...newUser, password: e.target.value })}
                                        required
                                        minLength={6}
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-widest ml-1">Nível de Acesso</label>
                                <RolePicker value={newUser.role} onChange={(r) => setNewUser({ ...newUser, role: r })} />
                            </div>

                            <div className="flex gap-3 pt-4">
                                <button
                                    type="button"
                                    onClick={() => setIsAddingUser(false)}
                                    className="flex-1 py-4 text-[var(--text-muted)] hover:text-[var(--text-main)] font-bold text-sm transition-all"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={formLoading}
                                    className="flex-[2] btn-primary py-4 flex items-center justify-center gap-2"
                                >
                                    {formLoading ? <Loader2 size={18} className="animate-spin" /> : <UserCheck size={18} />}
                                    Finalizar Convite
                                </button>
                            </div>
                        </form>
                    </motion.div>
                </div>, document.body)
            )}

            {/* Modal de Edição */}
            {editingUser && (
                createPortal(<div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
                    <motion.div
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="w-full max-w-md glass-card !bg-[var(--bg-card-hover)] p-6 sm:p-8 shadow-2xl overflow-y-auto relative max-h-[90vh]"
                    >
                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-accent" />

                        <div className="flex items-center gap-3 mb-8">
                            <div className="p-2.5 bg-primary/10 rounded-xl text-primary">
                                <UserIcon size={24} />
                            </div>
                            <div>
                                <h3 className="text-xl font-bold text-[var(--text-main)]">Editar Usuário</h3>
                                <p className="text-xs text-[var(--text-muted)] font-medium">Atualize os dados de {editingUser.full_name || 'usuário'}.</p>
                            </div>
                        </div>

                        <form onSubmit={handleUpdateUser} className="space-y-6">
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-widest ml-1">Nome Completo</label>
                                <input
                                    className="w-full bg-[var(--bg-card-hover)] border border-[var(--border)] rounded-xl p-4 text-sm text-[var(--text-main)] focus:border-primary outline-none transition-all placeholder:opacity-30"
                                    placeholder="Ex: João Silva"
                                    value={editForm.full_name}
                                    onChange={e => setEditForm({ ...editForm, full_name: e.target.value })}
                                    required
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-widest ml-1">E-mail</label>
                                <div className="relative">
                                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)] opacity-50" size={16} />
                                    <input
                                        type="email"
                                        className="w-full bg-[var(--bg-card-hover)] border border-[var(--border)] rounded-xl py-4 pl-12 pr-4 text-sm text-[var(--text-main)] focus:border-primary outline-none transition-all placeholder:opacity-30 font-medium"
                                        placeholder="email@ficv.com.br"
                                        value={editForm.email}
                                        onChange={e => setEditForm({ ...editForm, email: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-widest ml-1">Nível de Acesso</label>
                                <RolePicker value={editForm.role} onChange={(r) => setEditForm({ ...editForm, role: r })} />
                                {!['admin', 'agent'].includes(editForm.role) && (
                                    <label className="flex items-start gap-2.5 mt-3 p-3 rounded-xl border border-[var(--border)] cursor-pointer hover:border-primary/30 transition-all">
                                        <input type="checkbox" checked={editForm.comercial}
                                            onChange={e => setEditForm({ ...editForm, comercial: e.target.checked })}
                                            className="mt-0.5 h-4 w-4 accent-[var(--primary)]" />
                                        <span className="text-xs text-[var(--text-main)]">
                                            Também atende o Comercial
                                            <span className="block text-[11px] text-[var(--text-muted)]">
                                                Libera o Kanban de leads, as conversas, Follow-ups e Matrículas, sem perder os chamados desta função.
                                            </span>
                                        </span>
                                    </label>
                                )}
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-widest ml-1">Nova Senha (opcional)</label>
                                <div className="relative">
                                    <KeyRound className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)] opacity-50" size={16} />
                                    <input
                                        type="password"
                                        className="w-full bg-[var(--bg-card-hover)] border border-[var(--border)] rounded-xl py-4 pl-12 pr-4 text-sm text-[var(--text-main)] focus:border-primary outline-none transition-all placeholder:opacity-30 font-medium"
                                        placeholder="Deixe em branco para manter a atual"
                                        value={editForm.newPassword}
                                        onChange={e => setEditForm({ ...editForm, newPassword: e.target.value })}
                                        minLength={6}
                                    />
                                </div>
                            </div>

                            <div className="flex gap-3 pt-4">
                                <button
                                    type="button"
                                    onClick={() => setEditingUser(null)}
                                    className="flex-1 py-4 text-[var(--text-muted)] hover:text-[var(--text-main)] font-bold text-sm transition-all"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={editLoading}
                                    className="flex-[2] btn-primary py-4 flex items-center justify-center gap-2"
                                >
                                    {editLoading ? <Loader2 size={18} className="animate-spin" /> : <UserCheck size={18} />}
                                    Salvar Alterações
                                </button>
                            </div>
                        </form>
                    </motion.div>
                </div>, document.body)
            )}
        </div>
    );
};
