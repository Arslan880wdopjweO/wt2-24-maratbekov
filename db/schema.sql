BEGIN;

CREATE TABLE IF NOT EXISTS artists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  nationality text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT artists_name_length CHECK (char_length(trim(name)) BETWEEN 2 AND 120)
);
CREATE UNIQUE INDEX IF NOT EXISTS artists_name_ci_unique ON artists (lower(name));
CREATE INDEX IF NOT EXISTS artists_name_search_idx ON artists (lower(name));

CREATE TABLE IF NOT EXISTS artworks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id uuid NOT NULL REFERENCES artists(id) ON DELETE RESTRICT,
  title text NOT NULL,
  year integer NOT NULL,
  medium text NOT NULL,
  dimensions text NOT NULL,
  on_display boolean NOT NULL DEFAULT false,
  external_artwork_id bigint UNIQUE,
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT artworks_title_length CHECK (char_length(trim(title)) BETWEEN 2 AND 200),
  CONSTRAINT artworks_year_range CHECK (year BETWEEN -4000 AND 3000),
  CONSTRAINT artworks_medium_valid CHECK (medium IN ('Painting', 'Sculpture', 'Photography', 'Drawing', 'Print', 'Textile', 'Installation')),
  CONSTRAINT artworks_dimensions_length CHECK (char_length(trim(dimensions)) BETWEEN 2 AND 100)
);
CREATE UNIQUE INDEX IF NOT EXISTS artworks_title_artist_year_unique ON artworks (lower(title), artist_id, year);
CREATE INDEX IF NOT EXISTS artworks_artist_id_idx ON artworks (artist_id);
CREATE INDEX IF NOT EXISTS artworks_title_search_idx ON artworks (lower(title));
CREATE INDEX IF NOT EXISTS artworks_medium_idx ON artworks (medium);
CREATE INDEX IF NOT EXISTS artworks_year_idx ON artworks (year);

CREATE TABLE IF NOT EXISTS exhibitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  venue text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT exhibitions_title_length CHECK (char_length(trim(title)) BETWEEN 2 AND 200),
  CONSTRAINT exhibitions_venue_length CHECK (char_length(trim(venue)) BETWEEN 2 AND 200),
  CONSTRAINT exhibitions_date_order CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS exhibitions_title_search_idx ON exhibitions (lower(title));
CREATE INDEX IF NOT EXISTS exhibitions_start_date_idx ON exhibitions (start_date);

CREATE TABLE IF NOT EXISTS exhibition_artworks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exhibition_id uuid NOT NULL REFERENCES exhibitions(id) ON DELETE CASCADE,
  artwork_id uuid NOT NULL REFERENCES artworks(id) ON DELETE RESTRICT,
  position integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT exhibition_artworks_position_positive CHECK (position > 0),
  CONSTRAINT exhibition_artworks_once UNIQUE (exhibition_id, artwork_id),
  CONSTRAINT exhibition_positions_unique UNIQUE (exhibition_id, position)
);
CREATE INDEX IF NOT EXISTS exhibition_artworks_exhibition_id_idx ON exhibition_artworks (exhibition_id);
CREATE INDEX IF NOT EXISTS exhibition_artworks_artwork_id_idx ON exhibition_artworks (artwork_id);

COMMIT;
