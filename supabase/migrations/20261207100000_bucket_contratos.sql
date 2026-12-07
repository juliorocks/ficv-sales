-- PDFs dos contratos assinados: bucket PRIVADO, sem policy (só a service role das edge functions grava e gera link temporário).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('contratos', 'contratos', false, 10485760, ARRAY['application/pdf'])
ON CONFLICT (id) DO NOTHING;
