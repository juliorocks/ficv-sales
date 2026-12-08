-- Corrige o gatilho de atualização do site: em site_config não existe a coluna "status", e o PL/pgSQL
-- avalia NEW.status mesmo com o primeiro termo do AND falso, o que quebrava qualquer UPDATE na configuração.
CREATE OR REPLACE FUNCTION public.site_toca_atualizado() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
    NEW.atualizado_em := now();
    IF TG_TABLE_NAME <> 'site_config' THEN
        IF NEW.status = 'publicado' AND NEW.publicado_em IS NULL THEN NEW.publicado_em := now(); END IF;
    END IF;
    RETURN NEW;
END $$;
