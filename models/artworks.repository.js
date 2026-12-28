import { randomUUID } from "node:crypto";
import { pool } from "./db.js";

const artworkColumns = `
  a.id, a.title, artist.name AS artist, a.year, a.medium, a.dimensions,
  a.on_display AS "onDisplay", a.external_artwork_id AS "externalArtworkId",
  a.image_url AS "imageUrl", a.created_at AS "createdAt", a.updated_at AS "updatedAt"`;

function artworkFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    year: row.year,
    medium: row.medium,
    dimensions: row.dimensions,
    onDisplay: row.onDisplay,
    ...(row.externalArtworkId === null ? {} : { externalArtworkId: Number(row.externalArtworkId) }),
    ...(row.imageUrl ? { imageUrl: row.imageUrl } : {}),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    ...(row.exhibitions === undefined ? {} : { exhibitions: row.exhibitions }),
  };
}

export async function findAll() {
  const { rows } = await pool.query(`
    SELECT ${artworkColumns}
    FROM artworks a JOIN artists artist ON artist.id = a.artist_id
    ORDER BY a.title`);
  return rows.map(artworkFromRow);
}

export async function findById(id) {
  const { rows } = await pool.query(`
    SELECT ${artworkColumns},
      COALESCE(json_agg(json_build_object(
        'id', e.id, 'title', e.title, 'venue', e.venue,
        'startDate', e.start_date, 'endDate', e.end_date,
        'position', ea.position, 'associationId', ea.id
      ) ORDER BY ea.position) FILTER (WHERE e.id IS NOT NULL), '[]'::json) AS exhibitions
    FROM artworks a JOIN artists artist ON artist.id = a.artist_id
    LEFT JOIN exhibition_artworks ea ON ea.artwork_id = a.id
    LEFT JOIN exhibitions e ON e.id = ea.exhibition_id
    WHERE a.id = $1
    GROUP BY a.id, artist.name`, [id]);
  return artworkFromRow(rows[0]);
}

export async function list({ q = "", medium = "", onDisplay, page = 1, limit = 20, sort = "title", order = "asc" }) {
  const values = [];
  const where = [];
  if (q) {
    values.push(`%${q}%`);
    const parameter = `$${values.length}`;
    where.push(`(a.title ILIKE ${parameter} OR artist.name ILIKE ${parameter} OR a.medium ILIKE ${parameter} OR a.dimensions ILIKE ${parameter})`);
  }
  if (medium) {
    values.push(medium);
    where.push(`a.medium = $${values.length}`);
  }
  if (onDisplay !== undefined) {
    values.push(onDisplay);
    where.push(`a.on_display = $${values.length}`);
  }
  const fromWhere = `FROM artworks a JOIN artists artist ON artist.id = a.artist_id${where.length ? ` WHERE ${where.join(" AND ")}` : ""}`;
  const countResult = await pool.query(`SELECT count(*)::integer AS total ${fromWhere}`, values);
  const sortColumns = { title: "a.title", artist: "artist.name", year: "a.year", createdAt: "a.created_at", medium: "a.medium" };
  const direction = order === "desc" ? "DESC" : "ASC";
  const offset = (page - 1) * limit;
  const rowValues = [...values, limit, offset];
  const { rows } = await pool.query(`
    SELECT ${artworkColumns} ${fromWhere}
    ORDER BY ${sortColumns[sort]} ${direction}, a.id ASC
    LIMIT $${values.length + 1} OFFSET $${values.length + 2}`, rowValues);
  return { data: rows.map(artworkFromRow), total: countResult.rows[0].total };
}

export async function create(values) {
  const id = values.id || randomUUID();
  const { rows } = await pool.query(`
    WITH artist_row AS (
      INSERT INTO artists (name) VALUES ($2)
      ON CONFLICT (lower(name)) DO UPDATE SET name = artists.name
      RETURNING id
    )
    INSERT INTO artworks (id, artist_id, title, year, medium, dimensions, on_display, external_artwork_id, image_url)
    SELECT $1, artist_row.id, $3, $4, $5, $6, $7, $8, $9 FROM artist_row
    RETURNING id`, [id, values.artist, values.title, values.year, values.medium, values.dimensions, values.onDisplay,
    values.externalArtworkId ?? null, values.imageUrl ?? null]);
  return findById(rows[0].id);
}

export async function update(id, changes) {
  const { rows: artistRows } = await pool.query(`
    INSERT INTO artists (name) VALUES ($1)
    ON CONFLICT (lower(name)) DO UPDATE SET name = artists.name
    RETURNING id`, [changes.artist]);
  const result = await pool.query(`
    UPDATE artworks SET artist_id = $2, title = $3, year = $4, medium = $5,
      dimensions = $6, on_display = $7,
      external_artwork_id = COALESCE($8, external_artwork_id),
      image_url = COALESCE($9, image_url), updated_at = now()
    WHERE id = $1 RETURNING id`, [id, artistRows[0].id, changes.title, changes.year,
    changes.medium, changes.dimensions, changes.onDisplay, changes.externalArtworkId ?? null, changes.imageUrl ?? null]);
  return result.rowCount ? findById(result.rows[0].id) : null;
}

export async function remove(id) {
  const result = await pool.query("DELETE FROM artworks WHERE id = $1", [id]);
  return result.rowCount > 0;
}

export async function listExhibitionsForArtwork(id) {
  const { rows } = await pool.query(`
    SELECT ea.id AS "associationId", e.id, e.title, e.venue,
      e.start_date AS "startDate", e.end_date AS "endDate", ea.position
    FROM exhibition_artworks ea JOIN exhibitions e ON e.id = ea.exhibition_id
    WHERE ea.artwork_id = $1 ORDER BY ea.position, e.start_date`, [id]);
  return rows;
}

export async function attachArtworkToExhibition(artworkId, exhibitionId, position) {
  const { rows } = await pool.query(`
    INSERT INTO exhibition_artworks (exhibition_id, artwork_id, position)
    VALUES ($1, $2, $3) RETURNING id`, [exhibitionId, artworkId, position]);
  const { rows: association } = await pool.query(`
    SELECT ea.id AS "associationId", e.id, e.title, e.venue,
      e.start_date AS "startDate", e.end_date AS "endDate", ea.position
    FROM exhibition_artworks ea JOIN exhibitions e ON e.id = ea.exhibition_id
    WHERE ea.id = $1`, [rows[0].id]);
  return association[0];
}

export async function createExhibitionWithArtworks(values) {
  const client = await pool.connect();
  const id = randomUUID();
  try {
    await client.query("BEGIN");
    await client.query(`INSERT INTO exhibitions (id, title, venue, start_date, end_date)
      VALUES ($1, $2, $3, $4, $5)`, [id, values.title, values.venue, values.startDate, values.endDate]);
    for (const [index, artworkId] of values.artworkIds.entries()) {
      await client.query(`INSERT INTO exhibition_artworks (exhibition_id, artwork_id, position)
        VALUES ($1, $2, $3)`, [id, artworkId, index + 1]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return findExhibitionById(id);
}

export async function findExhibitionById(id) {
  const { rows } = await pool.query(`
    SELECT e.id, e.title, e.venue, e.start_date AS "startDate", e.end_date AS "endDate",
      COALESCE(json_agg(json_build_object('id', a.id, 'title', a.title, 'position', ea.position)
        ORDER BY ea.position) FILTER (WHERE a.id IS NOT NULL), '[]'::json) AS artworks
    FROM exhibitions e
    LEFT JOIN exhibition_artworks ea ON ea.exhibition_id = e.id
    LEFT JOIN artworks a ON a.id = ea.artwork_id
    WHERE e.id = $1 GROUP BY e.id`, [id]);
  return rows[0] ?? null;
}

export async function getExhibitionById(id) {
  return findExhibitionById(id);
}

export async function reportExhibitionArtworkCounts() {
  const { rows } = await pool.query(`
    SELECT e.id, e.title, e.venue, count(ea.artwork_id)::integer AS "artworkCount"
    FROM exhibitions e LEFT JOIN exhibition_artworks ea ON ea.exhibition_id = e.id
    GROUP BY e.id, e.title, e.venue ORDER BY e.title`);
  return rows;
}

export async function reportArtworkCountsByMedium() {
  const { rows } = await pool.query(`
    SELECT medium, count(*)::integer AS "artworkCount"
    FROM artworks GROUP BY medium ORDER BY medium`);
  return rows;
}
