import urllib.request,struct,io,sys,concurrent.futures as cf
import pyarrow.parquet as pq, pyarrow as pa
B='https://overturemaps-us-west-2.s3.amazonaws.com/'
class R(io.RawIOBase):
    def __init__(s,u,n): s.u,s.n,s.p=u,n,0
    def readable(s): return True
    def seekable(s): return True
    def seek(s,o,w=0): s.p=o if w==0 else s.p+o if w==1 else s.n+o; return s.p
    def tell(s): return s.p
    def read(s,n=-1):
        if n<0: n=s.n-s.p
        if n==0: return b''
        for k in range(4):
            try: d=urllib.request.urlopen(urllib.request.Request(s.u,headers={'Range':f'bytes={s.p}-{s.p+n-1}'}),timeout=40).read(); break
            except Exception as e:
                if k==3: raise
        s.p+=len(d); return d
BOX=(-5.3,41.2,9.7,51.2)
def look(l):
    k,n=l.split('\t') if '\t' in l else l.split(); f=pq.ParquetFile(R(B+k,int(n))); m=f.metadata; ix={m.schema.column(i).path:i for i in range(m.num_columns)}; g=[]
    for r in range(m.num_row_groups):
        c=lambda p:m.row_group(r).column(ix[p]).statistics
        if c('bbox.xmin').min<=BOX[2] and c('bbox.xmax').max>=BOX[0] and c('bbox.ymin').min<=BOX[3] and c('bbox.ymax').max>=BOX[1]: g.append(r)
    return k,n,g,m.num_row_groups,m.num_rows
if __name__=='__main__':
    with cf.ThreadPoolExecutor(8) as x:
        for r in x.map(look,open('files.txt').read().strip().split('\n')): print(r[0][-60:],r[1],len(r[2]),r[3],r[4])
    k=open('files.txt').readline().split(); print(pq.ParquetFile(R(B+k[0],int(k[1]))).schema_arrow)
