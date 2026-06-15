-- Replace the full-text search trigger function to strip HTML tags from
-- description before indexing. Prevents <strong>, <a href>, etc. from
-- polluting the search index now that descriptions are stored as HTML.
CREATE OR REPLACE FUNCTION datasets_search_vector_update() RETURNS trigger AS $$
BEGIN
  NEW.search_vector :=
    setweight(to_tsvector('english', coalesce(NEW.title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(array_to_string(NEW.tags, ' '), '')), 'B') ||
    setweight(to_tsvector('english', regexp_replace(coalesce(NEW.description, ''), '<[^>]+>', ' ', 'g')), 'C');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
