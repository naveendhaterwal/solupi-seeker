// Outlines the SolUPI wordmark (Sora Bold, tracking -30) to SVG paths with the bbox at the origin.
const fs=require('fs');const ot=require('opentype.js');
const font=ot.parse(fs.readFileSync('node_modules/@expo-google-fonts/sora/700Bold/Sora_700Bold.ttf').buffer);
const tmFont=ot.parse(fs.readFileSync('node_modules/@expo-google-fonts/sora/600SemiBold/Sora_600SemiBold.ttf').buffer);
// Sora's 'l' carries a flag that reads as '1' at small sizes; the brand uses a plain stem.
function plainStem(f,lPath,pen,y,sz){const I=f.charToGlyph('I').getPath(0,y,sz).getBoundingBox();const stem=I.x2-I.x1;const b=lPath.getBoundingBox();
  const p=new ot.Path();const x1=b.x2-stem;p.moveTo(x1,b.y1);p.lineTo(b.x2,b.y1);p.lineTo(b.x2,b.y2);p.lineTo(x1,b.y2);p.close();return p;}
function layout(f,str,x,y,sz,tr){const s=sz/f.unitsPerEm;let pen=x;const paths=[];for(const ch of str){const g=f.charToGlyph(ch);let gp=g.getPath(pen,y,sz);if(ch==='l')gp=plainStem(f,gp,pen,y,sz);paths.push(gp);pen+=(g.advanceWidth+tr)*s;}return {paths,end:pen};}
function bbox(paths){let a=[1e9,1e9,-1e9,-1e9];for(const p of paths){const b=p.getBoundingBox();a=[Math.min(a[0],b.x1),Math.min(a[1],b.y1),Math.max(a[2],b.x2),Math.max(a[3],b.y2)];}return a;}
const SIZE=100,TRACK=-30;
function build(ox,oy){
  const sol=layout(font,'Sol',ox,100+oy,SIZE,TRACK), upi=layout(font,'UPI',sol.end,100+oy,SIZE,TRACK);
  const [x1,y1,x2]=bbox([...sol.paths,...upi.paths]);
  const tm=layout(tmFont,'TM',x2+3,y1+13,15,-10);
  return {sol,upi,tm,b:bbox([...sol.paths,...upi.paths]),tb:bbox(tm.paths)};
}
const first=build(0,0); const [mx,my]=first.b;
const r=build(-mx,-my);
const n=v=>+v.toFixed(2);
const ser=p=>p.commands.map(c=>c.type==='M'||c.type==='L'?`${c.type}${n(c.x)} ${n(c.y)}`:c.type==='Q'?`Q${n(c.x1)} ${n(c.y1)} ${n(c.x)} ${n(c.y)}`:c.type==='C'?`C${n(c.x1)} ${n(c.y1)} ${n(c.x2)} ${n(c.y2)} ${n(c.x)} ${n(c.y)}`:'Z').join('');
const d=ps=>ps.paths.map(ser).join(' ');
const out={sol:d(r.sol),upi:d(r.upi),tm:d(r.tm),W:+r.b[2].toFixed(2),Wtm:+r.tb[2].toFixed(2),H:+r.b[3].toFixed(2)};
if(/NaN/.test(JSON.stringify(out))) throw new Error('NaN in output');
fs.writeFileSync('wordmark.json',JSON.stringify(out));console.log(out.W,out.Wtm,out.H, r.b);
