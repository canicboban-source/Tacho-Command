CREATE TABLE page_open_counts (
  day TEXT NOT NULL,
  country TEXT NOT NULL,
  surface TEXT NOT NULL,
  opens INTEGER NOT NULL,
  PRIMARY KEY (day, country, surface)
);
