-- Step 13: geo-grid scans. One scan checks a business's map rank from a grid of points around
-- the tracked query's location. geo_scans is one row per scan, geo_scan_points one row per grid
-- point. position is NULL when the business was not in the top 20 there, and failed is true when
-- the search for that point errored, so a failed point is never shown as "not ranking".
-- top_json holds the first few listings seen at that point as a small JSON array.
CREATE TABLE IF NOT EXISTS geo_scans (
  id SERIAL PRIMARY KEY,
  query_id INTEGER NOT NULL REFERENCES queries (id) ON DELETE CASCADE,
  business_id INTEGER NOT NULL REFERENCES businesses (id) ON DELETE CASCADE,
  center_lat DOUBLE PRECISION NOT NULL,
  center_lng DOUBLE PRECISION NOT NULL,
  grid_size INTEGER NOT NULL,
  radius_m INTEGER NOT NULL,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_geo_scans_business_created ON geo_scans (business_id, created_at DESC);

CREATE TABLE IF NOT EXISTS geo_scan_points (
  id SERIAL PRIMARY KEY,
  scan_id INTEGER NOT NULL REFERENCES geo_scans (id) ON DELETE CASCADE,
  row_idx INTEGER NOT NULL,
  col_idx INTEGER NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  position INTEGER,
  found BOOLEAN NOT NULL,
  failed BOOLEAN NOT NULL DEFAULT false,
  top_json JSONB,
  UNIQUE (scan_id, row_idx, col_idx)
);

CREATE INDEX IF NOT EXISTS idx_geo_scan_points_scan_id ON geo_scan_points (scan_id);
