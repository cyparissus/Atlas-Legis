/**
 * build-geography.mjs: writes _src/geo/ (state outlines, each school's position, and the
 * terrain worked out from how close the schools are to each other).
 *
 * Only needed when a school is added or moves. It is the one script with dependencies, so
 * install them outside this folder:
 *   mkdir %TEMP%\atlas-geo && cd %TEMP%\atlas-geo
 *   npm install us-atlas topojson-client topojson-simplify d3-geo d3-contour
 *   copy this file there, then:  node build-geography.mjs "<path to the Atlas-Legis folder>"
 */
import fs from 'fs';import * as topo from 'topojson-client';import * as simp from 'topojson-simplify';import {geoAlbersUsa,geoMercator,geoPath} from 'd3-geo';import {contours} from 'd3-contour';
const R=process.argv[2];const us=JSON.parse(fs.readFileSync('node_modules/us-atlas/states-10m.json'));const M=Object.values(JSON.parse(fs.readFileSync(R+'/data/master.json')).schools);
const W=1000,H=620;const al=geoAlbersUsa().scale(1290).translate([W/2-10,H/2-10]);const pr=geoMercator().center([-66.45,18.22]).scale(1500).translate([950,520]);
const FIPS={'01':'AL','02':'AK','04':'AZ','05':'AR','06':'CA','08':'CO','09':'CT',10:'DE',11:'DC',12:'FL',13:'GA',15:'HI',16:'ID',17:'IL',18:'IN',19:'IA',20:'KS',21:'KY',22:'LA',23:'ME',24:'MD',25:'MA',26:'MI',27:'MN',28:'MS',29:'MO',30:'MT',31:'NE',32:'NV',33:'NH',34:'NJ',35:'NM',36:'NY',37:'NC',38:'ND',39:'OH',40:'OK',41:'OR',42:'PA',44:'RI',45:'SC',46:'SD',47:'TN',48:'TX',49:'UT',50:'VT',51:'VA',53:'WA',54:'WV',55:'WI',56:'WY',72:'PR'};
const pre=simp.presimplify(us);const lo=simp.simplify(pre,simp.quantile(pre,.24)),hi=simp.simplify(pre,simp.quantile(pre,.6));
const ringsOf=(t,proj,minA)=>{const out={};for(const g of t.objects.states.geometries){const id=FIPS[g.id];if(!id)continue;const P=id==='PR'?pr:proj;const f=topo.feature(t,g);const polys=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;let rs=[];for(const p of polys){const r=p[0].map(c=>P(c)).filter(Boolean).map(c=>[+c[0].toFixed(1),+c[1].toFixed(1)]);if(r.length<4)continue;let a=0;for(let i=0;i<r.length;i++){const q=r[(i+1)%r.length];a+=r[i][0]*q[1]-q[0]*r[i][1]}rs.push([Math.abs(a/2),r])}rs.sort((a,b)=>b[0]-a[0]);rs=rs.filter((x,i)=>i===0||x[0]>minA).slice(0,8);out[id]=rs.map(x=>x[1])}return out};
const states=ringsOf(lo,al,9),fine=ringsOf(hi,al,1.5);
const pts=M.map(s=>{const p=/PR$/.test(s.city)?pr([s.lng,s.lat]):al([s.lng,s.lat]);if(!p)console.log('NO PROJ',s.slug,s.lat,s.lng);return{slug:s.slug,x:+p[0].toFixed(1),y:+p[1].toFixed(1),st:s.city.slice(-2)}});
// density field of the schools themselves (gaussian kernel), marching-squares contours
const g=4,nx=W/g|0,ny=H/g|0;const field=(sig,w)=>{const F=new Float64Array(nx*ny);for(const p of pts){const cx=p.x/g,cy=p.y/g,s=sig/g,r=Math.ceil(s*3.4);for(let j=Math.max(0,cy-r|0);j<Math.min(ny,cy+r);j++)for(let i=Math.max(0,cx-r|0);i<Math.min(nx,cx+r);i++){const d=((i+.5-cx)**2+(j+.5-cy)**2)/(2*s*s);F[j*nx+i]+=w*Math.exp(-d)}}return F};
const F=field(26,1),F2=field(11,.55);for(let i=0;i<F.length;i++)F[i]+=F2[i];const max=Math.max(...F);console.log('max',max);
const lv=[.35,.8,1.4,2.2,3.2,4.5,6,8,10.5,13.5,17].filter(v=>v<max);
const dp=(r,e)=>{if(r.length<3)return r;const s=(a,b)=>{let m=0,k=0;const [x1,y1]=r[a],[x2,y2]=r[b],L=Math.hypot(x2-x1,y2-y1)||1e-9;for(let i=a+1;i<b;i++){const d=L<1e-6?Math.hypot(r[i][0]-x1,r[i][1]-y1):Math.abs((x2-x1)*(y1-r[i][1])-(x1-r[i][0])*(y2-y1))/L;if(d>m){m=d;k=i}}return m>e?[...s(a,k).slice(0,-1),...s(k,b)]:[r[a],r[b]]};const h=r.length>>1;return [...s(0,h).slice(0,-1),...s(h,r.length-1)]};
const C=contours().size([nx,ny]).smooth(true).thresholds(lv)(F).map((c,i)=>({v:lv[i],rings:c.coordinates.flat().map(r=>dp(r.map(([x,y])=>[x*g,y*g]),.7).map(([x,y])=>[+x.toFixed(1),+y.toFixed(1)])).filter(r=>r.length>5)}));
fs.mkdirSync(R+'/_src/geo',{recursive:true});const out={note:'Generated once by a build-time script from us-atlas (US Census Bureau, public domain; packaged under ISC) and data/master.json coordinates. Projection: Albers USA, Puerto Rico inset.',w:W,h:H,states,terrain:C};
fs.writeFileSync(R+'/_src/geo/us.json',JSON.stringify(out));fs.writeFileSync(R+'/_src/geo/points.json','{\n'+pts.map(p=>JSON.stringify(p.slug)+':'+JSON.stringify({x:p.x,y:p.y,st:p.st})).join(',\n')+'\n}\n');fs.writeFileSync(R+'/_src/geo/states-fine.json',JSON.stringify(fine));
const n=o=>Object.values(o).flat().reduce((a,r)=>a+r.length,0);console.log('states',Object.keys(states).length,n(states),'fine',n(fine),'terrain',C.map(c=>c.rings.length+'/'+c.rings.reduce((a,r)=>a+r.length,0)).join(' '),fs.statSync(R+'/_src/geo/us.json').size,fs.statSync(R+'/_src/geo/states-fine.json').size);

