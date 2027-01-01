"""Refaz src/fonts/inter-latin-pearl.woff2: a Inter do pacote, com uma regra a mais: "r" antes de "$" é desenhado como "R".
O site inteiro é minúsculo por CSS, e assim o R$ sai maiúsculo em qualquer texto. Uso: pip install fonttools brotli; python3 scripts/fonte-r-cifrao.py"""
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import otTables as ot
from fontTools.otlLib.builder import buildSingleSubstSubtable, buildLookup, buildCoverage

f = TTFont('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')
cmap = f.getBestCmap()
r, R, dollar = cmap[ord('r')], cmap[ord('R')], cmap[ord('$')]
gsub = f['GSUB'].table
# O cifrão pode já ter virado a versão de tabela (números alinhados).
dollars = {dollar}
for l in gsub.LookupList.Lookup:
    for s in l.SubTable:
        s = getattr(s, 'ExtSubTable', s)
        if s.LookupType == 1: dollars |= {b for a, b in s.mapping.items() if a == dollar}
rs = [r]
lookups = gsub.LookupList.Lookup
lookups.append(buildLookup([buildSingleSubstSubtable({g: R for g in rs})]))
c = ot.ChainContextSubst(); c.Format = 3
c.BacktrackGlyphCount = 0; c.BacktrackCoverage = []
c.InputGlyphCount = 1; c.InputCoverage = [buildCoverage(rs, f.getReverseGlyphMap())]
c.LookAheadGlyphCount = 1; c.LookAheadCoverage = [buildCoverage(dollars, f.getReverseGlyphMap())]
rec = ot.SubstLookupRecord(); rec.SequenceIndex = 0; rec.LookupListIndex = len(lookups) - 1
c.SubstCount = 1; c.SubstLookupRecord = [rec]
lookups.append(buildLookup([c])); at = len(lookups) - 1
gsub.LookupList.LookupCount = len(lookups)
# ccmp vale sempre, mesmo com espaço entre letras, que desliga as ligaduras comuns.
feats = gsub.FeatureList.FeatureRecord
old = [x for x in feats if x.FeatureTag == 'ccmp']
for x in old: x.Feature.LookupListIndex.append(at); x.Feature.LookupCount += 1
new = ot.FeatureRecord(); new.FeatureTag = 'ccmp'; new.Feature = ot.Feature(); new.Feature.FeatureParams = None
new.Feature.LookupListIndex = [at]; new.Feature.LookupCount = 1
feats.append(new); gsub.FeatureList.FeatureCount = len(feats); n = len(feats) - 1
for s in gsub.ScriptList.ScriptRecord:
    for lang in [s.Script.DefaultLangSys, *(x.LangSys for x in s.Script.LangSysRecord)]:
        if lang and not any(feats[i].FeatureTag == 'ccmp' for i in lang.FeatureIndex):
            lang.FeatureIndex.append(n); lang.FeatureCount = len(lang.FeatureIndex)
f.flavor = 'woff2'; f.save('src/fonts/inter-latin-pearl.woff2')
print('cifrões', dollars, 'scripts', [s.ScriptTag for s in gsub.ScriptList.ScriptRecord], 'ccmp antes', len(old))
