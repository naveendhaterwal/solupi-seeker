const ot=require('opentype.js');
// Lay out glyphs manually (no shaping), with optional tracking in font units.
module.exports.word=function(font,str,x,y,size,track=0){
  const scale=size/font.unitsPerEm; let pen=x; const parts=[];
  for(const ch of str){const g=font.charToGlyph(ch); parts.push(g.getPath(pen,y,size).toPathData(2)); pen+=(g.advanceWidth+track)*scale;}
  return {d:parts.join(' '),end:pen};
};
