import { cn } from "@/lib/utils";

interface LogoMarkProps {
    className?: string;
    iconClassName?: string;
    showWordmark?: boolean;
}

/** Ícone do brasão dourado da Cidade Viva, extraído de escolacidadeviva.org/assets/v3/img/logo.svg */
export function LogoIcon({ className }: { className?: string }) {
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 44 32"
            className={cn("h-8 w-11 shrink-0", className)}
            fill="#f5b031"
            aria-hidden="true"
        >
            <path d="M36.616,49.094q.247-.213.508-.409-1.4-.161-2.792-.386v.795Z" transform="translate(-27.894 -39.242)" />
            <path d="M37.926,37.695a30.788,30.788,0,0,1-3.594-.973v.8q1.86.308,3.743.5-.08-.162-.149-.33" transform="translate(-27.894 -29.836)" />
            <path d="M113.81,48.3q-1.389.224-2.791.386.261.2.508.409h2.284Z" transform="translate(-90.2 -39.242)" />
            <path d="M37.524,25.862q-.612-.214-1.212-.467a20.474,20.474,0,0,1-1.98-.966v.878a29.541,29.541,0,0,0,3.221.937q-.021-.189-.028-.382" transform="translate(-27.894 -19.848)" />
            <path d="M34.332,59.732v1.54a9.669,9.669,0,0,1,.993-1.54Z" transform="translate(-27.894 -48.531)" />
            <path d="M120.612,59.732a9.678,9.678,0,0,1,.993,1.54v-1.54Z" transform="translate(-97.994 -48.531)" />
            <path d="M106.092,37.695q-.069.168-.149.33,1.883-.191,3.743-.5v-.8a30.788,30.788,0,0,1-3.594.973" transform="translate(-86.076 -29.836)" />
            <path d="M36.838,13.6a18.886,18.886,0,0,0,5.006,1.347l.4-1.2c.125-.376.3-.675.675-.675h.675a.675.675,0,0,1,.675.675v.169l-.169-.169h-.675l.253.253.314.944A18.89,18.89,0,0,0,49,13.6,19.074,19.074,0,0,0,51.5,12.32v-.873H34.332v.873A19.051,19.051,0,0,0,36.838,13.6" transform="translate(-27.894 -9.3)" />
            <path d="M109.971,25.395q-.6.254-1.212.467-.007.193-.028.382a29.487,29.487,0,0,0,3.221-.937v-.878a20.516,20.516,0,0,1-1.98.966" transform="translate(-88.341 -19.848)" />
            <path d="M22.885,0V17.174a10.733,10.733,0,0,0,21.465,0V0ZM43.277,17.174a9.66,9.66,0,0,1-19.319,0V1.074H43.277Z" transform="translate(-18.594)" />
            <path d="M55.259,69.037H51.5V70.11h4.829V65.817H55.259Z" transform="translate(-41.844 -53.475)" />
            <path d="M82.981,65.817V70.11H87.81V69.037H84.054v-3.22Z" transform="translate(-67.42 -53.474)" />
            <path d="M42.918,45.786a8.586,8.586,0,0,0-.537,17.155V54.909h-4.83v1.073h3.757v5.731a7.506,7.506,0,1,1,3.219,0V55.982h3.757V54.909h-4.83v8.033a8.586,8.586,0,0,0-.537-17.155" transform="translate(-27.894 -37.2)" />
            <path d="M59.723,152.786l.925,1.7-1.213,1.506,1.6.144a1.609,1.609,0,1,0,.287-3.205Z" transform="translate(-48.29 -124.135)" />
            <path d="M37.012,143.367l.28,1.913-1.66.993,1.454.691a1.609,1.609,0,1,0,1.38-2.907Z" transform="translate(-28.95 -116.482)" />
            <path d="M18.936,128.922l-.379,1.9-1.9.378,1.138,1.139a1.609,1.609,0,1,0,2.276-2.275Z" transform="translate(-13.537 -104.746)" />
            <path d="M7.256,110.843,6.263,112.5l-1.913-.28.69,1.454a1.609,1.609,0,1,0,2.907-1.38Z" transform="translate(-3.534 -90.057)" />
            <path d="M3.26,91.033,1.754,92.246l-1.7-.925.143,1.6a1.641,1.641,0,0,0,1.746,1.46A1.639,1.639,0,0,0,3.4,92.636Z" transform="translate(-0.045 -73.962)" />
            <path d="M3.218,68.794,1.609,69.867,0,68.794V70.4a1.641,1.641,0,0,0,1.609,1.61A1.639,1.639,0,0,0,3.218,70.4Z" transform="translate(0 -55.893)" />
            <path d="M86.248,155.99l-1.213-1.506.925-1.7-1.6.143a1.609,1.609,0,1,0,.287,3.2Z" transform="translate(-67.346 -124.135)" />
            <path d="M108.26,146.273l-1.659-.993.279-1.913-1.454.69a1.609,1.609,0,1,0,1.38,2.907Z" transform="translate(-84.894 -116.482)" />
            <path d="M126.695,131.2l-1.9-.379-.378-1.9-1.139,1.138a1.609,1.609,0,1,0,2.275,2.275Z" transform="translate(-99.77 -104.747)" />
            <path d="M139.695,112.224l-1.913.28-.993-1.659L136.1,112.3a1.609,1.609,0,1,0,2.907,1.38Z" transform="translate(-110.462 -90.058)" />
            <path d="M145.671,91.32l-1.7.925-1.506-1.213-.144,1.6a1.609,1.609,0,1,0,3.205.287Z" transform="translate(-115.633 -73.962)" />
            <path d="M146.295,68.794l-1.609,1.073-1.609-1.073V70.4a1.609,1.609,0,1,0,3.218,0Z" transform="translate(-116.247 -55.893)" />
        </svg>
    );
}

/** Marca completa do Connect Academy: brasão da Cidade Viva + wordmark próprio. */
export function LogoMark({ className, iconClassName, showWordmark = true }: LogoMarkProps) {
    return (
        <div className={cn("flex items-center gap-2.5", className)}>
            <LogoIcon className={cn("h-9 w-[49.5px]", iconClassName)} />
            {showWordmark && (
                <div className="leading-tight">
                    <div className="font-display text-[15px] font-bold tracking-tight text-[var(--text-main)]">
                        Connect Academy
                    </div>
                    <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                        Cidade Viva
                    </div>
                </div>
            )}
        </div>
    );
}
