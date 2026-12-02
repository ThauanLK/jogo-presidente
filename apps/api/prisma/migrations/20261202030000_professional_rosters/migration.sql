BEGIN;

CREATE FUNCTION fill_scenario_rosters(game_save_id UUID, target_clubs UUID[], starts_on DATE) RETURNS void
LANGUAGE SQL AS $roster$
    WITH positions(position, first_slot, required) AS (
        VALUES ('Goleiro', 1, 3), ('Zagueiro', 4, 5), ('Lateral', 9, 4),
               ('Volante', 13, 3), ('Meia', 16, 4), ('Atacante', 20, 4)
    ),
    names AS (
        SELECT ARRAY[
            'Ademir', 'Alan', 'Anderson', 'Artur', 'Breno', 'César', 'Diego', 'Diogo',
            'Eduardo', 'Elias', 'Fábio', 'Fernando', 'Gustavo', 'Heitor', 'Henrique',
            'Júlio', 'Leonardo', 'Luan', 'Miguel', 'Otávio', 'Pedro', 'Ricardo',
            'Samuel', 'Tadeu', 'Vinícius', 'William'
        ] AS given_names,
        ARRAY[
            'Abreu', 'Amaral', 'Andrade', 'Barbosa', 'Campos', 'Carvalho', 'Coelho', 'Corrêa',
            'Ferreira', 'Figueira', 'Fonseca', 'Garcia', 'Gomes', 'Lima', 'Lopes',
            'Machado', 'Magalhães', 'Mendes', 'Miranda', 'Moura', 'Nunes', 'Oliveira',
            'Rezende', 'Santana', 'Souza', 'Vieira', 'Xavier'
        ] AS family_names
    ),
    clubs AS (
        SELECT c.id, c."saveId", c."isManaged", decode(md5(c.name), 'hex') AS profile
        FROM "Club" c
        WHERE c."saveId" = game_save_id AND c.id = ANY(target_clubs)
    ),
    occupied AS (
        SELECT p."clubId", p.position, COUNT(*)::INTEGER AS total
        FROM "Person" p JOIN clubs c ON c.id = p."clubId"
        WHERE p."saveId" = game_save_id AND p.active AND p.role <> 'Atleta da base'
        GROUP BY p."clubId", p.position
    ),
    vacancies AS (
        SELECT c.id AS club_id, c."saveId", c.profile, p.position, p.first_slot + vacancy.number - 1 AS slot,
               CASE WHEN c."isManaged" THEN 64 ELSE 61 + get_byte(c.profile, 0) % 6 END AS baseline
        FROM clubs c CROSS JOIN positions p
        LEFT JOIN occupied o ON o."clubId" = c.id AND o.position = p.position
        CROSS JOIN LATERAL generate_series(COALESCE(o.total, 0) + 1, p.required) AS vacancy(number)
    ),
    recruits AS (
        SELECT v.*, v.baseline + (get_byte(v.profile, 3) + 7 * v.slot) % 13 - 6 AS skill,
               concat_ws(' ', given_names[1 + (get_byte(v.profile, 1) + v.slot) % cardinality(given_names)],
                         family_names[1 + (get_byte(v.profile, 2) + v.slot * 5) % cardinality(family_names)]) AS name
        FROM vacancies v CROSS JOIN names
    ),
    players AS (
        INSERT INTO "Person" (id, "saveId", "clubId", name, role, skill, "weeklyWageCents", position, "marketValueCents")
        SELECT gen_random_uuid(), "saveId", club_id, name, 'Jogador', skill, 30000 + (skill - 50) * 1200,
               position, 2000000 + (skill - 50) * 225000
        FROM recruits
        RETURNING id, "saveId", "clubId", "weeklyWageCents"
    )
    INSERT INTO "PlayerContract" (id, "saveId", "playerId", "clubId", "startsOn", "endsOn", "weeklyWageCents", "autoRenew")
    SELECT gen_random_uuid(), "saveId", id, "clubId", starts_on,
           make_date(EXTRACT(YEAR FROM starts_on)::INTEGER, 12, 31), "weeklyWageCents", true
    FROM players;
$roster$;

SELECT fill_scenario_rosters(g."saveId", array_agg(c.id), g."currentDate")
FROM "GameClock" g JOIN "Club" c ON c."saveId" = g."saveId"
GROUP BY g."saveId", g."currentDate";

COMMIT;
