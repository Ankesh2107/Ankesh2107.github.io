import sys, json
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
f=TTFont(sys.argv[1]); axes={a.axisTag:(a.minValue,a.maxValue) for a in f['fvar'].axes}; print(axes)
f=instantiateVariableFont(f,{'wght':800,'wdth':axes['wdth'][1]})
gs=f.getGlyphSet(); cm=f.getBestCmap(); out={}
for ch in "ANKESHRI":
    p=DecomposingRecordingPen(gs); gs[cm[ord(ch)]].draw(p)
    out[ch]={'w':gs[cm[ord(ch)]].width,'c':[[op,[list(q) if q else None for q in a]] for op,a in p.value]}
json.dump({'upm':f['head'].unitsPerEm,'cap':f['OS/2'].sCapHeight,'g':out},open(sys.argv[2],'w'))
