import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

interface PaginationProps {
    page: number;
    pageSize: number;
    total: number;
    onPageChange: (page: number) => void;
}

export function Pagination({ page, pageSize, total, onPageChange }: PaginationProps) {
    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    return (
        <div className="flex items-center justify-between px-1 py-2">
            <p className="text-sm text-[var(--text-muted)]">
                {total === 0 ? "Nenhum resultado" : `${total} resultado${total === 1 ? "" : "s"}`}
            </p>
            <div className="flex items-center gap-2">
                <span className="text-sm text-[var(--text-muted)]">
                    Página {page} de {totalPages}
                </span>
                <Button
                    size="icon"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => onPageChange(page - 1)}
                    title="Página anterior"
                >
                    <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                    size="icon"
                    variant="outline"
                    disabled={page >= totalPages}
                    onClick={() => onPageChange(page + 1)}
                    title="Próxima página"
                >
                    <ChevronRight className="h-4 w-4" />
                </Button>
            </div>
        </div>
    );
}
