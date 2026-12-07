import { useEffect, useState } from "react";

// Chave nova: valores "escuro" salvos automaticamente em aberturas antigas não valem mais.
const STORAGE_KEY = "connect-academy-theme-v2";

function getInitialTheme(): "light" | "dark" {
    if (typeof window === "undefined") return "light";
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "dark" || stored === "light") return stored;
    // Padrão é o tema claro; o sistema não define mais o tema.
    return "light";
}

export function useTheme() {
    const [theme, setTheme] = useState<"light" | "dark">(getInitialTheme);

    useEffect(() => {
        document.documentElement.classList.toggle("dark", theme === "dark");
        try {
            localStorage.setItem(STORAGE_KEY, theme);
        } catch {
            /* localStorage indisponível — segue sem persistir */
        }
    }, [theme]);

    return {
        theme,
        toggle: () => setTheme((t) => (t === "dark" ? "light" : "dark")),
    };
}
