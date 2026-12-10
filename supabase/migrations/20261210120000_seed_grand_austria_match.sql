-- Seed Grand Austria Hotel match from 2023-12-21 (Residencial Nathalia)
insert into public.matches (
  game,
  id,
  match_date,
  variant,
  venue,
  city,
  latitude,
  longitude,
  players
) values (
  'Grand Austria Hotel',
  '202312211',
  '2023-12-21',
  'Base',
  'Residencial Nathalia',
  'João Pessoa',
  -7.078982087064338,
  -34.840578670775535,
  '[
    {
      "name": "Anderson",
      "rank": 1,
      "score": 138,
      "won": true,
      "wonder": "",
      "categories": {
        "emperor": 3,
        "politics": 25,
        "track": 65,
        "staff": 18,
        "rooms": 23,
        "leftovers": 4,
        "cafe": 0
      }
    },
    {
      "name": "Ítalo",
      "rank": 2,
      "score": 118,
      "won": false,
      "wonder": "",
      "categories": {
        "emperor": 3,
        "politics": 30,
        "track": 61,
        "staff": 0,
        "rooms": 20,
        "leftovers": 4,
        "cafe": 0
      }
    }
  ]'::jsonb
)
on conflict (game, id) do nothing;
