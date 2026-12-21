function analisarEtiquetasCanvas2(cv){
 // Contagem automatica de etiquetas (regioes com texto) em uma foto, 100% no navegador.
 // Pipeline: cinza -> gradiente -> limiar de Otsu -> dilatacao morfologica -> componentes conexos -> agrupa palavras em linhas -> agrupa linhas em blocos (etiquetas).
 const W=cv.width,H=cv.height,vazio={total:0,caixas:[]};
 if(!W||!H)return vazio;
 let px;try{px=cv.getContext("2d",{willReadFrequently:true}).getImageData(0,0,W,H).data;}catch(e){return vazio;}
 const N=W*H,gray=new Uint8Array(N);
 for(let i=0,j=0;i<N;i++,j+=4)gray[i]=(px[j]*77+px[j+1]*150+px[j+2]*29)>>8;
 const grad=new Uint8Array(N),hist=new Uint32Array(256);
 for(let y=1;y<H-1;y++){
  const r=y*W;
  for(let x=1;x<W-1;x++){
   const i=r+x;
   const gx=(gray[i-W+1]+(gray[i+1]<<1)+gray[i+W+1])-(gray[i-W-1]+(gray[i-1]<<1)+gray[i+W-1]);
   const gy=(gray[i+W-1]+(gray[i+W]<<1)+gray[i+W+1])-(gray[i-W-1]+(gray[i-W]<<1)+gray[i-W+1]);
   const g=Math.min(255,(Math.abs(gx)+Math.abs(gy))>>2);
   grad[i]=g;hist[g]++;
  }
 }
 let soma=0,pesoB=0,somaB=0,melhor=-1,limiar=18;const total=W*H;
 for(let t=0;t<256;t++)soma+=t*hist[t];
 for(let t=0;t<256;t++){
  pesoB+=hist[t];if(!pesoB)continue;const pesoF=total-pesoB;if(!pesoF)break;
  somaB+=t*hist[t];const mB=somaB/pesoB,mF=(soma-somaB)/pesoF;
  const v=pesoB*pesoF*(mB-mF)*(mB-mF);if(v>melhor){melhor=v;limiar=t;}
 }
 limiar=Math.max(16,Math.min(70,limiar+4));
 const edge=new Uint8Array(N);
 for(let i=0;i<N;i++)if(grad[i]>limiar)edge[i]=1;
 const rH=Math.max(2,Math.min(5,Math.round(W*0.006)));
 const hd=new Uint8Array(N);
 for(let y=0;y<H;y++){
  const r=y*W;let c=0;const lim=Math.min(W-1,rH);
  for(let x=0;x<=lim;x++)c+=edge[r+x];
  for(let x=0;x<W;x++){
   hd[r+x]=c>0?1:0;
   const add=x+rH+1,rem=x-rH;
   if(add<W)c+=edge[r+add];
   if(rem>=0)c-=edge[r+rem];
  }
 }
 const rV=Math.max(1,Math.min(2,Math.round(H*0.0035)));
 const dil=new Uint8Array(N);
 for(let x=0;x<W;x++){
  let c=0;const lim=Math.min(H-1,rV);
  for(let y=0;y<=lim;y++)c+=hd[y*W+x];
  for(let y=0;y<H;y++){
   dil[y*W+x]=c>0?1:0;
   const add=y+rV+1,rem=y-rV;
   if(add<H)c+=hd[add*W+x];
   if(rem>=0)c-=hd[rem*W+x];
  }
 }
 const comp=new Int32Array(N).fill(-1),pilha=new Int32Array(N),brutas=[];
 for(let i=0;i<N;i++){
  if(!dil[i]||comp[i]>=0)continue;
  const id=brutas.length;let top=0;pilha[top++]=i;comp[i]=id;
  let x0=W,x1=0,y0=H,y1=0,area=0,eArea=0;
  while(top){
   const p=pilha[--top];const y=(p/W)|0,x=p-y*W;
   area++;if(edge[p])eArea++;
   if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
   if(x>0&&dil[p-1]&&comp[p-1]<0){comp[p-1]=id;pilha[top++]=p-1;}
   if(x<W-1&&dil[p+1]&&comp[p+1]<0){comp[p+1]=id;pilha[top++]=p+1;}
   if(y>0&&dil[p-W]&&comp[p-W]<0){comp[p-W]=id;pilha[top++]=p-W;}
   if(y<H-1&&dil[p+W]&&comp[p+W]<0){comp[p+W]=id;pilha[top++]=p+W;}
  }
  brutas.push({x:x0,y:y0,w:x1-x0+1,h:y1-y0+1,area,eArea});
 }
 const juntar=(lista,teste)=>{
  let mudou=true;
  while(mudou){
   mudou=false;
   lista.sort((a,b)=>(a.y-b.y)||(a.x-b.x));
   for(let i=0;i<lista.length&&!mudou;i++){
    for(let j=i+1;j<lista.length;j++){
     const a=lista[i],b=lista[j];
     if(!teste(a,b))continue;
     const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y);
     lista[i]={x,y,w:Math.max(a.x+a.w,b.x+b.w)-x,h:Math.max(a.y+a.h,b.y+b.h)-y,area:a.area+b.area,eArea:a.eArea+b.eArea};
     lista.splice(j,1);mudou=true;break;
    }
   }
  }
  return lista;
 };
 const palavras=brutas.filter(b=>{
  if(b.w<Math.max(8,W*0.012)||b.h<Math.max(6,H*0.012)||b.h>H*0.16)return false;
  if(b.w/b.h<0.9||b.w/b.h>22)return false;
  const bb=b.w*b.h,dens=b.eArea/bb,fill=b.area/bb;
  return dens>=0.03&&dens<=0.55&&fill>=0.07;
 });
 const linhas=juntar(palavras.slice(),(a,b)=>{
  const ov=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
  if(ov<0.55*Math.min(a.h,b.h))return false;
  const hr=Math.max(a.h,b.h)/Math.min(a.h,b.h);if(hr>2)return false;
  const gap=Math.max(a.x,b.x)-Math.min(a.x+a.w,b.x+b.w);
  return gap<=Math.max(a.h,b.h)*1.1;
 }).filter(b=>{
  if(b.w/b.h<1.3||b.w/b.h>18)return false;
  if(b.h<Math.max(6,H*0.012))return false;
  if(b.eArea<24)return false;
  const dens=b.eArea/(b.w*b.h),fill=b.area/(b.w*b.h);
  if(b.h>H*0.13){
   if(b.h>H*0.16||b.eArea/(2*(b.w+b.h))<4)return false;
   return dens>=0.03&&dens<=0.62&&fill>=0.3;
  }
  return dens>=0.025&&dens<=0.62&&fill>=0.5;
 });
 const blocos=juntar(linhas.slice(),(a,b)=>{
  const cima=a.y<=b.y?a:b,baixo=a.y<=b.y?b:a;
  const gapV=baixo.y-(cima.y+cima.h);
  if(gapV<-0.6*Math.min(cima.h,baixo.h)||gapV>Math.min(cima.h,baixo.h)*1.25)return false;
  const ov=Math.min(cima.x+cima.w,baixo.x+baixo.w)-Math.max(cima.x,baixo.x);
  if(ov<0.35*Math.min(cima.w,baixo.w))return false;
  return true;
 });
 const finais=blocos.filter(b=>{
  const areaImg=W*H;
  if(b.w<W*0.04||b.h<H*0.02)return false;
  if(b.w*b.h>areaImg*0.6)return false;
  if(b.w/b.h<0.25||b.w/b.h>15)return false;
  if(b.eArea<40)return false;
  const dens=b.eArea/(b.w*b.h),fill=b.area/(b.w*b.h);
  return dens>=0.03&&dens<=0.62&&fill>=0.3;
 });
 const inter=(a,b)=>{const x=Math.max(a.x,b.x),y=Math.max(a.y,b.y),x2=Math.min(a.x+a.w,b.x+b.w),y2=Math.min(a.y+a.h,b.y+b.h);return x2>x&&y2>y?(x2-x)*(y2-y):0;};
 const unicos=finais.filter((b,i)=>!finais.some((o,j)=>j!==i&&(o.w*o.h>b.w*b.h||(o.w*o.h===b.w*b.h&&j<i))&&inter(b,o)>=0.7*b.w*b.h));
 return {total:unicos.length,caixas:unicos.map(b=>[b.x/W,b.y/H,b.w/W,b.h/H])};
}
