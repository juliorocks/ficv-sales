import { useEffect, useState } from "react";

/** Relógio que atualiza a cada segundo (usado nas contagens regressivas). */
export function useAgora(intervaloMs = 1000) {
    const [agora, setAgora] = useState(() => Date.now());

    useEffect(() => {
        const id = setInterval(() => setAgora(Date.now()), intervaloMs);
        return () => clearInterval(id);
    }, [intervaloMs]);

    return agora;
}
