import duckdb,glob,os,time
c=duckdb.connect('fr.db'); c.sql("""create or replace table p as select names."primary" n, brand.names."primary" b, confidence c, addresses[1].freeform a, addresses[1].locality l, addresses[1].postcode z, basic_category g, bbox.xmin x, bbox.ymin y, sources[1].dataset d from read_parquet('raw/*.parquet') where addresses[1].country in('FR','MC') and coalesce(operating_status,'open')<>'permanently_closed' and names."primary" is not null""")
q=lambda s:print(c.sql(s).fetchall())
