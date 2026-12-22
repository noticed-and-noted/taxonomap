-- Tables behind the paper's ClickHouse figures. Run in ClickHouse with user_files_path set to the folder of Parquet files.
-- `cell` first in the order means a map view reads only its own rows.

-- Species counts by hex, one table per hex size, so each zoom reads rows already at its size.
create table counts6 (grp UInt8, cell UInt64 codec(Delta, ZSTD), species UInt32 codec(ZSTD), latest UInt16 codec(ZSTD), records UInt64 codec(T64, ZSTD))
engine = MergeTree order by (grp, cell, species);
insert into counts6 select grp, cell, species, latest, records from file('counts6.parquet');

create table counts5 as counts6;
insert into counts5 select grp, h3ToParent(cell, 5) as parent, species, max(latest), sum(records) from counts6 group by grp, parent, species
settings max_bytes_before_external_group_by = 3000000000;
create table counts4 as counts6;
insert into counts4 select grp, h3ToParent(cell, 4) as parent, species, max(latest), sum(records) from counts5 group by grp, parent, species;
create table counts3 as counts6;
insert into counts3 select grp, h3ToParent(cell, 3) as parent, species, max(latest), sum(records) from counts4 group by grp, parent, species;

-- The same counts split by year, for one in 16 areas.
create table years5 (grp UInt8, cell UInt64 codec(Delta, ZSTD), species UInt32 codec(ZSTD), year UInt16 codec(Delta, ZSTD), records UInt32 codec(T64, ZSTD))
engine = MergeTree order by (grp, cell, species, year);
insert into years5 select grp, cell, species, y, n from file('years.parquet');

-- One row per record, with only the columns the estimates and the main filters need, for one in 100 of the snapshot's files.
create table records (cell UInt64 codec(Delta, ZSTD), species UInt32 codec(ZSTD), grp UInt8 codec(ZSTD), year UInt16 codec(ZSTD), day Int32 codec(ZSTD), recorder UInt32 codec(ZSTD), dataset UInt32 codec(ZSTD))
engine = MergeTree order by (grp, h3ToParent(cell, 5), species, day);
insert into records select cell, species, grp, ifNull(year, 0), ifNull(d, 0), ifNull(recorder, 0), dataset from file('slim.parquet');
