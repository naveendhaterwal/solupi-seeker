const paths={
top:"M 300 42 L 528 42 Q 548 42 537 56 L 446 170 Q 434 185 414 185 L 286 185 C 258 185 242 200 241 226 L 236 324 C 172 300 112 258 112 206 C 112 148 214 42 300 42 Z",
bottom:"M 177 378 L 318 378 C 334 378 344 371 352 358 L 410 261 C 470 280 500 310 500 344 C 500 412 448 516 336 516 L 62 516 Q 40 516 53 500 L 148 392 Q 158 378 177 378 Z",
tri:"M 266 222 L 266 324 L 356 273 Z"};
const ox=40,oy=42;
const out={};
for(const [k,p] of Object.entries(paths)){
  const t=p.split(' ');let i=0,res=[],idx=0;
  for(const tok of t){ if(/^[A-Z]$/.test(tok)){res.push(tok);idx=0;} else {res.push(String(+tok-(idx%2===0?ox:oy)));idx++;} }
  out[k]=res.join(' ');
}
out.W=548-ox; out.H=516-oy; console.log(JSON.stringify(out,null,1));
require('fs').writeFileSync('final_mark.json',JSON.stringify(out));
