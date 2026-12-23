import sys,os,pyarrow.dataset as ds,pyarrow.fs as fs,pyarrow.compute as pc,pyarrow.parquet as pq
import urllib.request,re
rel=sys.argv[1]; th,ty=sys.argv[2].split('/')
x0,y0,x1,y1=7.255,43.665,7.45,43.765
s=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY'),tls_ca_file_path='/root/.ccr/ca-bundle.crt') if 0 else fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY'))
d=ds.dataset(f'overturemaps-us-west-2/release/{rel}/theme={th}/type={ty}/',filesystem=s)
f=(pc.field('bbox','xmin')<x1)&(pc.field('bbox','xmax')>x0)&(pc.field('bbox','ymin')<y1)&(pc.field('bbox','ymax')>y0)
want=['id','geometry','names','class','subtype','connectors','road_flags','population']
t=d.to_table(columns=[c for c in want if c in d.schema.names],filter=f)
pq.write_table(t,ty+'.parquet');print(ty,t.num_rows)
