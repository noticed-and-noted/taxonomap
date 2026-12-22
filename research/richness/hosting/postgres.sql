-- Tables behind the paper's Postgres figures. psql -f postgres.sql, then copy in the two exports named below.

-- The whole world as one row per hex, its species and their records side by side. Small, and quick to fetch by hex.
create table lists (grp smallint, cell bigint, observed int, records int[], species int[]);
alter table lists alter species set compression lz4;
\copy lists from 'lists.tsv'
create unique index lists_key on lists (grp, cell) include (observed);

-- Britain and Ireland as one row per species and hex: what adding up counts in Postgres itself needs.
create table britain (cell bigint, species int, records int, latest smallint, grp smallint);
\copy britain from 'britain.tsv'
create index britain_key on britain (grp, cell) include (species, records);

vacuum analyze lists;
vacuum analyze britain;
