import { useRef, useState, type FormEvent } from "react";
import { Loader2, Camera } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function initials(name: string | null) {
    if (!name) return "?";
    return name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
}

export default function Profile() {
    const { session, profile, refreshProfile } = useAuth();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [fullName, setFullName] = useState(profile?.full_name ?? "");
    const [savingProfile, setSavingProfile] = useState(false);
    const [uploadingAvatar, setUploadingAvatar] = useState(false);

    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [savingPassword, setSavingPassword] = useState(false);

    if (!session || !profile) return null;

    async function handleSaveProfile(e: FormEvent) {
        e.preventDefault();
        setSavingProfile(true);
        const { error } = await supabase.from("profiles").update({ full_name: fullName }).eq("id", session!.user.id);
        setSavingProfile(false);
        if (error) {
            toast.error("Não foi possível salvar", { description: error.message });
            return;
        }
        toast.success("Perfil atualizado");
        refreshProfile();
    }

    async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingAvatar(true);
        try {
            const ext = file.name.split(".").pop() ?? "jpg";
            const path = `${session!.user.id}/avatar.${ext}`;
            const { error: uploadError } = await supabase.storage.from("escola-avatars").upload(path, file, { upsert: true });
            if (uploadError) throw uploadError;

            const { data } = supabase.storage.from("escola-avatars").getPublicUrl(path);
            const avatarUrl = `${data.publicUrl}?v=${Date.now()}`;

            const { error: updateError } = await supabase
                .from("profiles")
                .update({ avatar_url: avatarUrl })
                .eq("id", session!.user.id);
            if (updateError) throw updateError;

            toast.success("Foto atualizada");
            refreshProfile();
        } catch (error) {
            toast.error("Não foi possível enviar a foto", { description: (error as Error).message });
        } finally {
            setUploadingAvatar(false);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    }

    async function handleChangePassword(e: FormEvent) {
        e.preventDefault();
        if (password.length < 8) {
            toast.error("A senha deve ter no mínimo 8 caracteres");
            return;
        }
        if (password !== confirmPassword) {
            toast.error("As senhas não coincidem");
            return;
        }
        setSavingPassword(true);
        const { error } = await supabase.auth.updateUser({ password });
        setSavingPassword(false);
        if (error) {
            toast.error("Não foi possível trocar a senha", { description: error.message });
            return;
        }
        toast.success("Senha alterada");
        setPassword("");
        setConfirmPassword("");
    }

    return (
        <div className="mx-auto max-w-2xl space-y-6">
            <div>
                <h1 className="text-2xl">Meu Perfil</h1>
                <p className="mt-1 text-sm text-[var(--text-muted)]">Suas informações de acesso ao Connect Academy.</p>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Dados pessoais</CardTitle>
                </CardHeader>
                <CardContent className="space-y-5">
                    <div className="flex items-center gap-4">
                        <div className="relative">
                            <Avatar className="h-16 w-16">
                                <AvatarImage src={profile.avatar_url ?? undefined} alt={profile.full_name ?? ""} />
                                <AvatarFallback className="text-base">{initials(profile.full_name)}</AvatarFallback>
                            </Avatar>
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={uploadingAvatar}
                                className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-[var(--primary)] text-white shadow-md"
                                title="Trocar foto"
                            >
                                {uploadingAvatar ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                            </button>
                            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
                        </div>
                        <div>
                            <p className="font-medium text-[var(--text-main)]">{profile.full_name}</p>
                            <p className="text-sm text-[var(--text-muted)]">{profile.email}</p>
                        </div>
                    </div>

                    <form onSubmit={handleSaveProfile} className="space-y-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="full_name">Nome</Label>
                            <Input id="full_name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
                        </div>
                        <Button type="submit" size="sm" className="rounded-full" disabled={savingProfile}>
                            {savingProfile && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            Salvar
                        </Button>
                    </form>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Senha</CardTitle>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleChangePassword} className="space-y-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="new_password">Nova senha</Label>
                                <Input
                                    id="new_password"
                                    type="password"
                                    minLength={8}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="confirm_password">Confirmar senha</Label>
                                <Input
                                    id="confirm_password"
                                    type="password"
                                    minLength={8}
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                />
                            </div>
                        </div>
                        <Button type="submit" size="sm" className="rounded-full" disabled={savingPassword}>
                            {savingPassword && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            Trocar senha
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}
