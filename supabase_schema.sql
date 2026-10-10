-- ==============================================================================
-- SISTEMA CINE VIP — ESQUEMA DE BASE DE DATOS SUPABASE (POSTGRESQL)
-- ==============================================================================

-- 1. Extensiones necesarias
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==============================================================================
-- 2. TABLA: profiles (Enlazada a auth.users de Supabase)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    first_name TEXT NOT NULL DEFAULT '',
    last_name TEXT NOT NULL DEFAULT '',
    birth_date DATE,
    blood_type TEXT CHECK (blood_type IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
    eye_color TEXT,
    vacation_days_per_year INT DEFAULT 14,
    role TEXT NOT NULL DEFAULT 'cliente' CHECK (role IN ('cliente', 'empleado', 'admin')),
    points INT NOT NULL DEFAULT 0 CHECK (points >= 0),
    wallet_balance NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (wallet_balance >= 0),
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 3. TRIGGER AUTOMÁTICO AL REGISTRAR USUARIO
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (
        id, 
        email, 
        first_name, 
        last_name, 
        role,
        birth_date,
        blood_type,
        eye_color,
        vacation_days_per_year,
        points,
        wallet_balance
    )
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'first_name', ''),
        COALESCE(NEW.raw_user_meta_data->>'last_name', ''),
        COALESCE(NEW.raw_user_meta_data->>'role', 'cliente'),
        NULLIF(NEW.raw_user_meta_data->>'birth_date', '')::DATE,
        NULLIF(NEW.raw_user_meta_data->>'blood_type', ''),
        NULLIF(NEW.raw_user_meta_data->>'eye_color', ''),
        COALESCE((NEW.raw_user_meta_data->>'vacation_days_per_year')::INT, 14),
        500,
        25000.00
    )
    ON CONFLICT (id) DO UPDATE SET
        first_name = EXCLUDED.first_name,
        last_name = EXCLUDED.last_name,
        birth_date = EXCLUDED.birth_date,
        blood_type = EXCLUDED.blood_type,
        eye_color = EXCLUDED.eye_color,
        vacation_days_per_year = EXCLUDED.vacation_days_per_year;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ==============================================================================
-- 4. TABLA: movies (Catálogo de Películas)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.movies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title TEXT NOT NULL,
    synopsis TEXT NOT NULL,
    poster_url TEXT NOT NULL,
    duration_minutes INT NOT NULL CHECK (duration_minutes > 0),
    genres TEXT[] NOT NULL DEFAULT '{}',
    age_rating INT NOT NULL DEFAULT 0 CHECK (age_rating IN (0, 13, 18)),
    formats TEXT[] NOT NULL DEFAULT '{"2D"}',
    languages TEXT[] NOT NULL DEFAULT '{"Castellano"}',
    is_release BOOLEAN NOT NULL DEFAULT FALSE,
    is_presale BOOLEAN NOT NULL DEFAULT FALSE,
    presale_price NUMERIC(10, 2),
    presale_end_date TIMESTAMPTZ,
    average_rating NUMERIC(3, 2) DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 5. TABLA: rooms (Salas de Cine)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.rooms (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL UNIQUE,
    capacity INT NOT NULL DEFAULT 400
);

-- ==============================================================================
-- 6. TABLA: showtimes (Funciones)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.showtimes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    movie_id UUID NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    format TEXT NOT NULL DEFAULT '2D' CHECK (format IN ('2D', '3D', '4D', '5D')),
    language TEXT NOT NULL DEFAULT 'Castellano' CHECK (language IN ('Castellano', 'Subtitulada')),
    base_ticket_price NUMERIC(10, 2) NOT NULL CHECK (base_ticket_price > 0),
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT no_showtime_overlap CHECK (end_time > start_time)
);

-- ==============================================================================
-- 7. TABLA: seats (Mapa de Butacas y Estado en Tiempo Real)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.seats (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    showtime_id UUID NOT NULL REFERENCES public.showtimes(id) ON DELETE CASCADE,
    seat_row TEXT NOT NULL,
    number INT NOT NULL,
    column_block INT NOT NULL CHECK (column_block IN (1, 2, 3)),
    category TEXT NOT NULL DEFAULT 'standard' CHECK (category IN ('standard', 'accessible', 'vip')),
    status TEXT NOT NULL DEFAULT 'disponible' CHECK (status IN ('disponible', 'seleccionada', 'ocupada', 'restringida')),
    price_modifier NUMERIC(5, 2) NOT NULL DEFAULT 1.00,
    UNIQUE (showtime_id, seat_row, number)
);

-- Habilitar Supabase Realtime para la tabla de butacas de forma segura
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' 
          AND schemaname = 'public' 
          AND tablename = 'seats'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.seats;
    END IF;
END $$;

-- ==============================================================================
-- 8. TABLA: candy_products (Productos de Candy Bar)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.candy_products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('pochoclos', 'bebidas', 'golosinas', 'combos')),
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    image_url TEXT NOT NULL,
    is_combo BOOLEAN NOT NULL DEFAULT FALSE,
    points_cost INT DEFAULT NULL,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 9. TABLA: coupons (Cupones de Descuento)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.coupons (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code TEXT NOT NULL UNIQUE,
    discount_percentage INT NOT NULL CHECK (discount_percentage BETWEEN 1 AND 100),
    min_age_required INT DEFAULT NULL,
    is_welcome_coupon BOOLEAN NOT NULL DEFAULT FALSE,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 10. TABLA: tickets (Venta Unificada, Comprobante y Código QR)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.tickets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    user_email TEXT NOT NULL,
    showtime_id UUID NOT NULL REFERENCES public.showtimes(id),
    movie_title TEXT NOT NULL,
    room_name TEXT NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    seats_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    candy_items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    coupon_code TEXT,
    discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    wallet_credit_used NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    points_earned INT NOT NULL DEFAULT 0,
    total_paid NUMERIC(10, 2) NOT NULL CHECK (total_paid >= 0),
    payment_method TEXT NOT NULL CHECK (payment_method IN ('credit_card', 'debit_card', 'wallet_credit', 'points', 'combined')),
    qr_code TEXT NOT NULL UNIQUE,
    is_entry_validated BOOLEAN NOT NULL DEFAULT FALSE,
    is_candy_validated BOOLEAN NOT NULL DEFAULT FALSE,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'used', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 11. TABLAS AUXILIARES: reviews y audit_logs
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.reviews (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    movie_id UUID NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    user_name TEXT NOT NULL,
    rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    user_email TEXT NOT NULL,
    user_role TEXT NOT NULL,
    action TEXT NOT NULL,
    details TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 12. ROW LEVEL SECURITY (RLS) & POLÍTICAS
-- ==============================================================================

-- Habilitar RLS en todas las tablas
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.showtimes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.candy_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Lectura pública para catálogos
DROP POLICY IF EXISTS "Lectura pública de películas" ON public.movies;
CREATE POLICY "Lectura pública de películas" ON public.movies FOR SELECT USING (true);

DROP POLICY IF EXISTS "Lectura pública de salas" ON public.rooms;
CREATE POLICY "Lectura pública de salas" ON public.rooms FOR SELECT USING (true);

DROP POLICY IF EXISTS "Lectura pública de funciones" ON public.showtimes;
CREATE POLICY "Lectura pública de funciones" ON public.showtimes FOR SELECT USING (true);

DROP POLICY IF EXISTS "Lectura pública de butacas" ON public.seats;
CREATE POLICY "Lectura pública de butacas" ON public.seats FOR SELECT USING (true);

DROP POLICY IF EXISTS "Lectura pública de candy" ON public.candy_products;
CREATE POLICY "Lectura pública de candy" ON public.candy_products FOR SELECT USING (true);

DROP POLICY IF EXISTS "Lectura pública de reseñas" ON public.reviews;
CREATE POLICY "Lectura pública de reseñas" ON public.reviews FOR SELECT USING (true);

-- Perfiles: el usuario puede ver y actualizar solo su perfil
DROP POLICY IF EXISTS "Usuarios leen su propio perfil" ON public.profiles;
CREATE POLICY "Usuarios leen su propio perfil" ON public.profiles FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Usuarios actualizan su propio perfil" ON public.profiles;
CREATE POLICY "Usuarios actualizan su propio perfil" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- Tickets: clientes ven sus propios tickets; empleados y admins ven todos para validación
DROP POLICY IF EXISTS "Clientes ven sus tickets" ON public.tickets;
CREATE POLICY "Clientes ven sus tickets" ON public.tickets FOR SELECT USING (
    auth.uid() = user_id OR EXISTS (
        SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('empleado', 'admin')
    )
);

DROP POLICY IF EXISTS "Clientes crean tickets" ON public.tickets;
CREATE POLICY "Clientes crean tickets" ON public.tickets FOR INSERT WITH CHECK (true);

-- Escritura restringida a administradores (ABM)
DROP POLICY IF EXISTS "Admins gestionan películas" ON public.movies;
CREATE POLICY "Admins gestionan películas" ON public.movies FOR ALL USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

DROP POLICY IF EXISTS "Admins gestionan salas" ON public.rooms;
CREATE POLICY "Admins gestionan salas" ON public.rooms FOR ALL USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

DROP POLICY IF EXISTS "Admins gestionan funciones" ON public.showtimes;
CREATE POLICY "Admins gestionan funciones" ON public.showtimes FOR ALL USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

DROP POLICY IF EXISTS "Admins gestionan candy" ON public.candy_products;
CREATE POLICY "Admins gestionan candy" ON public.candy_products FOR ALL USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

DROP POLICY IF EXISTS "Acceso irrestricto audit_logs" ON public.audit_logs;
CREATE POLICY "Acceso irrestricto audit_logs" ON public.audit_logs FOR ALL USING (true) WITH CHECK (true);

-- ==============================================================================
-- 13. DATOS SEMILLA DE PRUEBA (SEED DATA: 16 PELÍCULAS)
-- ==============================================================================

-- Insertar Salas principales
INSERT INTO public.rooms (name, capacity) VALUES 
('Sala 1 - Principal (Dolby Atmos)', 400),
('Sala 2 - VIP Experience', 200)
ON CONFLICT (name) DO NOTHING;

-- Insertar Catálogo Completo de 16 Películas Icónicas de Ciencia Ficción (80s y 90s)
INSERT INTO public.movies (id, title, synopsis, poster_url, duration_minutes, genres, age_rating, formats, languages, is_release, is_presale, presale_price, presale_end_date, average_rating) VALUES
('a0000000-0000-0000-0000-000000000001', 'Volver al Futuro', 'Marty McFly, un estudiante de secundaria de 17 años, es enviado accidentalmente treinta años al pasado en un DeLorean que viaja en el tiempo, inventado por su amigo científico Doc Brown.', 'https://upload.wikimedia.org/wikipedia/en/d/d2/Back_to_the_Future.jpg', 116, ARRAY['Ciencia Ficción', 'Aventura', 'Comedia'], 0, ARRAY['2D', '3D'], ARRAY['Subtitulada', 'Castellano'], true, false, NULL, NULL, 4.90),
('a0000000-0000-0000-0000-000000000002', 'Blade Runner', 'En un Los Ángeles distópico del futuro, el cazador Rick Deckard debe rastrear y retirar a cuatro replicantes fugitivos que han robado una nave.', 'https://upload.wikimedia.org/wikipedia/en/9/9f/Blade_Runner_%281982_poster%29.png', 117, ARRAY['Ciencia Ficción', 'Cyberpunk', 'Drama'], 13, ARRAY['2D', '4D'], ARRAY['Subtitulada'], false, false, NULL, NULL, 4.80),
('a0000000-0000-0000-0000-000000000003', 'El Terminator', 'Un ciborg asesino indestructible es enviado desde el año 2029 a 1984 para asesinar a Sarah Connor, cuyo hijo no nacido salvará a la humanidad de las máquinas.', 'https://images.justwatch.com/poster/8547285/s592/the-terminator.webp', 107, ARRAY['Ciencia Ficción', 'Acción'], 18, ARRAY['2D'], ARRAY['Subtitulada'], false, false, NULL, NULL, 4.70),
('a0000000-0000-0000-0000-000000000004', 'Terminator 2: El Juicio Final', 'Un Terminator reprogramado debe proteger al joven John Connor de un nuevo Terminator de metal líquido T-1000 prácticamente indestructible.', 'https://m.media-amazon.com/images/M/MV5BMGU2NzRmZjUtOGUxYS00ZjdjLWEwZWItY2NlM2JhNjkxNTFmXkEyXkFqcGdeQXVyNjU0OTQ0OTY@._V1_FMjpg_UX1000_.jpg', 137, ARRAY['Ciencia Ficción', 'Acción'], 13, ARRAY['2D', '3D', '4D'], ARRAY['Subtitulada', 'Castellano'], true, false, NULL, NULL, 4.90),
('a0000000-0000-0000-0000-000000000005', 'Alien: El Octavo Pasajero', 'La tripulación de la nave comercial Nostromo investiga una transmisión de socorro en un planeta remoto y descubre una aterradora forma de vida alienígena.', 'https://upload.wikimedia.org/wikipedia/en/c/c3/Alien_movie_poster.jpg', 117, ARRAY['Ciencia Ficción', 'Terror'], 18, ARRAY['2D'], ARRAY['Subtitulada'], false, false, NULL, NULL, 4.80),
('a0000000-0000-0000-0000-000000000006', 'Matrix', 'Un hacker informático descubre por medio de misteriosos rebeldes la verdadera naturaleza de su realidad y su papel en la guerra contra sus controladores.', 'https://images.justwatch.com/poster/8630777/s592/the-matrix.webp', 136, ARRAY['Ciencia Ficción', 'Cyberpunk', 'Acción'], 13, ARRAY['2D', '4D'], ARRAY['Subtitulada', 'Castellano'], true, false, NULL, NULL, 4.90),
('a0000000-0000-0000-0000-000000000007', 'Jurassic Park', 'Un multimillonario invita a un grupo de científicos a probar su nuevo parque temático poblado por dinosaurios clonados genéticamente antes de su apertura.', 'https://upload.wikimedia.org/wikipedia/en/e/e7/Jurassic_Park_poster.jpg', 127, ARRAY['Ciencia Ficción', 'Aventura'], 0, ARRAY['2D', '3D', '4D'], ARRAY['Subtitulada', 'Castellano'], true, false, NULL, NULL, 4.90),
('a0000000-0000-0000-0000-000000000008', 'El Quinto Elemento', 'En el siglo XXIII, un taxista de la ciudad de Nueva York se convierte involuntariamente en la figura central de la búsqueda de una nave cósmica mística.', 'https://images.justwatch.com/poster/8547372/s592/the-fifth-element.webp', 126, ARRAY['Ciencia Ficción', 'Aventura', 'Acción'], 13, ARRAY['2D', '3D'], ARRAY['Subtitulada'], false, false, NULL, NULL, 4.60),
('a0000000-0000-0000-0000-000000000009', 'Depredador', 'Un comando de las fuerzas especiales en una misión de rescate en la selva centroamericana es perseguido por un cazador alienígena invisible e implacable.', 'https://upload.wikimedia.org/wikipedia/en/9/95/Predator_Movie.jpg', 107, ARRAY['Ciencia Ficción', 'Acción'], 18, ARRAY['2D'], ARRAY['Subtitulada'], false, false, NULL, NULL, 4.50),
('a0000000-0000-0000-0000-000000000010', 'RoboCop', 'En un Detroit distópico infestado de crimen, un policía mortalmente herido regresa a las calles como un cyborg cibernético indestructible.', 'https://images.justwatch.com/poster/240562699/s592/robocop.webp', 102, ARRAY['Ciencia Ficción', 'Acción', 'Cyberpunk'], 18, ARRAY['2D'], ARRAY['Subtitulada'], false, false, NULL, NULL, 4.60),
('a0000000-0000-0000-0000-000000000011', 'El Vengador del Futuro', 'Un obrero de construcción descubre que sus recuerdos de unas vacaciones en Marte han sido implantados y que él era un agente secreto clave.', 'https://images.justwatch.com/poster/8547432/s592/total-recall.webp', 113, ARRAY['Ciencia Ficción', 'Acción'], 18, ARRAY['2D'], ARRAY['Subtitulada'], false, false, NULL, NULL, 4.50),
('a0000000-0000-0000-0000-000000000012', 'E.T. El Extraterrestre', 'Un niño solitario se hace amigo de un alienígena varado en la Tierra y lo ayuda a ponerse en contacto con su planeta natal para regresar a casa.', 'https://upload.wikimedia.org/wikipedia/en/6/66/E_t_the_extra_terrestrial_ver3.jpg', 115, ARRAY['Ciencia Ficción', 'Familia', 'Aventura'], 0, ARRAY['2D'], ARRAY['Castellano', 'Subtitulada'], false, false, NULL, NULL, 4.80),
('a0000000-0000-0000-0000-000000000013', 'Star Wars: El Imperio Contraataca', 'Mientras los rebeldes son perseguidos por el Imperio en la galaxia, Luke Skywalker comienza su entrenamiento Jedi con el legendario Maestro Yoda.', 'https://upload.wikimedia.org/wikipedia/en/3/3c/SW_-_Empire_Strikes_Back.jpg', 124, ARRAY['Ciencia Ficción', 'Aventura'], 0, ARRAY['2D', '3D'], ARRAY['Subtitulada', 'Castellano'], true, false, NULL, NULL, 4.90),
('a0000000-0000-0000-0000-000000000014', 'Los Cazafantasmas', 'Tres parapsicólogos expulsados de su universidad crean un servicio único de eliminación de fantasmas en la ciudad de Nueva York.', 'https://upload.wikimedia.org/wikipedia/en/2/2f/Ghostbusters_%281984%29_poster.jpg', 105, ARRAY['Ciencia Ficción', 'Comedia'], 0, ARRAY['2D'], ARRAY['Subtitulada', 'Castellano'], false, false, NULL, NULL, 4.70),
('a0000000-0000-0000-0000-000000000015', 'Tron', 'Un programador de computadora es transportado digitalmente dentro del mundo del software de una computadora donde debe luchar por sobrevivir.', 'https://upload.wikimedia.org/wikipedia/en/1/17/Tron_poster.jpg', 96, ARRAY['Ciencia Ficción', 'Cyberpunk'], 0, ARRAY['2D', '3D'], ARRAY['Subtitulada'], false, false, NULL, NULL, 4.40),
('a0000000-0000-0000-0000-000000000016', 'Akira', 'En Neo-Tokyo, el proyecto militar secreto de un gobierno pone en peligro a la ciudad cuando convierte a un miembro de una pandilla en un psíquico desenfrenado.', 'https://images.justwatch.com/poster/8537542/s592/akira.webp', 124, ARRAY['Ciencia Ficción', 'Animación', 'Cyberpunk'], 18, ARRAY['2D', '4D'], ARRAY['Subtitulada'], false, true, 3500.00, '2026-12-31T23:59:59Z', 4.80)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  synopsis = EXCLUDED.synopsis,
  poster_url = EXCLUDED.poster_url,
  genres = EXCLUDED.genres,
  formats = EXCLUDED.formats;

-- Insertar Productos Candy Bar
INSERT INTO public.candy_products (name, description, category, price, image_url, is_combo, points_cost) VALUES
('Combo VIP Pochoclos + Gaseosa 1L', 'Balde gigante de pochoclos salados o dulces + 2 vasos de 1L a elección.', 'combos', 4500.00, 'https://images.unsplash.com/photo-1585647347384-2593bc35786b?w=500', true, 500),
('Pochoclos Grandes Salados', 'Balde individual de pochoclos recién hechos.', 'pochoclos', 2500.00, 'https://images.unsplash.com/photo-1578849278619-e73505e9610f?w=500', false, 300),
('Gaseosa 500ml', 'Lata helada de Coca-Cola, Sprite o Fanta.', 'bebidas', 1200.00, 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=500', false, 150)
ON CONFLICT DO NOTHING;

-- Insertar Cupones de bienvenida
INSERT INTO public.coupons (code, discount_percentage, is_welcome_coupon) VALUES
('BIENVENIDA20', 20, true),
('CINEVIP10', 10, false)
ON CONFLICT (code) DO NOTHING;

-- ==============================================================================
-- 14. TABLA: redemptions (Canjes de Puntos por Recompensas y Vouchers)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.redemptions (
    id TEXT PRIMARY KEY,
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    reward_name TEXT NOT NULL,
    points_spent INT NOT NULL CHECK (points_spent > 0),
    redeemed_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'used', 'refunded')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Acceso total redemptions" ON public.redemptions;
CREATE POLICY "Acceso total redemptions" ON public.redemptions FOR ALL USING (true) WITH CHECK (true);

