-- ==============================================================================
-- SCRIPT DE SIEMBRA Y DATOS INICIALES PARA SUPABASE (CINE VIP // NOSTROMO CINEMA)
-- Copiá y pegá este script en el SQL Editor de tu Dashboard de Supabase.
-- ==============================================================================

-- 1. SALAS (ROOMS)
INSERT INTO rooms (id, name, capacity) VALUES
('707ef7e3-3b20-49d7-9cd8-62eb74169d4c', 'Sala 1 - Principal (Dolby Atmos)', 400),
('47b723f1-885e-40a2-a539-523113db7b84', 'Sala 2 - VIP Experience', 200),
('98c841f2-11e2-411a-8521-123456789abc', 'Sala 3 - MacroXE 4D', 300)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, capacity = EXCLUDED.capacity;

-- 2. LIMPIEZA DE PRODUCTOS CANDY REPETIDOS
DELETE FROM candy_products
WHERE id NOT IN (
    SELECT DISTINCT ON (LOWER(TRIM(name))) id
    FROM candy_products
    ORDER BY LOWER(TRIM(name)), id
);

-- 3. LIMPIEZA TOTAL DE SHOWTIMES REPETIDOS / SOLAPADOS
DELETE FROM showtimes;

-- 4. POLÍTICAS DE SEGURIDAD (RLS) UNRESTRICTED PARA SHOWTIMES
ALTER TABLE showtimes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir lectura publica de showtimes" ON showtimes;
CREATE POLICY "Permitir lectura publica de showtimes" ON showtimes
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Permitir insercion y edicion de showtimes" ON showtimes;
CREATE POLICY "Permitir insercion y edicion de showtimes" ON showtimes
  FOR ALL USING (true);
