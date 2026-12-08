// Exports canonical brand SVGs and the PNG app icons derived from them.
const fs=require('fs');const {Resvg}=require('@resvg/resvg-js');
const FE='/Users/n2/Desktop/SolUpi/frontend';
const src=fs.readFileSync(FE+'/src/components/brand/logoPaths.ts','utf8');
const get=(k)=>src.match(new RegExp(k+': "([^"]+)"'))[1]; const num=(blk,k)=>+src.split(blk)[1].match(new RegExp(k+': ([\\d.]+)'))[1];
const M={w:num('markPaths','width'),h:num('markPaths','height'),upper:get('upper'),lower:get('lower'),tri:get('triangle')};
const W={w:num('wordmarkPaths','width'),h:num('wordmarkPaths','height'),sol:get('sol'),upi:get('upi')};
const C={ink:'#071C18',lower:'#19322A',tri:'#829C8C',upi:'#5E6F67',white:'#FFFFFF',forest:'#0B2A24',bg:'#F7F7F3'};
const mark=(f={})=>`<path d="${M.upper}" fill="${f.u||C.ink}"/><path d="${M.lower}" fill="${f.l||C.lower}"/><path d="${M.tri}" fill="${f.t||C.tri}" fill-opacity="${f.to||1}" stroke="${f.t||C.tri}" stroke-opacity="${f.to||1}" stroke-width="10" stroke-linejoin="round"/>`;
const svg=(w,h,body,bg)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${bg?`<rect width="100%" height="100%" fill="${bg}"/>`:''}${body}</svg>`;
const ws=(M.h*0.44)/W.h, gap=M.h*0.2, hw=M.w+gap+W.w*ws+6;
const full=(f={})=>mark(f)+`<g transform="translate(${M.w+gap} ${(M.h-W.h*ws)/2}) scale(${ws})"><path d="${W.sol}" fill="${f.s||C.ink}"/><path d="${W.upi}" fill="${f.p||C.upi}"/></g>`;
const out={
 'mark.svg':svg(M.w,M.h,mark()),
 'mark-mono-dark.svg':svg(M.w,M.h,mark({u:C.ink,l:C.ink,t:C.ink,to:.45})),
 'mark-mono-light.svg':svg(M.w,M.h,mark({u:C.white,l:C.white,t:C.white,to:.5})),
 'logo-horizontal.svg':svg(hw,M.h,full()),
 'logo-mono-dark.svg':svg(hw,M.h,full({u:C.ink,l:C.ink,t:C.ink,to:.45,s:C.ink,p:C.ink})),
 'logo-mono-light.svg':svg(hw,M.h,full({u:C.white,l:C.white,t:C.white,to:.5,s:C.white,p:C.white})),
};
fs.mkdirSync(FE+'/assets/brand',{recursive:true});
for(const [k,v] of Object.entries(out)) fs.writeFileSync(FE+'/assets/brand/'+k,v);
// PNGs: mark placed in a square canvas at a given scale of the canvas
const icon=(size,scale,body,bg)=>{const s=size*scale/Math.max(M.w,M.h);const x=(size-M.w*s)/2,y=(size-M.h*s)/2;
 return new Resvg(svg(size,size,`<g transform="translate(${x} ${y}) scale(${s})">${body}</g>`,bg)).render().asPng();};
fs.writeFileSync(FE+'/assets/icon.png',icon(1024,0.56,mark(),C.white));
fs.writeFileSync(FE+'/assets/android-icon-foreground.png',icon(1024,0.42,mark({u:C.white,l:'#DCE5DF',t:C.tri})));
fs.writeFileSync(FE+'/assets/android-icon-background.png',new Resvg(svg(1024,1024,'',C.forest)).render().asPng());
fs.writeFileSync(FE+'/assets/android-icon-monochrome.png',icon(1024,0.42,mark({u:'#000',l:'#000',t:'#000',to:.5})));
fs.writeFileSync(FE+'/assets/splash-icon.png',icon(512,0.9,mark()));
fs.writeFileSync(FE+'/assets/favicon.png',icon(96,0.8,mark()));
console.log('ok', Object.keys(out));
